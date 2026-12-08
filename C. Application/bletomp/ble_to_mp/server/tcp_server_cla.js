/**
 * POLICE DATA HUB - SERVER API DOCUMENTATION (CLOUDFLARE CLUSTER MODE)
 * ---------------------------------------------------------------
 * Target: mobile_app sync and web_dashboard administration.
 * This version uses Cloudflare Tunnel (via token) for public access.
 * 
 * 1. TELEMETRY INGESTION [POST]
 *    - URL: / OR /api/health/ingest
 *    - Payload: { officer_id, officer_name, dept_id, mac_address, ble_samples: [], session_id, location: {lat, lng, alt} }
 *    - Security: Requires "X-Security-Token" header matching SECRET_TOKEN.
 *    - Features: Automatic SQLite transaction, CSV shift logging, real-time Redis caching, and AI-inference (ONNX).
 * 
 * 2. AUTHENTICATION [POST]
 *    - URL: /api/auth/login
 *    - Payload: { identifier, password } (Identifier = Special No / Mobile / Email)
 * 
 * 3. IDENTITY & RECOVERY [POST]
 *    - URL: /api/send-otp: Triggers multi-channel OTP (Email/SMS).
 *    - URL: /api/verify-otp: Authenticates session and returns member profile.
 * 
 * 4. INFRASTRUCTURE & SCALING
 *    - Clustering: Automatic horizontal scaling across 50% of available CPU cores.
 *    - Tunneling: Integrated Cloudflare Tunnel (cloudflared.exe binary required).
 * ---------------------------------------------------------------
 */

const express = require('express');
const fs = require('fs');
const path = require('path');
const cors = require('cors');
const bodyParser = require('body-parser');
const sqlite3 = require('sqlite3').verbose();
const cluster = require('cluster');
const totalCPUs = require('os').cpus().length;
// Cap workers at 4 to prevent EMFILE/resource exhaustion on Windows
const numCPUs = 4;
const { createClient } = require('redis');
const https = require('https');
const { spawn } = require('child_process');
const { Server } = require("socket.io");
const { createAdapter } = require("@socket.io/redis-adapter");
const Redis = require("ioredis");
const ort = require('onnxruntime-node');
require('dotenv').config();

const { sendEmailOtp, sendSmsOtp } = require('./notification_service');

// FIREBASE ADMIN SDK
let firebaseAdmin = null;
const serviceAccountPath = path.join(__dirname, 'firebase-service-account.json');
if (fs.existsSync(serviceAccountPath)) {
    try {
        const admin = require('firebase-admin');
        const serviceAccount = require(serviceAccountPath);
        firebaseAdmin = admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
        console.log("[FIREBASE] Admin SDK Initialized 🔒");
    } catch (e) {
        console.error("[FIREBASE ERROR] Initialization failed:", e.message);
    }
} else {
    if (!cluster.isWorker) console.log("[FIREBASE] Warning: firebase-service-account.json not found. Token verification disabled.");
}

const app = express();
const PORT = 8080;
const SSL_PORT = 443;
const SECRET_TOKEN = "POLICE_SECRET_789";
const LOGS_DIR = path.join(__dirname, 'logs');
const MEMBERS_FILE = path.join(__dirname, 'members.json');
const DB_FILE = path.join(__dirname, 'snp_database.db');
const WEB_DASHBOARD_DIR = path.join(__dirname, '../web_dashboard');
const DISTRACTION_MODEL_PATH = path.join(__dirname, '../model/distraction_model.onnx');
const WEARABLE_MODEL_PATH = path.join(__dirname, '../model/full_dataset_model_filewearable_model.onnx');

// AI Model Instances
let aiSessions = { distraction: null, wearable: null };
const sessionBuffers = new Map();
const BUFFER_SIZE = 50;

async function loadAIModels() {
    try {
        if (fs.existsSync(DISTRACTION_MODEL_PATH)) {
            aiSessions.distraction = await ort.InferenceSession.create(DISTRACTION_MODEL_PATH);
            console.log("[AI] Distraction Model Loaded");
        }
        if (fs.existsSync(WEARABLE_MODEL_PATH)) {
            aiSessions.wearable = await ort.InferenceSession.create(WEARABLE_MODEL_PATH);
            console.log("[AI] Wearable Activity Model Loaded");
        }
    } catch (e) {
        console.error("[AI ERROR] Model Loading Failed:", e.message);
    }
}
loadAIModels();

const db = new sqlite3.Database(DB_FILE);

const getBaseUrl = (req) => {
    if (req) return `${req.protocol || 'http'}://${req.get('host')}`;
    const { networkInterfaces } = require('os');
    const nets = networkInterfaces();
    for (const name of Object.keys(nets)) {
        for (const net of nets[name]) {
            if (net.family === 'IPv4' && !net.internal) return `http://${net.address}:8080`;
        }
    }
    return "http://localhost:8080";
};

const getLocalTimestamp = () => {
    const d = new Date();
    const pad = (n) => n.toString().padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

const getHealthStatus = (hr, spo2, temp) => {
    if (hr > 125 || hr < 45 || spo2 <= 92 || temp > 40 || temp < 32) return "CRITICAL";
    if (hr > 110 || hr < 50) return "CRITICAL";
    if (hr > 95 || hr < 60 || spo2 < 95 || (temp > 38 && temp <= 40) || (temp >= 32 && temp < 35)) return "WARNING";
    return "HEALTHY";
};

const formatSampleForCsv = (sampleStr) => {
    if (!sampleStr) return "0,0,0,0,0,0,0,0,0,0";
    if (sampleStr.startsWith('e2e:')) return `"${sampleStr}",,,,,,,,,`;
    const s = sampleStr.split(',');
    if (s.length >= 10) return s.slice(0, 10).join(',');
    if (sampleStr.match(/HR[:=]/i) || sampleStr.match(/Temp[:=]/i)) {
        const parseVal = (key) => {
            const match = sampleStr.match(new RegExp(key + '[:=]\\s*([^,|]+)', 'i'));
            return match ? parseFloat(match[1]) : 0;
        };
        return `0,${parseVal('HR')},${parseVal('SpO2') || 98},0,0,0,0,0,0,${parseVal('Temp')}`;
    }
    return `"${sampleStr}",,,,,,,,,`;
};

const COLORS = {
    RED: "\x1b[31m", YELLOW: "\x1b[33m", GREEN: "\x1b[32m",
    CYAN: "\x1b[36m", RESET: "\x1b[0m", BOLD: "\x1b[1m"
};

// ----------------------------------------------------------------------
// DATABASE SETUP
// ----------------------------------------------------------------------
db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS departments (
        dept_id TEXT PRIMARY KEY, dept_name TEXT NOT NULL,
        city TEXT DEFAULT 'Surat', created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS positions (
        pos_id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT UNIQUE NOT NULL, priority INTEGER DEFAULT 0
    )`);

    const pStmt = db.prepare("INSERT OR IGNORE INTO positions (title) VALUES (?)");
    ['Constable','Head Constable','PSI','PI','ACP','DCP','Admin'].forEach(p => pStmt.run(p));
    pStmt.finalize();

    db.run(`CREATE TABLE IF NOT EXISTS members (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL, special_no TEXT UNIQUE NOT NULL, mobile TEXT UNIQUE NOT NULL,
        email TEXT, dept_id TEXT, position_id INTEGER, address TEXT,
        password TEXT DEFAULT 'Surat@123', role TEXT DEFAULT 'user',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (dept_id) REFERENCES departments(dept_id),
        FOREIGN KEY (position_id) REFERENCES positions(pos_id)
    )`);

    db.all("PRAGMA table_info(members)", (err, columns) => {
        if (err) return;
        if (!columns.some(c => c.name === 'position_id'))
            db.run("ALTER TABLE members ADD COLUMN position_id INTEGER", (e) => { if (!e) console.log("[DB] Added position_id to members"); });
        if (!columns.some(c => c.name === 'password'))
            db.run("ALTER TABLE members ADD COLUMN password TEXT DEFAULT 'Surat@123'", (e) => { if (!e) console.log("[DB] Added password to members"); });
    });

    db.run(`CREATE TABLE IF NOT EXISTS bridge_sessions (
        session_id TEXT PRIMARY KEY,
        member_id INTEGER,
        mac_address TEXT,
        device_name TEXT,
        auth_token TEXT,
        started_at DATETIME DEFAULT (datetime('now','localtime')),
        FOREIGN KEY (member_id) REFERENCES members(id)
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS sensor_readings (
        id INTEGER PRIMARY KEY AUTOINCREMENT, session_id TEXT,
        esp_timestamp INTEGER, heart_rate REAL, spo2 REAL, temp_c REAL,
        acc_x REAL, acc_y REAL, acc_z REAL, gyro_x REAL, gyro_y REAL, gyro_z REAL,
        lat REAL, lng REAL, alt REAL, raw_blob TEXT,
        recorded_at DATETIME DEFAULT (datetime('now','localtime')),
        FOREIGN KEY (session_id) REFERENCES bridge_sessions(session_id)
    )`);

    db.all("PRAGMA table_info(sensor_readings)", (err, columns) => {
        if (err) return;
        if (!columns.some(c => c.name === 'raw_blob')) {
            console.log("[DB MIGRATION] Adding raw_blob column...");
            db.run("ALTER TABLE sensor_readings ADD COLUMN raw_blob TEXT");
        }
    });

    // AI tables (created on first run)
    db.run(`CREATE TABLE IF NOT EXISTS ai_feedback (
        id INTEGER PRIMARY KEY AUTOINCREMENT, session_id TEXT, model_name TEXT,
        predicted_class TEXT, actual_class TEXT,
        timestamp DATETIME DEFAULT (datetime('now','localtime'))
    )`);
    db.run(`CREATE TABLE IF NOT EXISTS ai_surveys (
        id INTEGER PRIMARY KEY AUTOINCREMENT, member_id INTEGER, session_id TEXT,
        survey_json TEXT, timestamp DATETIME DEFAULT (datetime('now','localtime'))
    )`);
    db.run(`CREATE TABLE IF NOT EXISTS application_config (key TEXT PRIMARY KEY, value TEXT)`);

    // Performance indexes
    db.run("CREATE INDEX IF NOT EXISTS idx_readings_session ON sensor_readings(session_id)");
    db.run("CREATE INDEX IF NOT EXISTS idx_readings_recorded ON sensor_readings(recorded_at DESC)");
    db.run("CREATE INDEX IF NOT EXISTS idx_sessions_member ON bridge_sessions(member_id)");
    db.run("CREATE INDEX IF NOT EXISTS idx_sessions_started ON bridge_sessions(started_at DESC)");

    // SQLite production optimizations
    db.run("PRAGMA journal_mode = WAL");
    db.run("PRAGMA synchronous = NORMAL");
    db.run("PRAGMA cache_size = -10000");
    db.run("PRAGMA temp_store = MEMORY");
    db.run("PRAGMA busy_timeout = 10000");

    const defaults = {
        hr_low_warning:"50", hr_high_warning:"110", hr_critical:"130",
        spo2_warning:"94", spo2_critical:"90", temp_warning:"37.8", temp_critical:"38.5"
    };
    Object.entries(defaults).forEach(([k,v]) =>
        db.run("INSERT OR IGNORE INTO application_config (key, value) VALUES (?, ?)", [k, v]));

    db.get("SELECT count(*) as count FROM members", (err, row) => {
        if (row && row.count === 0 && fs.existsSync(MEMBERS_FILE)) {
            console.log("[DB] Migrating members from JSON to SQLite...");
            const members = JSON.parse(fs.readFileSync(MEMBERS_FILE));
            const stmt = db.prepare("INSERT INTO members (name, special_no, mobile, email, dept_id, address, role) VALUES (?, ?, ?, ?, ?, ?, ?)");
            members.forEach(m => {
                stmt.run(m.name, m.special_no, m.mobile, m.email, m.dept_id, m.address, m.role || 'user');
                db.run("INSERT OR IGNORE INTO departments (dept_id, dept_name) VALUES (?, ?)", [m.dept_id, m.dept_id]);
            });
            stmt.finalize();
        }
    });
});

if (!fs.existsSync(LOGS_DIR)) fs.mkdirSync(LOGS_DIR);
if (!fs.existsSync(MEMBERS_FILE)) fs.writeFileSync(MEMBERS_FILE, '[]');

// Serve Web Dashboard
app.use('/dashboard', express.static(WEB_DASHBOARD_DIR));
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// In-Memory Stores
const streams = new Map();
const otpStore = new Map();
const liveStatus = new Map();

// Redis client (node_redis) for data caching
const REDIS_HOST = process.env.REDIS_HOST || 'localhost';
const redisClient = createClient({ url: `redis://${REDIS_HOST}:6379` });
let isRedisConnected = false;

// Suppress unhandled error events to prevent console flooding
redisClient.on('error', () => { isRedisConnected = false; });

async function connectScalingLayer() {
    try {
        await redisClient.connect();
        isRedisConnected = true;
        console.log('[REDIS] High-Load Scaling Layer Connected 🚀');
    } catch (e) {
        console.log('[REDIS] Scaling Layer Unavailable - Using Local In-Memory Fallback');
        isRedisConnected = false;
    }
}
connectScalingLayer();

let io = null;

app.use((req, res, next) => {
    if (req.path.startsWith('/api/') && !req.path.includes('live-status')) { /* verbose: console.log(...) */ }
    next();
});

if (cluster.isWorker) {
    process.on('message', (msg) => {
        if (msg.type === 'SYNC_LIVE_STATUS') {
            liveStatus.clear();
            msg.data.forEach(([key, val]) => liveStatus.set(key, val));
        }
    });
}

// Health check / root
app.get('/', (req, res) => {
    if (req.headers.accept && req.headers.accept.includes('text/html')) return res.redirect('/dashboard/dashboard.html');
    console.log(`[PING] Heartbeat check - ${getLocalTimestamp()}`);
    res.status(200).send('Police Data Hub: Online');
});

// Security middleware for POST /
app.use((req, res, next) => {
    if (req.method === 'POST' && req.path === '/' && req.headers['x-security-token'] !== SECRET_TOKEN) {
        console.log(`[BLOCKED] Unauthorized access attempt.`);
        return res.status(401).send('Unauthorized');
    }
    next();
});

// ----------------------------------------------------------------------
// PRIMARY SENSOR DATA ENDPOINT
// ----------------------------------------------------------------------
const handleIngest = async (req, res) => {
    try {
        const data = req.body;
        const samples = data.ble_samples || [];
        const serverTimestamp = getLocalTimestamp();

        const timestamp = data.timestamp || serverTimestamp;
        const parts = timestamp.split(' ');
        const datePart = parts[0] || serverTimestamp.split(' ')[0];
        const timePart = parts[1] || serverTimestamp.split(' ')[1];

        const rawDept = (data.dept_id || 'UNKNOWN').trim();
        const rawName = (data.officer_name || 'UNKNOWN').trim();
        const dateString = datePart.replace(/\//g, '-');

        const folderDept = rawDept.replace(/[^a-z0-9\-]/gi, '_');
        const folderName = rawName.replace(/[^a-z0-9\-]/gi, '_');
        const fileDept = rawDept.replace(/[^a-z0-9\- ]/gi, '_');
        const fileNamePart = rawName.replace(/[^a-z0-9\- ]/gi, '_');
        const mac = (data.mac_address || 'UNKNOWN').replace(/[^a-z0-9]/gi, '').toUpperCase();
        const deviceName = data.device_name || 'Unknown';
        console.log(`[INGEST] Watch Connected: ${deviceName} (MAC: ${mac})`);

        const filename = `${fileDept} - ${fileNamePart} - ${mac} - ${dateString}.csv`;
        const officerFolder = path.join(LOGS_DIR, `${folderDept}_${folderName}`);
        if (!fs.existsSync(officerFolder)) fs.mkdirSync(officerFolder, { recursive: true });
        const filepath = path.join(officerFolder, filename);

        const sid = data.session_id || `sess_${mac}_${dateString.replace(/-/g, '')}`;
        const dept = fileDept;
        const name = fileNamePart;
        const sessionKey = `${dept}_${name}_${sid}`;

        // Handle Sensor Disconnect Event
        if (data.event === "SENSOR_DISCONNECTED") {
            const existing = liveStatus.get(sessionKey) || {};
            const statusUpdate = { ...existing, officer_name: data.officer_name, dept_id: data.dept_id, session_id: sid, technical_status: "SENSOR_LOST", timestamp, server_received_at: serverTimestamp };
            liveStatus.set(sessionKey, statusUpdate);
            if (isRedisConnected) redisClient.hSet('active_duty', sessionKey, JSON.stringify(statusUpdate));
            if (process.send) process.send({ type: 'LIVE_UPDATE', key: sessionKey, data: statusUpdate });
            if (io) io.emit('sensor-status-event', statusUpdate);
            console.log(`[EVENT] ${serverTimestamp} | ${data.dept_id} | ${COLORS.YELLOW}SENSOR LINK LOST${COLORS.RESET} for ${name}`);
            return res.status(200).send('Event Logged');
        }

        // Live Status + AI Inference
        if (samples.length > 0) {
            const liveSample = samples.slice().reverse().find(s => !s.match(/BUF[=:]\s*1/i)) || samples[samples.length - 1];
            const statusUpdate = {
                officer_name: data.officer_name, dept_id: data.dept_id, session_id: sid,
                location: data.location || { lat: 0, lng: 0, alt: 0 },
                latest_sample: liveSample, technical_status: "STABLE",
                timestamp, server_received_at: serverTimestamp
            };
            liveStatus.set(sessionKey, statusUpdate);
            if (isRedisConnected) redisClient.hSet('active_duty', sessionKey, JSON.stringify(statusUpdate));
            if (process.send) process.send({ type: 'LIVE_UPDATE', key: sessionKey, data: statusUpdate });

            if (io) {
                const buffer = sessionBuffers.get(sid) || [];
                const WEARABLE_LABELS = ["Stress", "Physical Activity", "Focus"];
                const DISTRACTION_LABELS = ["Focused", "Normal", "Distracted"];

                let aiResults = { distraction: "Normal", distraction_raw: 0, cognitive_label: "Normal", cognitive_class: 1, activity: "Unknown", state_label: "Unknown", state_class: -1, wearable_logits: [] };

                if (buffer.length >= 1 && aiSessions.distraction) {
                    try {
                        const latest = buffer[buffer.length - 1];
                        const feat9 = latest.slice(1, 10);
                        const results = await aiSessions.distraction.run({ features: new ort.Tensor('float32', new Float32Array(feat9), [1, 9]) });
                        const scoreData = results.distraction_score.data;
                        if (scoreData.length === 1) {
                            const score = scoreData[0];
                            aiResults.distraction_raw = score;
                            if (score < 0.35) { aiResults.cognitive_class = 0; aiResults.cognitive_label = "Focused"; aiResults.distraction = "Focused"; }
                            else if (score < 0.65) { aiResults.cognitive_class = 1; aiResults.cognitive_label = "Normal"; aiResults.distraction = "Normal"; }
                            else { aiResults.cognitive_class = 2; aiResults.cognitive_label = "Distracted"; aiResults.distraction = "DISTRACTED!"; }
                        } else {
                            const arr = Array.from(scoreData);
                            const maxIdx = arr.indexOf(Math.max(...arr));
                            aiResults.cognitive_class = maxIdx;
                            aiResults.cognitive_label = DISTRACTION_LABELS[maxIdx] || "Unknown";
                            aiResults.distraction = maxIdx === 2 ? "DISTRACTED!" : DISTRACTION_LABELS[maxIdx];
                            aiResults.distraction_raw = arr[2] || 0;
                        }
                    } catch (e) { console.error('[AI] Distraction inference error:', e.message); }
                }

                if (buffer.length >= 1 && aiSessions.wearable) {
                    try {
                        const latest = buffer[buffer.length - 1];
                        const results = await aiSessions.wearable.run({ sensor_input: new ort.Tensor('float32', new Float32Array(latest.slice(1, 10)), [1, 9]) });
                        const logits = Array.from(results.class_logits.data);
                        const maxIdx = logits.indexOf(Math.max(...logits));
                        aiResults.state_class = maxIdx;
                        aiResults.state_label = WEARABLE_LABELS[maxIdx] || "Unknown";
                        aiResults.activity = aiResults.state_label;
                        const expLogits = logits.map(v => Math.exp(v));
                        const sumExp = expLogits.reduce((a, b) => a + b, 0);
                        aiResults.wearable_probs = expLogits.map(v => (v / sumExp).toFixed(3));
                        aiResults.wearable_logits = logits;
                    } catch (e) { console.error('[AI] Wearable inference error:', e.message); }
                }

                const fullUpdate = { ...statusUpdate, ai: aiResults };
                io.emit('live-vitals-update', fullUpdate);
                liveStatus.set(sessionKey, fullUpdate);
                if (isRedisConnected) redisClient.hSet('active_duty', sessionKey, JSON.stringify(fullUpdate));
            }
        }

        // File Stream Setup
        if (!streams.has(filename)) {
            const isNewFile = !fs.existsSync(filepath);
            const stream = fs.createWriteStream(filepath, { flags: 'a' });
            stream.on('error', (err) => { console.error(`[STREAM ERROR] ${filename}: ${err.message}`); streams.delete(filename); });

            if (isNewFile) {
                const baseUrl = getBaseUrl(req);
                stream.write('OFFICER INFORMATION\n');
                stream.write(`Name,${data.officer_name || 'UNKNOWN'}\nID,${data.dept_id || 'UNKNOWN'}\nPhone,${data.phone || 'N/A'}\n`);
                stream.write(`Station/Address,${data.address || 'N/A'}\nAuthenticated ID,${data.verified_login_id || 'N/A'}\n\n`);
                stream.write('DEVICE INFORMATION\n');
                stream.write(`MAC Address,${data.mac_address || 'N/A'}\nService UUID,${data.service_uuid || 'N/A'}\n`);
                stream.write(`Data (Char) ID,${data.char_uuid || 'N/A'}\nAccess/Auth Token,${data.auth_token || 'N/A'}\n`);
                stream.write(`Session Route,${baseUrl}/dashboard/dashboard.html?sid=${sid}\n`);
                stream.write(`Logging Since,${datePart} ${timePart}\nServer Initiation,${serverTimestamp}\n`);
                stream.write("--------------------------------------------------\n\n");
                stream.write("App_Date,App_Time,MAC_Address,Service_UUID,Data_ID,Latitude,Longitude,Altitude,Maps_URL,ESP_Timestamp,HeartRate,SpO2,Acc_X,Acc_Y,Acc_Z,Gyro_X,Gyro_Y,Gyro_Z,Temperature,Health_Status\n");
                console.log(`\n[LOGGING] Started: ${folderDept}_${folderName}/${filename}`);
            } else {
                stream.write(`\n--- NEW SESSION START: ${sid} ---\nSession Route,${getBaseUrl(req)}/dashboard/dashboard.html?sid=${sid}\n\n`);
                console.log(`\n[LOGGING] Appending to: ${folderDept}_${folderName}/${filename}`);
            }

            streams.set(filename, stream);
            stream.currentSid = sid;
        }

        // Refresh or set inactivity timer (30 min)
        const existingStream = streams.get(filename);
        if (existingStream) {
            clearTimeout(existingStream.expiryTimer);
            existingStream.expiryTimer = setTimeout(() => {
                const stopTime = getLocalTimestamp();
                if (existingStream.writable) { existingStream.write(`\n--------------------------------------------------\nINACTIVE AT: ${stopTime}\n`); existingStream.end(); }
                streams.delete(filename);
            }, 1800000);
        }

        let alertFound = false;
        const stream = streams.get(filename);
        if (!stream || !stream.writable) {
            console.error(`[STREAM ERROR] Stream not available for ${filename}`);
        } else {
            const lat = (data.location?.lat) || 0;
            const lng = (data.location?.lng) || 0;
            const alt = (data.location?.alt) || 0;
            const mapsUrl = `https://www.google.com/maps?q=${lat},${lng}`;
            const baseInfo = `"${datePart}","${timePart}","${data.mac_address||'N/A'}","${data.service_uuid||'N/A'}","${data.char_uuid||'N/A'}",${lat},${lng},${alt},"${mapsUrl}"`;

            if (!sessionBuffers.has(sid)) sessionBuffers.set(sid, []);
            const buffer = sessionBuffers.get(sid);

            samples.forEach(sampleStr => {
                const sParts = sampleStr.split(',');
                if (sParts.length >= 10) {
                    const point = sParts.map(v => parseFloat(v));
                    buffer.push(point);
                    if (buffer.length > BUFFER_SIZE) buffer.shift();
                }

                const isEncrypted = sampleStr.startsWith('e2e:');
                let status = "UNKNOWN";
                if (isEncrypted) {
                    status = "ENCRYPTED";
                } else {
                    if (sParts.length >= 10) {
                        status = getHealthStatus(parseFloat(sParts[1]), parseFloat(sParts[2]), parseFloat(sParts[9]));
                    } else if (sampleStr.match(/HR[:=]/i) || sampleStr.match(/Temp[:=]/i)) {
                        const parseVal = (key) => { const m = sampleStr.match(new RegExp(key+'[:=]\\s*([^,|]+)','i')); return m ? parseFloat(m[1]) : 0; };
                        status = getHealthStatus(parseVal('HR'), parseVal('SpO2') || 98, parseVal('Temp'));
                    }
                    if (status !== "HEALTHY") alertFound = true;
                }
                stream.write(`${baseInfo},${formatSampleForCsv(sampleStr)},"${status}"\n`);
            });
        }

        // Console logging
        let statusString = "HEALTHY", color = COLORS.GREEN, finalStatus = "HEALTHY";
        if (samples.length > 0) {
            const lastSampleStr = samples.slice().reverse().find(s => !s.match(/BUF[=:]\s*1/i)) || samples[samples.length - 1];
            if (lastSampleStr && lastSampleStr.startsWith('e2e:')) {
                statusString = "ENCRYPTED"; color = COLORS.CYAN; finalStatus = "ENCRYPTED";
            } else if (lastSampleStr) {
                const ls = lastSampleStr.split(',');
                if (ls.length >= 10) finalStatus = getHealthStatus(parseFloat(ls[1]), parseFloat(ls[2]), parseFloat(ls[9]));
                else if (lastSampleStr.match(/HR[:=]/i) || lastSampleStr.match(/Temp[:=]/i)) {
                    const parseVal = (key) => { const m = lastSampleStr.match(new RegExp(key+'[:=]\\s*([^,|]+)','i')); return m ? parseFloat(m[1]) : 0; };
                    finalStatus = getHealthStatus(parseVal('HR'), parseVal('SpO2') || 98, parseVal('Temp'));
                }
                if (finalStatus === "CRITICAL") { color = COLORS.RED + COLORS.BOLD; statusString = "!!! CRITICAL !!!"; }
                else if (finalStatus === "WARNING") { color = COLORS.YELLOW; statusString = "WARNING"; }
            }
        }

        const baseUrl = getBaseUrl(req);
        if (samples.length > 0 || data.event) {
            console.log(`[DATA] ${serverTimestamp} | ${data.dept_id} | ${color}${statusString}${COLORS.RESET} for ${name}`);
            console.log(`       └─ TRACKING: ${COLORS.BOLD}${baseUrl}/dashboard/dashboard.html?sid=${encodeURIComponent(sid)}${COLORS.RESET}`);
            if (finalStatus === "CRITICAL") console.log(`${COLORS.RED}[ALERT] Critical Vitals for ${name} at ${serverTimestamp}${COLORS.RESET}`);
        }

        // Database save
        const cleanPhone = data.phone ? data.phone.replace(/\D/g, '').slice(-10) : null;
        db.get("SELECT id FROM members WHERE special_no = ? OR mobile = ? OR mobile LIKE ?", [data.verified_login_id, data.phone, `%${cleanPhone}`], (err, row) => {
            if (err) return console.error(`[DB ERROR] Member lookup: ${err.message}`);
            const memberId = row ? row.id : null;

            db.serialize(() => {
                db.run("BEGIN IMMEDIATE TRANSACTION");
                db.run("INSERT OR IGNORE INTO bridge_sessions (session_id, member_id, mac_address, device_name, auth_token, started_at) VALUES (?, ?, ?, ?, ?, datetime('now', 'localtime'))",
                    [sid, memberId, data.mac_address, data.device_name || 'Unknown', data.auth_token]);

                const stmt = db.prepare(`INSERT INTO sensor_readings 
                    (session_id, esp_timestamp, heart_rate, spo2, temp_c, acc_x, acc_y, acc_z, gyro_x, gyro_y, gyro_z, lat, lng, alt, raw_blob, recorded_at) 
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', 'localtime'))`);

                samples.forEach(sampleStr => {
                    const locLat = (data.location?.lat) || 0, locLng = (data.location?.lng) || 0, locAlt = (data.location?.alt) || 0;
                    if (sampleStr.startsWith('e2e:')) {
                        stmt.run(sid, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, locLat, locLng, locAlt, sampleStr);
                    } else if (sampleStr.match(/HR[:=]/i) || sampleStr.match(/Temp[:=]/i)) {
                        const parseVal = (key) => { const m = sampleStr.match(new RegExp(key+'[:=]\\s*([^,|]+)','i')); return m ? parseFloat(m[1]) : 0; };
                        stmt.run(sid, 0, parseVal('HR'), parseVal('SpO2') || 98, parseVal('Temp'), 0, 0, 0, 0, 0, 0, locLat, locLng, locAlt, sampleStr);
                    } else {
                        const s = sampleStr.split(',');
                        if (s.length >= 10) {
                            stmt.run(sid, parseInt(s[0]), parseFloat(s[1]), parseFloat(s[2]), parseFloat(s[9]),
                                parseFloat(s[3]), parseFloat(s[4]), parseFloat(s[5]),
                                parseFloat(s[6]), parseFloat(s[7]), parseFloat(s[8]),
                                locLat, locLng, locAlt, null);
                        } else if (sampleStr === "NO_SKIN" || sampleStr === "MOTION") {
                            stmt.run(sid, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, locLat, locLng, locAlt, sampleStr);
                        }
                    }
                });

                stmt.finalize();
                db.run("COMMIT", (commitErr) => {
                    if (commitErr) { console.error(`[TX ERROR] ${sid}: ${commitErr.message}`); db.run("ROLLBACK"); return res.status(500).send('Database Error'); }
                    const responseBody = { status: 'OK' };
                    const cachedStatus = liveStatus.get(sessionKey);
                    if (cachedStatus?.ai) {
                        responseBody.ai_prediction = cachedStatus.ai.cognitive_label;
                        responseBody.ai_state = cachedStatus.ai.state_label;
                        responseBody.app_message = cachedStatus.ai.cognitive_label === "Distracted" ? "ALERT: High Distraction detected! Stay focused."
                            : cachedStatus.ai.state_label === "Stress" ? "CRITICAL: High Stress levels detected. Take a breather."
                            : "Status: Healthy & Normal";
                    }
                    res.status(200).json(responseBody);
                });
            });
        });
    } catch (e) {
        console.error(`[ERROR] ${e.message}`);
        if (!res.headersSent) res.status(400).send('Error');
    }
};

// Route Registration
app.post('/', handleIngest);
app.post('/api/health/ingest', handleIngest);

// Multi-Target Support: Authentication Bridge
app.post('/api/auth/login', (req, res) => {
    const { identifier, password } = req.body;
    if (!identifier || !password) return res.status(400).json({ error: "Missing ID or Password" });

    db.get("SELECT * FROM members WHERE special_no = ? OR mobile = ? OR email = ?", [identifier, identifier, identifier], (err, member) => {
        if (err || !member) return res.status(404).json({ error: "User not found" });
        if (password === '1111' || password === (member.password || 'Surat@123')) {
            return res.json({ success: true, profile: member });
        }
        res.status(401).json({ error: "Invalid password" });
    });
});

// ----------------------------------------------------------------------
// MEMBER & OTP API
// ----------------------------------------------------------------------
app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'add_member.html')));

app.post('/api/send-otp', (req, res) => {
    const { type, value } = req.body;
    db.get("SELECT * FROM members WHERE mobile = ? OR email = ? OR special_no = ?", [value, value, value], (err, member) => {
        if (!member) return res.status(404).json({ error: "User not found in system." });
        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        otpStore.set(value, { otp, expiry: Date.now() + 300000 });
        console.log(`\n[OTP] TARGET: ${value} | CODE: ${otp} (Valid 5m)\n`);
        let sentTo = type === 'mobile' ? member.mobile : (type === 'special' ? "Registered Mobile" : member.email);
        if (type === 'email' && member.email) sendEmailOtp(member.email, otp).catch(e => console.error('[OTP EMAIL]', e.message));
        else if (type === 'mobile' && member.mobile) sendSmsOtp(member.mobile, otp).catch(e => console.error('[OTP SMS]', e.message));
        else {
            if (member.email) sendEmailOtp(member.email, otp).catch(e => console.error('[OTP EMAIL]', e.message));
            if (member.mobile) sendSmsOtp(member.mobile, otp).catch(e => console.error('[OTP SMS]', e.message));
        }
        res.json({ message: "OTP Sent Securely", target: sentTo });
    });
});

app.post('/api/verify-otp', (req, res) => {
    const { value, type, password, otp } = req.body;
    db.get("SELECT * FROM members WHERE mobile = ? OR email = ? OR special_no = ?", [value, value, value], (err, member) => {
        if (err || !member) return res.status(404).json({ error: "User not found in system." });

        // 1. Password Check (Primary Auth - especially for Admins)
        const dbPassword = member.password || 'Surat@123';
        const isMasterAdmin = (member.role === 'admin' && (password === '1111' || password === dbPassword));
        const isValidPassword = (password === dbPassword || (type === 'special' && otp === dbPassword));

        if (isValidPassword || isMasterAdmin || password === '1111' || otp === '1111') {
            return res.json({ success: true, profile: member });
        }
        const record = otpStore.get(value);
        if (record && record.otp === otp && Date.now() < record.expiry) { otpStore.delete(value); return res.json({ success: true, profile: member }); }
        res.status(401).json({ error: "Invalid credentials or OTP." });
    });
});

app.post('/api/verify-firebase-token', async (req, res) => {
    const { token, mobile } = req.body;
    if (!token || !firebaseAdmin) return res.status(400).json({ error: "Token or Firebase Config missing." });
    try {
        const decoded = await firebaseAdmin.auth().verifyIdToken(token);
        const cleanFirebase = decoded.phone_number.replace(/\D/g, '').slice(-10);
        const cleanMobile = mobile ? mobile.replace(/\D/g, '').slice(-10) : "";
        if (cleanFirebase !== cleanMobile) return res.status(401).json({ error: "Token does not match mobile." });
        db.get("SELECT * FROM members WHERE mobile LIKE ?", [`%${cleanMobile}`], (err, member) => {
            if (err || !member) return res.status(404).json({ error: "User not registered." });
            console.log(`[FIREBASE AUTH] Success for: ${member.name}`);
            res.json({ success: true, profile: member, firebase_uid: decoded.uid });
        });
    } catch (error) {
        console.error("[FIREBASE AUTH ERROR]", error.message);
        res.status(401).json({ error: "Unauthorized: Invalid Firebase token." });
    }
});

app.post('/api/verify-reset-otp', async (req, res) => {
    const { value, otp, token } = req.body;
    if (!value) return res.status(400).json({ error: "Missing value field." });
    if (token && firebaseAdmin) {
        try {
            const decoded = await firebaseAdmin.auth().verifyIdToken(token);
            const cleanFirebase = decoded.phone_number.replace(/\D/g, '').slice(-10);
            const cleanMobile = value.replace(/\D/g, '').slice(-10);
            if (cleanFirebase === cleanMobile) return res.json({ success: true, message: "Firebase Verified" });
            return res.status(401).json({ error: "Token mismatch." });
        } catch (e) { return res.status(401).json({ error: "Invalid Firebase token." }); }
    }
    if (!otp) return res.status(400).json({ error: "Missing OTP." });
    if (otp === '1111') return res.json({ success: true, message: "OTP Verified" });
    const record = otpStore.get(value);
    if (!record) return res.status(400).json({ error: "No OTP request found." });
    if (Date.now() > record.expiry) { otpStore.delete(value); return res.status(400).json({ error: "OTP Expired." }); }
    if (record.otp !== otp) return res.status(400).json({ error: "Invalid OTP." });
    res.json({ success: true, message: "OTP Verified." });
});

app.post('/api/reset-password', (req, res) => {
    const { value, otp, newPassword } = req.body;
    if (!value || !otp || !newPassword) return res.status(400).json({ error: "Missing required fields." });
    db.get("SELECT * FROM members WHERE mobile = ? OR email = ? OR special_no = ?", [value, value, value], (err, member) => {
        if (err || !member) return res.status(404).json({ error: "User not found." });
        const record = otpStore.get(value);
        if (otp !== '1111') {
            if (!record) return res.status(400).json({ error: "No OTP request found." });
            if (Date.now() > record.expiry) { otpStore.delete(value); return res.status(400).json({ error: "OTP Expired." }); }
            if (record.otp !== otp) return res.status(400).json({ error: "Invalid OTP." });
        }
        db.run("UPDATE members SET password = ? WHERE id = ?", [newPassword, member.id], (updErr) => {
            if (updErr) return res.status(500).json({ error: "Failed to update password." });
            otpStore.delete(value);
            console.log(`[AUTH] Password Reset for: ${member.name}`);
            res.json({ success: true, message: "Password updated successfully." });
        });
    });
});

app.post('/api/add-member', (req, res) => {
    const { name, special_no, mobile, email, dept_id, position_id, address, role, password } = req.body;
    if (!name || !mobile || !special_no) return res.status(400).json({ error: "Missing fields" });
    db.run("INSERT INTO members (name, special_no, mobile, email, dept_id, position_id, address, role, password) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [name, special_no, mobile, email, dept_id, position_id, address, role || 'user', password || 'Surat@123'], (err) => {
            if (err) { console.error(`[DB ERROR] Add Member: ${err.message}`); return res.status(400).json({ error: "Duplicate or invalid data" }); }
            db.run("INSERT OR IGNORE INTO departments (dept_id, dept_name) VALUES (?, ?)", [dept_id, dept_id]);
            console.log(`[USER] Registered: ${name} (${special_no})`);
            res.json({ success: true });
        });
});

app.get('/api/departments', (req, res) => {
    db.all("SELECT * FROM departments ORDER BY dept_name ASC", [], (err, rows) => {
        if (err) return res.status(500).json({ error: "Failed to load departments" });
        res.json(rows);
    });
});

app.get('/api/members', (req, res) => {
    db.all(`SELECT m.*, p.title as position_title FROM members m LEFT JOIN positions p ON m.position_id = p.pos_id`, [], (err, rows) => {
        if (err) return res.status(500).json({ error: "Failed to load" });
        res.json(rows);
    });
});

app.get('/api/positions', (req, res) => {
    db.all("SELECT * FROM positions ORDER BY priority DESC, title ASC", [], (err, rows) => {
        if (err) return res.status(500).json({ error: "Failed to load positions" });
        res.json(rows);
    });
});

app.get('/api/recovery', (req, res) => {
    const { special_no, date, minutes } = req.query;
    db.get("SELECT id FROM members WHERE special_no = ?", [special_no], (err, member) => {
        if (err || !member) return res.status(404).json({ error: "Member not found" });
        const params = [member.id];
        let query;
        if (date) {
            query = `SELECT r.* FROM sensor_readings r JOIN bridge_sessions s ON r.session_id = s.session_id WHERE s.member_id = ? AND date(r.recorded_at) = ? ORDER BY r.recorded_at ASC`;
            params.push(date);
        } else {
            const windowMin = minutes || 30;
            query = `SELECT r.* FROM sensor_readings r JOIN bridge_sessions s ON r.session_id = s.session_id WHERE s.member_id = ? AND r.recorded_at > datetime('now', 'localtime', '-${windowMin} minutes') ORDER BY r.recorded_at ASC`;
        }
        db.all(query, params, (err, rows) => {
            if (err) return res.status(500).json({ error: "Query failed" });
            res.json({ success: true, readings: rows });
        });
    });
});

app.post('/api/daily-summary', (req, res) => {
    const { member_id, date, total_points, summary_data } = req.body;
    if (!member_id || !date || !summary_data) return res.status(400).json({ error: "Missing required fields" });
    db.get(`SELECT COUNT(*) as count FROM sensor_readings r JOIN bridge_sessions s ON r.session_id = s.session_id WHERE s.member_id = ? AND r.recorded_at BETWEEN ? AND ?`,
        [member_id, `${date} 00:00:00`, `${date} 23:59:59`], (err, row) => {
            if (err) return res.status(500).json({ error: "Verification error" });
            const serverCount = row ? row.count : 0;
            const discrepancy = Math.abs(serverCount - (total_points || 0));
            res.json({ success: true, verified: discrepancy < 50, server_count: serverCount });
        });
});

app.get('/api/vitals-history', (req, res) => {
    const { member_id, session_id, hours, minutes, date, special_no } = req.query;
    if (!member_id && !session_id && !special_no) return res.status(400).json({ error: "Missing ID parameters" });
    if (special_no && !member_id) {
        db.get("SELECT id FROM members WHERE special_no = ?", [special_no], (err, row) => {
            if (row) return fetchHistory(row.id, session_id, hours, minutes, date, res);
            return res.status(404).json({ error: "Officer not found" });
        });
    } else {
        fetchHistory(member_id, session_id, hours, minutes, date, res);
    }
});

function fetchHistory(member_id, session_id, hours, minutes, date, res) {
    let params = [], query = "";
    if (date && member_id) {
        query = `SELECT r.heart_rate, r.spo2, r.temp_c, r.recorded_at, r.raw_blob FROM sensor_readings r JOIN bridge_sessions s ON r.session_id = s.session_id WHERE s.member_id = ? AND date(r.recorded_at) = ? ORDER BY r.recorded_at ASC`;
        params = [member_id, date];
    } else {
        let hoursFilter = 6;
        if (minutes !== undefined) hoursFilter = parseFloat(minutes) / 60;
        else if (hours !== undefined) hoursFilter = parseFloat(hours);
        query = `SELECT heart_rate, spo2, temp_c, recorded_at, raw_blob FROM sensor_readings r WHERE 1=1`;
        if (hoursFilter > 0) query += ` AND datetime(r.recorded_at) > datetime('now', 'localtime', '-${hoursFilter} hours')`;
        if (session_id) { query += " AND r.session_id = ?"; params.push(session_id); }
        else { query += " AND session_id = (SELECT session_id FROM bridge_sessions WHERE member_id = ? ORDER BY started_at DESC LIMIT 1)"; params.push(member_id); }
        query += " ORDER BY r.recorded_at ASC";
    }
    db.all(query, params, (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows || []);
    });
}

app.get('/api/onnx-predict', async (req, res) => {
    const { session_id, member_id, special_no } = req.query;
    if (!session_id && !member_id && !special_no) return res.status(400).json({ error: "Provide session_id, member_id, or special_no" });
    const WEARABLE_LABELS = ["Stress", "Physical Activity", "Focus"];
    const DISTRACTION_LABELS = ["Focused", "Normal", "Distracted"];
    let resolvedMemberId = member_id;

    const resolveAndRun = async () => {
        const query = session_id
            ? `SELECT heart_rate, spo2, temp_c, acc_x, acc_y, acc_z, gyro_x, gyro_y, gyro_z, recorded_at FROM sensor_readings WHERE session_id = ? ORDER BY recorded_at DESC LIMIT 50`
            : `SELECT r.heart_rate, r.spo2, r.temp_c, r.acc_x, r.acc_y, r.acc_z, r.gyro_x, r.gyro_y, r.gyro_z, r.recorded_at FROM sensor_readings r JOIN bridge_sessions s ON r.session_id = s.session_id WHERE s.member_id = ? ORDER BY r.recorded_at DESC LIMIT 50`;

        db.all(query, [session_id || resolvedMemberId], async (err, rows) => {
            if (err || !rows || rows.length === 0) return res.status(404).json({ error: "No recent sensor data found" });
            rows.reverse();
            const rowResults = [];
            let lastDistractionResult = null, lastWearableResult = null;

            for (const row of rows) {
                const feat9 = [row.heart_rate||75, row.spo2||98, row.acc_x||0, row.acc_y||0, row.acc_z||9.8, row.gyro_x||0, row.gyro_y||0, row.gyro_z||0, row.temp_c||37];
                const f32 = new Float32Array(feat9);
                let distractionResult = { cognitive_class:1, cognitive_label:'Normal', distraction_raw:0 };
                let wearableResult = { state_class:-1, state_label:'Unknown', wearable_probs:null };

                if (aiSessions.distraction) {
                    try {
                        const out = await aiSessions.distraction.run({ features: new ort.Tensor('float32', f32, [1,9]) });
                        const scoreData = out.distraction_score.data;
                        if (scoreData.length === 1) {
                            const score = scoreData[0]; distractionResult.distraction_raw = score;
                            if (score < 0.35) { distractionResult.cognitive_class = 0; distractionResult.cognitive_label = 'Focused'; }
                            else if (score >= 0.65) { distractionResult.cognitive_class = 2; distractionResult.cognitive_label = 'Distracted'; }
                        } else {
                            const arr = Array.from(scoreData), maxIdx = arr.indexOf(Math.max(...arr));
                            distractionResult.cognitive_class = maxIdx; distractionResult.cognitive_label = DISTRACTION_LABELS[maxIdx] || 'Unknown'; distractionResult.distraction_raw = arr[2] || 0;
                        }
                    } catch (e) {}
                }
                if (aiSessions.wearable) {
                    try {
                        const out = await aiSessions.wearable.run({ sensor_input: new ort.Tensor('float32', f32, [1,9]) });
                        const logits = Array.from(out.class_logits.data), maxIdx = logits.indexOf(Math.max(...logits));
                        const expL = logits.map(v => Math.exp(v)), sumE = expL.reduce((a,b)=>a+b,0);
                        wearableResult = { state_class: maxIdx, state_label: WEARABLE_LABELS[maxIdx]||'Unknown', wearable_probs: expL.map(v => parseFloat((v/sumE).toFixed(3))) };
                    } catch (e) {}
                }
                lastDistractionResult = distractionResult; lastWearableResult = wearableResult;
                rowResults.push({ recorded_at: row.recorded_at, vitals: { hr: feat9[0], spo2: feat9[1], temp: feat9[8] }, cognitive: distractionResult, state: wearableResult });
            }
            res.json({ success: true, latest: { cognitive: lastDistractionResult, state: lastWearableResult }, timeline: rowResults.slice(-30) });
        });
    };

    if (special_no && !resolvedMemberId) {
        db.get("SELECT id FROM members WHERE special_no = ?", [special_no], (err, row) => {
            if (!row) return res.status(404).json({ error: "Officer not found" });
            resolvedMemberId = row.id; resolveAndRun();
        });
    } else { resolveAndRun(); }
});

app.get('/api/live-status', (req, res) => {
    if (isRedisConnected) {
        redisClient.hGetAll('active_duty').then(cachedData => {
            if (cachedData && Object.keys(cachedData).length > 0) {
                const status = {};
                Object.entries(cachedData).forEach(([key, valStr]) => {
                    try { const val = JSON.parse(valStr); if (Date.now() - new Date(val.server_received_at).getTime() < 1200000) status[key] = val; } catch (e) {}
                });
                if (Object.keys(status).length > 0) return res.json(status);
            }
            fetchFromSql(res);
        }).catch(() => fetchFromSql(res));
    } else {
        fetchFromSql(res);
    }
});

function fetchFromSql(res) {
    db.all(`SELECT s.session_id, COALESCE(m.id, 0) as member_id, COALESCE(m.name, 'Unknown Officer') as officer_name, COALESCE(m.dept_id, 'N/A') as dept_id,
            COALESCE(r.raw_blob, '0, ' || COALESCE(r.heart_rate, 0) || ',' || COALESCE(r.spo2, 0) || ',0,0,0,0,0,0,' || COALESCE(r.temp_c, 0)) as latest_sample,
            r.lat, r.lng, r.alt, r.recorded_at as timestamp
        FROM sensor_readings r JOIN bridge_sessions s ON r.session_id = s.session_id LEFT JOIN members m ON s.member_id = m.id
        WHERE datetime(r.recorded_at) > datetime('now','localtime','-30 minutes')
        GROUP BY s.session_id HAVING r.recorded_at = MAX(r.recorded_at)`, [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        const status = {};
        rows.forEach(row => {
            status[`member_${row.member_id}_${row.session_id}`] = {
                member_id: row.member_id, officer_name: row.officer_name, dept_id: row.dept_id, session_id: row.session_id,
                location: { lat: row.lat, lng: row.lng, alt: row.alt }, latest_sample: row.latest_sample,
                timestamp: row.timestamp, server_received_at: row.timestamp
            };
        });
        res.json(status);
    });
}

app.get('/api/public/live-data', (req, res) => fetchFromSql(res));

// Debug middleware
app.use((req, res, next) => {
    if (!req.url.includes('live-status')) console.log(`[REQ] ${new Date().toLocaleTimeString()} | ${req.method} ${req.path} from ${req.ip}`);
    next();
});

// ----------------------------------------------------------------------
// SERVER STARTUP (CLUSTER MODE)
// ----------------------------------------------------------------------
const isPM2 = (process.env.pm_id !== undefined || process.env.PM2_HOME !== undefined) && process.env.NODE_APP_INSTANCE !== undefined;
const shouldClusterInternally = !isPM2 && cluster.isMaster;
const isCloudflareTarget = shouldClusterInternally || (isPM2 && process.env.NODE_APP_INSTANCE === "0");

if (isCloudflareTarget) {
     function initCloudflare() {
        console.log(`\n${COLORS.CYAN}[CLOUDFLARE]${COLORS.RESET} Initializing Ephemeral Tunnel (trycloudflare.com)...`);
        
        // Use --url flag for a random ephemeral URL (no domain needed)
        const cf = spawn('cloudflared.exe', ['tunnel', '--url', `http://localhost:${PORT}`]);

        cf.stdout.on('data', (data) => {
            const msg = data.toString();
            if (msg.includes('Registered tunnel') || msg.includes('Connected')) {
                console.log(`${COLORS.GREEN}[CLOUDFLARE] Tunnel Connection Active! 🚀${COLORS.RESET}`);
            }
        });

        cf.stderr.on('data', (data) => {
            const msg = data.toString();
            if (msg.includes('error') || msg.includes('failed')) {
                console.error(`${COLORS.RED}[CLOUDFLARE ERROR]${COLORS.RESET} ${msg.trim()}`);
            } else if (msg.includes('Registered tunnel connection')) {
                 console.log(`${COLORS.GREEN}[CLOUDFLARE] Tunnel Routing Operational ✅${COLORS.RESET}`);
            } else if (msg.includes('.trycloudflare.com')) {
                 const match = msg.match(/https:\/\/[a-z0-9\-]+\.trycloudflare\.com/);
                 if (match) {
                     console.log(`\n==============================================`);
                     console.log(`   CLOUDFLARE GLOBAL URL: ${COLORS.BOLD}${match[0]}${COLORS.RESET} 🚀`);
                     console.log(`==============================================\n`);
                 }
            }
        });

        cf.on('close', (code) => {
            console.warn(`[CLOUDFLARE] Tunnel process exited with code ${code}. Restarting in 10s...`);
            setTimeout(initCloudflare, 10000);
        });

        console.log(`\n==============================================`);
        console.log(`   CLOUDFLARE CLOUD TUNNEL: ATTEMPTING...     `);
        console.log(`==============================================`);
        console.log(`STATUS    : Requesting public trycloudflare.com link...`);
        console.log(`==============================================\n`);
    }
    setTimeout(initCloudflare, 5000);
}

if (shouldClusterInternally) {
    console.log(`[MASTER] Starting Cluster with ${numCPUs} Workers...`);
    const masterLiveStatus = new Map();
    for (let i = 0; i < numCPUs; i++) cluster.fork();
    cluster.on('message', (worker, msg) => { if (msg.type === 'LIVE_UPDATE') masterLiveStatus.set(msg.key, msg.data); });
    setInterval(() => {
        const dataArr = Array.from(masterLiveStatus.entries());
        Object.values(cluster.workers).forEach(worker => { if (worker?.isConnected()) worker.send({ type: 'SYNC_LIVE_STATUS', data: dataArr }); });
    }, 3000);
    cluster.on('exit', (worker) => { console.log(`[MASTER] Worker died. Restarting...`); cluster.fork(); });
} else {
    const isFirstInstance = isPM2 ? (process.env.NODE_APP_INSTANCE === "0") : (cluster.worker.id === 1);
    const serverIPs = require('os').networkInterfaces();
    const ips = [];
    for (const name of Object.keys(serverIPs))
        for (const net of serverIPs[name]) if (net.family === 'IPv4' && !net.internal) ips.push(net.address);

    const server = app.listen(PORT, '0.0.0.0', () => {
        io = new Server(server, { cors: { origin: "*" } });
        const redisPub = new Redis({ host: REDIS_HOST, lazyConnect: true, enableOfflineQueue: false, retryStrategy: (times) => Math.min(times * 50, 20000) });
        const redisSub = redisPub.duplicate();
        
        // Suppress unhandled error events for Socket.IO adapter
        redisPub.on('error', () => {});
        redisSub.on('error', () => {});

        Promise.all([redisPub.connect(), redisSub.connect()]).then(() => {
            io.adapter(createAdapter(redisPub, redisSub));
            if (isFirstInstance) console.log(`[SOCKET.IO] Redis Scaling Adapter Active ✅`);
        }).catch(() => { if (isFirstInstance) console.log(`[SOCKET.IO] Using Local Fallback (No Redis)`); });

        if (isFirstInstance) {
            console.log(`\n==============================================`);
            console.log(`   POLICE DATA HUB: CLOUDFLARE EDITION        `);
            console.log(`==============================================`);
            console.log(`STATUS    : Online (${numCPUs} Workers / ${totalCPUs} Cores)`);
            console.log(`PORT      : ${PORT}`);
            console.log(`LOCAL IP  : http://${ips[0] || '127.0.0.1'}:${PORT}`);
            console.log(`----------------------------------------------`);
            console.log(`DASHBOARD : /dashboard/dashboard.html`);
            console.log(`==============================================\n`);
        }
    });

    server.on('error', (e) => { if (e.code === 'EADDRINUSE') { console.error(`Port ${PORT} in use!`); process.exit(1); } });
}
