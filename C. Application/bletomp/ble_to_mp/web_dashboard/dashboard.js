// Smart Server URL Detection
let SERVER_URL = localStorage.getItem('police_server_url');

// Auto-detect server URL from currently visited origin (Cloud, IP, or Domain)
if (window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1") {
    SERVER_URL = window.location.origin;
    localStorage.setItem('police_server_url', SERVER_URL);
}

if (!SERVER_URL || SERVER_URL === "null" || SERVER_URL === "undefined") {
    SERVER_URL = window.location.origin;
    localStorage.setItem('police_server_url', SERVER_URL);
}

if (SERVER_URL) {
    SERVER_URL = SERVER_URL.replace(/\/+$/, ""); // Trim trailing slashes
    if (window.location.protocol === 'https:' && SERVER_URL.startsWith('http:')) {
        SERVER_URL = SERVER_URL.replace("http:", "https:");
    }
}

if (!SERVER_URL) {
    window.location.href = 'index.html';
}

// Helper for fetching with ngrok bypass
async function authedFetch(url, options = {}) {
    if (!options.headers) options.headers = {};
    options.headers['ngrok-skip-browser-warning'] = 'true';
    return fetch(url, options);
}

// --- REAL-TIME WEBSOCKET (SOCKET.IO) ---
const socket = io(SERVER_URL);

socket.on('connect', () => {
    console.log("[WS] Dashboard Connected to Backend Feed");
});

socket.on('live-vitals-update', (data) => {
    // 1. UPDATE WATCHLIST IN AI HUB
    updateAIWatchlist(data);

    // 2. CHECK IF MONITORING THIS SESSION
    if (selectedLiveSessionId === data.session_id || selectedLiveSessionId === `mid:${data.member_id}`) {
        // Vital update logic...
        // Instant update of UI components
        const sample = data.latest_sample || "";
        let hr = "--", spo2 = "--", temp = "--";

        if (sample.includes('HR:')) {
            hr = sample.match(/HR:([\d.]+)/)?.[1] || "--";
            temp = sample.match(/Temp:([\d.]+)/)?.[1] || "--";
            spo2 = sample.match(/SpO2:([\d.]+)/)?.[1] || "98";
        } else {
            const s = sample.split(',');
            if (s.length >= 10) {
                hr = s[1]; spo2 = s[2]; temp = s[9];
            }
        }

        document.getElementById('lp_hr').innerHTML = `${hr} <span style="font-size:12px; color: var(--text-light); font-weight: 400;">bpm</span>`;
        document.getElementById('lp_spo2').innerHTML = `${spo2} <span style="font-size:12px; color: var(--text-light); font-weight: 400;">%</span>`;
        document.getElementById('lp_temp').innerHTML = `${temp} <span style="font-size:12px; color: var(--text-light); font-weight: 400;">°C</span>`;

        // Update AI Results
        if (data.ai) {
            const actEl = document.getElementById('lp_ai_activity');
            const disEl = document.getElementById('lp_ai_distraction');
            if (actEl) actEl.innerText = data.ai.activity || "Stationary";
            if (disEl) {
                disEl.innerText = data.ai.distraction || "Normal";
                disEl.style.color = data.ai.distraction === "DISTRACTED!" ? "#ef4444" : "var(--text)";
            }
        }

        // Add to graph in real-time (not full fetch) if needed, 
        // but for now we let the regular 5s polling handle history to keep graphs clean
    }
});

// --- TRANSLATION DATA ---
const translations = {
    en: {
        nav_dashboard: "Dashboard",
        nav_officer_status: "Officer Status",
        nav_officer_details: "Officer Details",
        nav_live_profile: "Live Profile",
        btn_add_officer: "Add New Officer",
        nav_sql_hub: "SQL Data Hub",
        nav_live_map: "Live Fleet Map",
        nav_reports: "Reports",
        nav_logout: "Logout",
        command_center: "Command Center",
        refresh_connection: "Refresh Connection",
        admin_officer: "Admin Officer",
        total_officers: "Total Officers",
        active_duty: "Active Duty",
        sql_explorer: "SQL Explorer",
        view_historical_data: "View Historical Data",
        live_vitals_header: "Live Officer Vitals",
        streaming_logic: "Streaming Live Data",
        waiting_ble: "Waiting for incoming BLE data...",
        officer_status_header: "Field Duty Status",
        officer_mgmt_header: "Officer Management",
        refresh: "Refresh",
        th_special_no: "Special No",
        th_officer_name: "Officer Name",
        th_rank: "Rank",
        th_department: "Department",
        th_contact: "Contact",
        th_station: "Station",
        th_status: "Status",
        th_actions: "Actions",
        loading_data: "Loading Data...",
        recent_sql_bridge: "Recent SQL Bridge Sessions",
        full_explorer: "Full Explorer",
        th_session_id: "Session ID",
        th_officer: "Officer",
        th_mac_address: "MAC Address",
        th_auth_token: "Auth Token",
        th_started_at: "Started At",
        th_action: "Action",
        loading_sql: "Loading SQL Records...",
        personnel_status_header: "All Registered Personnel Status",
        search_placeholder: "Search by name or number...",
        th_hrpn: "HRPN",
        th_email: "Email",
        th_dept_rank: "Dept & Rank",
        th_duty_status: "Duty Status",
        heart_rate: "Heart Rate",
        spo2: "SpO2",
        realtime_profile_header: "Real-time Health Profile",
        select_officer_placeholder: "Select Officer to Monitor...",
        nav_ai_hub: "AI Behavioral Hub",
        lp_no_selection_msg: "Please select an active officer from the dropdown to view live 10-minute trends.",
        register_officer_header: "Register New Officer",
        cancel: "Cancel",
        btn_register: "Register Officer",
        officer_profile_header: "Officer Profile",
        loading: "Loading...",
        assigned_station: "Assigned Station",
        latest_live_vitals: "Latest Live Vitals",
        live_trend_header: "Live Vitals Trend (Last 10 Min)",
        close: "Close",
        full_name: "Full Name",
        mobile: "Mobile",
        select_rank_placeholder: "Select Rank...",
        temperature: "Temperature"
    },
    gu: {
        nav_dashboard: "ડેશબોર્ડ",
        nav_officer_status: "અધિકારીની સ્થિતિ",
        nav_officer_details: "અધિકારીની વિગતો",
        nav_live_profile: "લાઇવ પ્રોફાઇલ",
        btn_add_officer: "નવો અધિકારી ઉમેરો",
        nav_sql_hub: "SQL ડેટા હબ",
        nav_live_map: "લાઇવ ફ્લીટ મેપ",
        nav_reports: "રિપોર્ટ્સ",
        nav_logout: "લોગઆઉટ",
        command_center: "કમાન્ડ સેન્ટર",
        refresh_connection: "કનેક્શન રીફ્રેશ કરો",
        admin_officer: "એડમિન અધિકારી",
        total_officers: "કુલ અધિકારીઓ",
        active_duty: "ચાલુ ફરજ પર",
        sql_explorer: "SQL એક્સપ્લોરર",
        view_historical_data: "ઐતિહાસિક ડેટા જુઓ",
        live_vitals_header: "લાઇવ અધિકારી વાઇટલ્સ",
        streaming_logic: "લાઇવ ડેટા સ્ટ્રીમિંગ",
        waiting_ble: "આવનારા BLE ડેટાની રાહ જોવી...",
        officer_status_header: "ફીલ્ડ ડ્યુટી સ્ટેટસ",
        officer_mgmt_header: "અધિકારી સંચાલન",
        refresh: "રીફ્રેશ",
        th_special_no: "સ્પેશિયલ નંબર",
        th_officer_name: "અધિકારીનું નામ",
        th_rank: "રેન્ક",
        th_department: "વિભાગ",
        th_contact: "સંપર્ક",
        th_station: "સ્ટેશન",
        th_status: "સ્થિતિ",
        th_actions: "ક્રિયાઓ",
        loading_data: "ડેટા લોડ થઈ રહ્યો છે...",
        recent_sql_bridge: "તાજેતરના SQL બ્રીજ સત્રો",
        full_explorer: "સંપૂર્ણ એક્સપ્લોરર",
        th_session_id: "સત્ર ID",
        th_officer: "અધિકારી",
        th_mac_address: "MAC સરનામું",
        th_auth_token: "Auth ટોકન",
        th_started_at: "શરૂ થયાનો સમય",
        th_action: "ક્રિયા",
        loading_sql: "SQL રેકોર્ડ્સ લોડ થઈ રહ્યા છે...",
        personnel_status_header: "તમામ નોંધાયેલા કર્મચારીઓની સ્થિતિ",
        search_placeholder: "નામ અથવા નંબર દ્વારા શોધો...",
        th_hrpn: "HRPN",
        th_email: "ઇમેઇલ",
        th_dept_rank: "વિભાગ અને રેન્ક",
        th_duty_status: "ફરજ સ્થિતિ",
        heart_rate: "હૃદયના ધબકારા",
        spo2: "SpO2 (ઓક્સિજન)",
        realtime_profile_header: "રીઅલ-ટાઇમ હેલ્થ પ્રોફાઇલ",
        select_officer_placeholder: "મોનિટર કરવા માટે અધિકારી પસંદ કરો...",
        lp_no_selection_msg: "લાઇવ ૧૦-મિનિટના ટ્રેન્ડ જોવા માટે કૃપા કરીને ડ્રોપડાઉનમાંથી સક્રિય અધિકારી પસંદ કરો.",
        register_officer_header: "નવા અધિકારીની નોંધણી કરો",
        cancel: "રદ કરો",
        btn_register: "અધિકારીની નોંધણી કરો",
        officer_profile_header: "અધિકારી પ્રોફાઇલ",
        loading: "લોડ થઈ રહ્યું છે...",
        assigned_station: "સોંપેલ સ્ટેશન",
        latest_live_vitals: "નવીનતમ લાઇવ વાઇટલ્સ",
        live_trend_header: "લાઇવ વાઇટલ્સ ટ્રેન્ડ (છેલ્લી ૧૦ મિનિટ)",
        close: "બંધ કરો",
        full_name: "પૂરું નામ",
        mobile: "મોબાઇલ",
        select_rank_placeholder: "રેન્ક પસંદ કરો...",
        nav_ai_hub: "AI બિહેવિયરલ હબ",
        temperature: "તાપમાન"
    }
};

let currentLang = localStorage.getItem('dashboard_lang') || 'en';
let currentTempUnit = localStorage.getItem('dashboard_temp_unit') || 'C';

function changeTempUnit(unit) {
    currentTempUnit = unit;
    localStorage.setItem('dashboard_temp_unit', unit);

    currentGraphTempUnit = unit; // Always sync variable
    const graphSelect = document.getElementById('graphTempUnitSelect');
    if (graphSelect) {
        graphSelect.value = unit;
    }

    // Refresh active views
    renderLiveVitals(latestLiveStatusMap);
    if (document.getElementById('officerDetailModal').style.display === 'flex') {
        const specialNo = document.getElementById('det_special_no').innerText;
        if (specialNo) openOfficerDetail(specialNo);
    }
    if (typeof selectedLiveSessionId !== 'undefined' && selectedLiveSessionId) {
        updateLiveProfileData(selectedLiveSessionId);
    }
}

function formatTempDisplay(celsiusVal) {
    if (celsiusVal === 'N/A' || isNaN(parseFloat(celsiusVal))) return { val: 'N/A', unit: '°C' };
    let c = parseFloat(celsiusVal);
    if (currentTempUnit === 'F') {
        let f = (c * 9 / 5) + 32;
        return { val: f.toFixed(1), unit: '°F' };
    }
    return { val: c.toFixed(1), unit: '°C' };
}

function applyTranslations() {
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        if (translations[currentLang][key]) {
            el.innerText = translations[currentLang][key];
        }
    });

    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
        const key = el.getAttribute('data-i18n-placeholder');
        if (translations[currentLang][key]) {
            el.placeholder = translations[currentLang][key];
        }
    });
}

function changeLanguage(lang) {
    currentLang = lang;
    localStorage.setItem('dashboard_lang', lang);
    applyTranslations();

    // Re-render dynamic content if needed
    renderLiveVitals(latestLiveStatusMap);
    renderPersonnelStatus();
}

let currentGraphTempUnit = 'C';
function changeGraphTempUnit(unit) {
    currentGraphTempUnit = unit;
    if (selectedLiveSessionId) {
        // Force immediate refresh without 'none' for visual feedback
        updateLiveProfileData(selectedLiveSessionId, true);
    }
}

function formatTemp(celsius, unit) {
    if (celsius === 'N/A' || isNaN(parseFloat(celsius))) return 0;
    let c = parseFloat(celsius);
    if (unit === 'F') return (c * 9 / 5) + 32;
    return c;
}

let globalMembers = [];
let latestLiveStatusMap = {}; // Current bridging sessions
let routeMap = null;
let routePolyline = null;
let routeMarkers = [];
let liveChart = null;
let livePollInterval = null;
let selectedLiveMemberId = null;

// --- E2EE DECRYPTION LAYER ---
const E2EE_KEY = CryptoJS.enc.Utf8.parse('POLICE_DATA_HUB_SECURE_KEY_12345');
const E2EE_IV = CryptoJS.enc.Utf8.parse('PDH_SECURE_IV_12');

function decryptSample(sampleStr) {
    if (!sampleStr || !sampleStr.startsWith('e2e:')) return sampleStr;
    try {
        const ciphertext = sampleStr.substring(4);
        const decrypted = CryptoJS.AES.decrypt(ciphertext, E2EE_KEY, {
            iv: E2EE_IV,
            mode: CryptoJS.mode.CBC,
            padding: CryptoJS.pad.Pkcs7
        });
        return decrypted.toString(CryptoJS.enc.Utf8);
    } catch (e) {
        console.error("Decryption Failed", e);
        return "ERROR,0,0,0,0,0,0,0,0,0";
    }
}

// Universal Parser for Device Formats
function parseVitals(sampleStr) {
    let hr = '0', spo2 = '0', temp = 'N/A';
    if (!sampleStr) return { hr, spo2, temp };

    if (sampleStr.match(/HR[:=]/i) || sampleStr.match(/Temp[:=]/i)) {
        // Formats: "HR:67.1,Temp:30.6" OR "HR=0.0 | SpO2=90.0 | Temp=36.8 | IR=110771"
        const parseVal = (key) => {
            const match = sampleStr.match(new RegExp(key + '[:=]\\s*([^,|]+)', 'i'));
            return match ? match[1].trim() : null;
        };
        hr = parseVal('HR') || '0';
        spo2 = parseVal('SpO2') || '98'; // Default to 98
        temp = parseVal('Temp') || 'N/A';
    } else {
        // Standard Legacy Format: "esp_ts,hr,spo2,ax,ay,az,gx,gy,gz,temp"
        const parts = sampleStr.split(',');
        hr = parts[1] || '0';
        spo2 = parts[2] || '0';
        temp = parts[9] || 'N/A';
    }
    return { hr, spo2, temp };
}

// Initial Load
document.addEventListener('DOMContentLoaded', () => {
    // Initial Load Setup
    const langSelect = document.getElementById('langSelect');
    if (langSelect) langSelect.value = currentLang;
    const tempSelect = document.getElementById('tempUnitSelect');
    if (tempSelect) tempSelect.value = currentTempUnit;
    const graphTempSelect = document.getElementById('graphTempUnitSelect');
    if (graphTempSelect) {
        graphTempSelect.value = currentTempUnit;
        currentGraphTempUnit = currentTempUnit;
    }

    applyTranslations();

    fetchMembers();
    fetchPositions();
    // Start Live Polling
    fetchLiveStatus();
    fetchRecentSql();

    // Check for session_id in URL to auto-open route map
    const urlParams = new URLSearchParams(window.location.search);
    const sid = urlParams.get('sid');
    if (sid) {
        setTimeout(() => {
            // Find session info if possible, or just use placeholders
            openRouteMap(sid, 'Tracking Session', 'Requested via Link');
        }, 1000);
    }

    setInterval(() => {
        fetchLiveStatus();
        fetchRecentSql();
    }, 5000); // Live Dashboard Refresh: every 5 seconds

    setInterval(() => {
        fetchMembers();
    }, 60000); // Member list updates once per minute
});

async function fetchLiveStatus() {
    try {
        const res = await authedFetch(`${SERVER_URL}/api/live-status`);
        if (!res.ok) return;
        latestLiveStatusMap = await res.json();
        renderLiveVitals(latestLiveStatusMap);
        renderPersonnelStatus();
        updateLiveSelector();
    } catch (e) {
        console.warn("Live status fetch failed");
    }
}

function renderLiveVitals(statusMap) {
    const grid = document.getElementById('liveVitalsGrid');
    const allSessions = Object.keys(statusMap);

    // DEDUPLICATION: Group by Officer Name and keep the LATEST session
    const uniqueOfficers = {};
    allSessions.forEach(key => {
        const entry = statusMap[key];
        const officerId = entry.member_id || entry.officer_name; // Use ID if possible
        if (!uniqueOfficers[officerId] ||
            new Date(entry.timestamp.replace(' ', 'T') + 'Z') > new Date(uniqueOfficers[officerId].timestamp.replace(' ', 'T') + 'Z')) {
            uniqueOfficers[officerId] = entry;
        }
    });

    const sessions = Object.values(uniqueOfficers);
    grid.innerHTML = '';

    // Update live count stat
    const activeCount = sessions.length;
    const activeEl = document.getElementById('activeOfficers');
    if (activeEl) {
        activeEl.innerText = activeCount;
    }

    if (activeCount === 0) {
        grid.innerHTML = '<div class="no-data-msg">Waiting for incoming BLE data...</div>';
        return;
    }

    sessions.forEach(data => {
        const decryptedStr = decryptSample(data.latest_sample || "");
        const { hr, spo2, temp } = parseVitals(decryptedStr);
        const sid = data.session_id;

        const alt = (data.location && data.location.alt) ? parseFloat(data.location.alt).toFixed(1) : '0.0';
        const timestamp = data.timestamp || '00:00:00 00:00:00';

        // Inactivity Check (4 minute threshold for Grey Out)
        const lastSeen = new Date(timestamp.replace(' ', 'T') + 'Z');
        const diffMins = (Date.now() - lastSeen.getTime()) / 60000;
        const isInactive = diffMins > 4;
        const isOffline = diffMins > 20; // 20 minute threshold for complete removal

        if (isOffline) return; // Skip rendering if offline
        const isSensorLost = data.technical_status === "SENSOR_LOST";

        const isCritical = parseFloat(hr) > 110 || parseFloat(spo2) < 94 || (temp !== 'N/A' && parseFloat(temp) > 38);

        const labels = {
            en: { online: "Online", inactive: "Inactive", link_lost: "DEVICE LINK LOST", last_seen: "Last seen", hr: "Heart Rate", ago: "ago" },
            gu: { online: "ઓનલાઇન", inactive: "નિષ્ક્રિય", link_lost: "ડિવાઇસ લિંક ખોવાઈ", last_seen: "છેલ્લે જોયું", hr: "હૃદયના ધબકારા", ago: "પહેલા" }
        };
        const l = labels[currentLang];

        const card = document.createElement('div');
        card.className = `vitals-card ${isInactive ? 'inactive' : ''} ${isSensorLost ? 'sensor-lost' : ''}`;
        card.innerHTML = `
            <div class="card-header">
                <div class="officer-info">
                    <h4>${data.officer_name || 'Unknown'}</h4>
                    <span>${data.dept_id || 'N/A'}</span>
                </div>
                <div class="status-badge ${isSensorLost ? 'critical blink' : (isInactive ? 'inactive' : 'active')}">
                    ${isSensorLost ? l.link_lost : (isInactive ? l.inactive : l.online)}
                </div>
            </div>
            <span class="time-stamp"><i class="far fa-clock"></i> ${l.last_seen}: ${timestamp.includes(' ') ? timestamp.split(' ')[1] : timestamp} 
                ${isInactive ? `(${Math.floor(diffMins)}m ${l.ago})` : ''}</span>
            <div class="metrics-row">
                <div class="metric ${parseFloat(hr) > 100 ? 'critical' : ''}">
                    <label>${l.hr}</label>
                    <span class="val">${hr}</span>
                    <span class="unit">bpm</span>
                </div>
                <div class="metric ${parseFloat(spo2) < 95 ? 'critical' : ''}">
                    <label>SpO2</label>
                    <span class="val">${spo2}</span>
                    <span class="unit">%</span>
                </div>
                <!-- <div class="metric ${temp !== 'N/A' && parseFloat(temp) > 37.5 ? 'critical' : ''}">
                    <label>Temperature</label>
                    <span class="val">${formatTempDisplay(temp).val}</span>
                    <span class="unit">${formatTempDisplay(temp).unit}</span>
                </div> -->
            </div>
            <div class="location-info">
                <span><i class="fas fa-mountain"></i> ${alt}m Alt</span>
                <div style="display: flex; gap: 8px;">
                    <a href="https://www.google.com/maps?q=${data.location ? data.location.lat : 0},${data.location ? data.location.lng : 0}" target="_blank" class="location-link">
                        <i class="fas fa-map-marker-alt"></i> Pin
                    </a>
                    <button class="location-link" onclick="openLiveProfile('${sid}')" style="background: rgba(239, 68, 68, 0.1); border:none; color: #ef4444; cursor:pointer;">
                        <i class="fas fa-chart-line"></i> Graph
                    </button>
                    <button class="location-link" onclick="openRouteMap('${data.session_id || key.split('_').pop()}', '${data.officer_name || 'Unknown'}', '${timestamp}', '${data.member_id}')" style="background: rgba(111, 66, 193, 0.1); border:none; cursor:pointer;">
                        <i class="fas fa-route"></i> Route (Day)
                    </button>
                </div>
            </div>
        `;
        grid.appendChild(card);
    });
}
async function fetchMembers() {
    try {
        const res = await authedFetch(`${SERVER_URL}/api/members`);
        if (!res.ok) throw new Error('Failed to fetch');

        globalMembers = await res.json(); // Store globally
        renderTable(globalMembers);
        updateStats(globalMembers);
        renderPersonnelStatus();
    } catch (e) {
        document.getElementById('memberTableBody').innerHTML = `
            <tr><td colspan="7" class="error-text">Failed to connect to server at ${SERVER_URL}. <br>Please check if LocalTunnel/Server is running.</td></tr>
        `;
    }
}

// --- NEW VIEW NAVIGATION & PERSONNEL LOGIC ---

function showSection(sectionId) {
    // Hide all
    document.querySelectorAll('.view-section').forEach(s => s.style.display = 'none');
    document.querySelectorAll('.nav-links li').forEach(l => l.classList.remove('active'));

    // Show selected
    document.getElementById(sectionId).style.display = 'block';

    // Stop live polling if leaving live section
    if (sectionId !== 'liveProfileSection') {
        stopLivePolling();
    }

    // Highlight nav
    if (sectionId === 'dashboardSection') {
        document.getElementById('navDash').classList.add('active');
    } else if (sectionId === 'officerStatusSection') {
        document.getElementById('navStatus').classList.add('active');
        renderOfficerStatus();
    } else if (sectionId === 'officerDetailsSection') {
        document.getElementById('navDetails').classList.add('active');
        renderOfficerDetails();
    } else if (sectionId === 'liveProfileSection') {
        document.getElementById('navLive').classList.add('active');
        updateLiveSelector();
    } else if (sectionId === 'aiBehaviorHubSection') {
        document.getElementById('navAI').classList.add('active');
        populateAISelector();
    }
}

function populateAISelector() {
    const selector = document.getElementById('aiOfficerSelector');
    if (!selector) return;
    const current = selector.value;
    selector.innerHTML = '<option value="">Select Officer to Analyze...</option>';

    // Show all members, highlighting online ones
    const sortedMembers = [...globalMembers].sort((a, b) => a.name.localeCompare(b.name));

    sortedMembers.forEach(m => {
        const liveData = Object.values(latestLiveStatusMap).find(s => s.member_id == m.id);
        const opt = document.createElement('option');
        if (liveData) {
            opt.value = liveData.session_id;
            opt.textContent = `🟢 ${m.name} (${m.dept_id})`;
        } else {
            opt.value = `mid:${m.id}`;
            opt.textContent = `⚪ ${m.name} (${m.dept_id})`;
        }
        selector.appendChild(opt);
    });
    selector.value = current;
}

let selectedAISessionId = null;

function selectAIProfile(sessionId) {
    selectedAISessionId = sessionId;
    const session = latestLiveStatusMap[sessionId] || globalMembers.find(m => `mid:${m.id}` === sessionId);

    if (session) {
        document.getElementById('aiActiveOfficerName').innerText = session.officer_name || session.name;

        // Repopulate Log from Memory
        const logEl = document.getElementById('aiBehaviorLog');
        if (logEl) {
            logEl.innerHTML = `<h4>Behavior History for ${session.officer_name || session.name}</h4>`;
            const history = aiBehaviorMemory.get(sessionId) || [];
            history.forEach(entry => {
                const line = document.createElement('div');
                line.className = 'behavior-entry';
                line.style.borderLeft = `3px solid ${entry.distraction === 'DISTRACTED!' ? '#ef4444' : '#10b981'}`;
                line.style.paddingLeft = '8px';
                line.style.marginBottom = '5px';
                line.innerHTML = `<span style="color:#64748b">[${entry.time}]</span> <b>${entry.activity}</b> | Distraction: ${entry.distraction}`;
                logEl.appendChild(line);
            });
            logEl.scrollTop = logEl.scrollHeight;
        }

        // Sync with primary live monitor too
        if (!sessionId.startsWith('mid:')) selectLiveProfile(sessionId);
    }
}

const aiBehaviorMemory = new Map(); // Session -> [logs]

function updateAIWatchlist(data) {
    const container = document.getElementById('aiWatchlistItems');
    if (!container) return;

    // Maintain local memory for log
    if (!aiBehaviorMemory.has(data.session_id)) aiBehaviorMemory.set(data.session_id, []);
    const log = aiBehaviorMemory.get(data.session_id);

    if (data.ai) {
        const time = new Date().toLocaleTimeString();
        const msg = `${time} - Detected Activity: ${data.ai.activity || 'Stationary'} | Distraction: ${data.ai.distraction}`;
        if (log.length === 0 || log[log.length - 1].activity !== data.ai.activity) {
            log.push({ time, activity: data.ai.activity, distraction: data.ai.distraction });
            if (log.length > 30) log.shift();

            // If active view, update log
            if (selectedAISessionId === data.session_id) {
                const logEl = document.getElementById('aiBehaviorLog');
                const line = document.createElement('div');
                line.className = 'behavior-entry';
                line.style.borderLeft = `3px solid ${data.ai.distraction === 'DISTRACTED!' ? '#ef4444' : '#10b981'}`;
                line.style.paddingLeft = '8px';
                line.style.marginBottom = '5px';
                line.innerHTML = `<span style="color:#64748b">[${time}]</span> <b>${data.ai.activity}</b> | Distraction: ${data.ai.distraction}`;
                logEl.appendChild(line);
                logEl.scrollTop = logEl.scrollHeight;
            }
        }
    }

    // Update the Sidebar Summary List
    let itemEl = document.getElementById(`watchlist_${data.session_id}`);
    if (!itemEl) {
        itemEl = document.createElement('div');
        itemEl.id = `watchlist_${data.session_id}`;
        itemEl.className = 'glass-card';
        itemEl.style.padding = '12px';
        itemEl.style.marginBottom = '10px';
        itemEl.style.cursor = 'pointer';
        itemEl.onclick = () => {
            document.getElementById('aiBehaviorHubSection').style.display = 'block';
            selectAIProfile(data.session_id);
            document.getElementById('aiOfficerSelector').value = data.session_id;
        };
        container.appendChild(itemEl);
    }

    const distScore = data.ai?.distraction_raw || 0;
    const isDistracted = data.ai?.distraction === 'DISTRACTED!';

    itemEl.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center;">
            <b>${data.officer_name}</b>
            <span class="badge-${isDistracted ? 'sim' : 'real'}" style="font-size:9px;">${data.ai?.activity || 'Stationary'}</span>
        </div>
        <div style="font-size:11px; margin-top:5px; color:#666;">
            Distraction: <span style="color:${isDistracted ? '#ef4444' : '#10b981'}; font-weight:700;">${(distScore * 100).toFixed(0)}%</span>
        </div>
    `;

    // If this is the active detailed view, update the main widgets
    if (selectedAISessionId === data.session_id) {
        const distLabel = document.getElementById('ai_dist_label');
        const distBar = document.getElementById('ai_dist_bar');
        const actLabel = document.getElementById('ai_activity_label');

        if (distLabel) distLabel.innerText = data.ai?.distraction || 'Normal';
        if (distBar) distBar.style.width = `${(distScore * 100).toFixed(0)}%`;
        if (actLabel) actLabel.innerText = data.ai?.activity || 'Stationary';

        const card = document.getElementById('aiDistractionCard');
        if (card) {
            card.style.borderBottomColor = isDistracted ? '#ef4444' : '#10b981';
            if (isDistracted) card.classList.add('ai-pulse-alert');
            else card.classList.remove('ai-pulse-alert');
        }
    }
}

function renderPersonnelStatus() {
    renderOfficerStatus();
    renderOfficerDetails();
}

function renderOfficerStatus() {
    const tbody = document.getElementById('officerStatusBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    globalMembers.forEach(m => {
        const liveData = findMemberLiveStatus(m);
        const tr = document.createElement('tr');

        let statusLabel = '<span class="status-badge inactive">OFF DUTY</span>';
        let latestText = "---";

        if (liveData) {
            latestText = liveData.timestamp;
            const lastSeen = new Date(liveData.timestamp.replace(' ', 'T') + 'Z');
            const diffMins = (Date.now() - lastSeen.getTime()) / 60000;
            if (diffMins <= 4) statusLabel = '<span class="status-badge active pulse">ON DUTY</span>';
            else if (diffMins <= 20) statusLabel = '<span class="status-badge yellow">IDLE</span>';
            else statusLabel = '<span class="status-badge inactive">DISCONNECTED</span>';
        }

        tr.innerHTML = `
            <td><strong>#${m.special_no}</strong></td>
            <td>${m.name}</td>
            <td><span class="dept-tag">${m.dept_id}</span></td>
            <td><small>${latestText}</small></td>
            <td>${statusLabel}</td>
            <td>
                <button class="btn-sm" onclick="showOfficerProfile('${m.id}')">
                    <i class="fas fa-eye"></i> View
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function renderOfficerDetails() {
    const tbody = document.getElementById('officerDetailsBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    globalMembers.forEach(m => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><strong>#${m.special_no}</strong></td>
            <td>${m.name}</td>
            <td>${m.mobile || '-'}</td>
            <td><small>${m.email || '-'}</small></td>
            <td><span class="dept-tag">${m.dept_id}</span></td>
            <td>${m.address || '-'}</td>
            <td style="text-align: right;">
                <button class="btn-sm edit" onclick="window.openEditModal('${m.special_no}')" title="Edit Profile">
                    <i class="fas fa-edit"></i>
                </button>
                <button class="btn-sm delete" onclick="window.deleteMember('${m.special_no}')" title="Delete" style="background: rgba(239, 68, 68, 0.1); color: #ef4444; border: 1px solid #ef4444; margin-left: 5px;">
                    <i class="fas fa-trash"></i>
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function findMemberLiveStatus(m) {
    const key = Object.keys(latestLiveStatusMap).find(k => {
        const l = latestLiveStatusMap[k];
        return l.verified_login_id === m.special_no || l.member_id == m.id;
    });
    return key ? latestLiveStatusMap[key] : null;
}

function filterSectionTable(inputId, bodyId) {
    const q = document.getElementById(inputId).value.toLowerCase();
    const rows = document.querySelectorAll(`#${bodyId} tr`);
    rows.forEach(r => {
        const text = r.innerText.toLowerCase();
        r.style.display = text.includes(q) ? '' : 'none';
    });
}

function filterPersonnel() {
    const query = document.getElementById('personnelSearch').value.toLowerCase();
    const rows = document.querySelectorAll('.personnel-row');

    rows.forEach(row => {
        const name = row.getAttribute('data-name');
        const no = row.getAttribute('data-no');
        if (name.includes(query) || no.includes(query)) {
            row.style.display = '';
        } else {
            row.style.display = 'none';
        }
    });
}

function openOfficerDetail(special_no) {
    const m = globalMembers.find(member => member.special_no === special_no);
    if (!m) return;

    // Check for live session
    const liveSessionKey = Object.keys(latestLiveStatusMap).find(key =>
        latestLiveStatusMap[key].verified_login_id === m.special_no ||
        latestLiveStatusMap[key].officer_name === m.name
    );
    const liveData = liveSessionKey ? latestLiveStatusMap[liveSessionKey] : null;

    // Populate Modal
    document.getElementById('det_name').innerText = m.name;
    document.getElementById('det_avatar_text').innerText = m.name.split(' ').map(n => n[0]).join('').toUpperCase();
    document.getElementById('det_rank').innerText = m.position_title || 'N/A';
    document.getElementById('det_special_no').innerText = m.special_no;
    document.getElementById('det_mobile').innerText = m.mobile;
    document.getElementById('det_email').innerText = m.email;
    document.getElementById('det_dept').innerText = m.dept_id;
    document.getElementById('det_address').innerText = m.address || 'N/A';

    const dutyBox = document.getElementById('det_duty_status');
    const vitalsBox = document.getElementById('det_vitals_box');

    if (liveData) {
        dutyBox.innerText = "ON DUTY (STREAMING)";
        dutyBox.className = "duty-banner online";
        vitalsBox.style.display = 'block';

        const s = decryptSample(liveData.latest_sample || "");
        const v = parseVitals(s);

        document.getElementById('det_hr').innerText = v.hr + " bpm";
        document.getElementById('det_spo2').innerText = v.spo2 + " %";
        const t = formatTempDisplay(v.temp);
        document.getElementById('det_temp').innerText = t.val + " " + t.unit;
        document.getElementById('det_last_seen').innerText = "Last updated at: " + (liveData.timestamp || "Unknown");
    } else {
        dutyBox.innerText = "OFF DUTY (OFFLINE)";
        dutyBox.className = "duty-banner offline";
        vitalsBox.style.display = 'none';
    }

    showModal('officerDetailModal');
}

function renderTable(members) {
    const tbody = document.getElementById('memberTableBody');
    tbody.innerHTML = '';

    if (members.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7">No officers found.</td></tr>';
        return;
    }

    members.forEach(m => {
        // Calculate status same as Personnel section
        const liveSessionKey = Object.keys(latestLiveStatusMap).find(key => {
            const l = latestLiveStatusMap[key];
            return l.verified_login_id === m.special_no || l.member_id == m.id;
        });
        const liveData = liveSessionKey ? latestLiveStatusMap[liveSessionKey] : null;

        let statusLabel = '<span class="status-badge inactive">OFF DUTY</span>';
        if (liveData) {
            const lastSeen = new Date(liveData.timestamp.replace(' ', 'T') + 'Z');
            const diffMins = (Date.now() - lastSeen.getTime()) / 60000;
            if (diffMins <= 4) {
                statusLabel = '<span class="status-badge active pulse">ON DUTY</span>';
            } else if (diffMins <= 20) {
                statusLabel = '<span class="status-badge inactive">INACTIVE</span>';
            }
        }

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>#${m.special_no}</td>
            <td><strong>${m.name}</strong></td>
            <td><span class="badge-tag purple">${m.position_title || 'N/A'}</span></td>
            <td><span class="dept-tag">${m.dept_id}</span></td>
            <td>${m.mobile}</td>
            <td>${m.address || 'N/A'}</td>
            <td>${statusLabel}</td>
            <td>
                <button class="btn-icon" title="View Profile" onclick="openOfficerDetail('${m.special_no}')"><i class="fas fa-eye"></i></button>
                <button class="btn-icon" title="Edit" onclick="openEditModal('${m.special_no}')"><i class="fas fa-edit"></i></button>
                <button class="btn-icon delete" title="Remove" onclick="deleteMember('${m.special_no}')"><i class="fas fa-trash"></i></button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

async function fetchPositions() {
    try {
        const res = await authedFetch(`${SERVER_URL}/api/positions`);
        const positions = await res.json();

        const mSelect = document.getElementById('m_position');
        const eSelect = document.getElementById('e_position');

        [mSelect, eSelect].forEach(select => {
            if (!select) return;
            select.innerHTML = '<option value="">Select Rank...</option>';
            positions.forEach(p => {
                const opt = document.createElement('option');
                opt.value = p.pos_id;
                opt.textContent = p.title;
                select.appendChild(opt);
            });
        });
    } catch (e) { console.error("Failed to load positions"); }
}


function updateStats(members) {
    document.getElementById('totalOfficers').innerText = members.length;
    // Active Officers is updated by fetchLiveStatus
}

// Add Member Logic
document.getElementById('addMemberForm').addEventListener('submit', async (e) => {
    e.preventDefault();

    const data = {
        name: document.getElementById('m_name').value,
        special_no: document.getElementById('m_special').value,
        mobile: document.getElementById('m_mobile').value,
        email: document.getElementById('m_email').value,
        dept_id: document.getElementById('m_dept').value,
        position_id: document.getElementById('m_position').value,
        address: document.getElementById('m_address').value
    };

    try {
        const res = await authedFetch(`${SERVER_URL}/api/add-member`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        if (res.ok) {
            closeModal('addOfficerModal');
            fetchMembers(); // Refresh grid
            alert("Officer Added Successfully");
            e.target.reset();
        } else {
            const err = await res.json();
            alert("Error: " + err.error);
        }
    } catch (e) {
        alert("Connection Error");
    }
});

// Edit Member Logic
document.getElementById('editMemberForm').addEventListener('submit', async (e) => {
    e.preventDefault();

    const data = {
        original_special_no: document.getElementById('e_original_special').value,
        name: document.getElementById('e_name').value,
        special_no: document.getElementById('e_special').value,
        mobile: document.getElementById('e_mobile').value,
        email: document.getElementById('e_email').value,
        dept_id: document.getElementById('e_dept').value,
        position_id: document.getElementById('e_position').value,
        address: document.getElementById('e_address').value
    };

    try {
        const res = await authedFetch(`${SERVER_URL}/api/update-member`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        if (res.ok) {
            closeModal('editOfficerModal');
            fetchMembers();
            alert("Officer Updated Successfully");
        } else {
            const err = await res.json();
            alert("Error: " + err.error);
        }
    } catch (e) {
        alert("Connection Error");
    }
});

// Helper Functions
window.openEditFromProfile = () => {
    const specialNo = document.getElementById('det_special_no').innerText;
    if (specialNo && specialNo !== "---") {
        closeModal('officerDetailModal');
        window.openEditModal(specialNo);
    }
};

window.openEditModal = (specialNo) => {
    const member = globalMembers.find(m => m.special_no === specialNo);
    if (!member) return;

    document.getElementById('e_original_special').value = member.special_no;
    document.getElementById('e_name').value = member.name;
    document.getElementById('e_special').value = member.special_no;
    document.getElementById('e_mobile').value = member.mobile;
    document.getElementById('e_email').value = member.email;
    document.getElementById('e_dept').value = member.dept_id;
    document.getElementById('e_position').value = member.position_id || "";
    document.getElementById('e_address').value = member.address || "";

    showModal('editOfficerModal');
};

window.deleteMember = async (specialNo) => {
    if (!confirm("Are you sure you want to remove this officer? This cannot be undone.")) return;

    try {
        const res = await authedFetch(`${SERVER_URL}/api/delete-member`, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ special_no: specialNo })
        });

        if (res.ok) {
            fetchMembers();
        } else {
            alert("Failed to delete member");
        }
    } catch (e) {
        alert("Connection Error");
    }
};

// Modal Logic
window.showModal = (id) => document.getElementById(id).style.display = 'flex';
window.closeModal = (id) => document.getElementById(id).style.display = 'none';

window.logout = () => {
    localStorage.removeItem('admin_token');
    window.location.href = 'index.html';
};

window.resetConnection = () => {
    localStorage.removeItem('police_server_url');
    window.location.reload();
};

async function fetchRecentSql() {
    try {
        const res = await authedFetch(`${SERVER_URL}/api/sql-explorer?type=sessions`);
        if (!res.ok) return;
        const data = await res.json();
        renderRecentSql(data.slice(0, 5)); // Only show top 5
    } catch (e) {
        console.warn("SQL fetch failed");
    }
}

function renderRecentSql(sessions) {
    const tbody = document.getElementById('recentSqlBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (sessions.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6">No database records found.</td></tr>';
        return;
    }

    sessions.forEach(s => {
        const sid = s.session_id || 'Unknown';
        const mac = s.mac_address || 'N/A';
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td style="font-family:monospace; font-size:11px;">${sid.substring(0, 18)}...</td>
            <td>${s.officer_name || 'Unknown'}</td>
            <td><span class="badge-tag ${mac.includes('SIM') ? 'orange' : 'blue'}">${mac.includes('SIM') ? 'SIMULATOR' : mac}</span></td>
            <td><code>${s.auth_token || 'N/A'}</code></td>
            <td>${s.started_at || 'N/A'}</td>
            <td>
                <button class="btn-icon" title="View Route" onclick="openRouteMap('${sid}', '${s.officer_name || 'Unknown'}', '${s.started_at || 'N/A'}')">
                    <i class="fas fa-route"></i>
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

window.openRouteMap = async (sessionId, officerName, startTime, memberId = null) => {
    document.getElementById('routeTitle').innerText = `Tracking: ${officerName}`;
    document.getElementById('routeSubtitle').innerText = memberId && memberId !== 'undefined' ? `Full Day Path (${new Date().toLocaleDateString()})` : `Session ID: ${sessionId}`;
    showModal('routeMapModal');

    // Start polling for this session
    startRoutePolling(sessionId, memberId);

    // Initialize map if not already done
    setTimeout(() => {
        if (!routeMap) {
            routeMap = L.map('routeMap').setView([21.1702, 72.8311], 13);
            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                attribution: '&copy; OpenStreetMap'
            }).addTo(routeMap);
        } else {
            routeMap.invalidateSize();
            if (routePolyline) routeMap.removeLayer(routePolyline);
            routeMarkers.forEach(m => routeMap.removeLayer(m));
            routeMarkers = [];
        }
        fetchRouteData(sessionId, memberId);
    }, 300);
};

window.closeRouteModal = () => {
    closeModal('routeMapModal');
};

async function fetchRouteData(sessionId, memberId = null) {
    try {
        let url = `${SERVER_URL}/api/route-history?session_id=${encodeURIComponent(sessionId)}`;
        if (memberId && memberId !== 'undefined' && memberId !== 'null') {
            // For live tracking, fetch the WHOLE DAY for this member
            const today = new Date().toISOString().split('T')[0];
            url = `${SERVER_URL}/api/route-history?member_id=${memberId}&date=${today}`;
        }

        const res = await authedFetch(url);
        if (!res.ok) throw new Error("Failed to fetch route");
        const data = await res.json();
        renderRouteOnMap(data);
    } catch (e) {
        console.error(e);
        document.getElementById('routeStats').innerText = "Error loading route data.";
    }
}

function renderRouteOnMap(points) {
    if (!points || points.length === 0) {
        document.getElementById('routeStats').innerText = "No movement data found for this session.";
        return;
    }

    const latlngs = points.map(p => [p.lat, p.lng]).filter(p => p[0] !== 0 && p[1] !== 0);

    if (latlngs.length === 0) {
        document.getElementById('routeStats').innerText = "Session exists, but no valid GPS coordinates recorded.";
        return;
    }

    // Draw solid line for "Whole Path"
    routePolyline = L.polyline(latlngs, {
        color: '#6f42c1',
        weight: 5,
        opacity: 0.9,
        lineJoin: 'round'
    }).addTo(routeMap);

    // Add Start marker
    const startMarker = L.marker(latlngs[0], {
        icon: L.divIcon({
            className: 'map-marker start',
            html: '<div style="background:#28a745; width:12px; height:12px; border-radius:50%; border:2px solid white; box-shadow:0 0 5px rgba(0,0,0,0.3);"></div>'
        })
    }).addTo(routeMap).bindPopup("<b>Start Point</b><br>" + points[0].recorded_at);

    // Add direction arrows every few points if path is long
    if (latlngs.length > 5) {
        for (let i = 5; i < latlngs.length; i += 10) {
            const m = L.marker(latlngs[i], {
                icon: L.divIcon({
                    className: 'map-arrow',
                    html: `<i class="fas fa-chevron-right" style="color:#6f42c1; font-size:10px; transform: rotate(${getAngle(latlngs[i - 1], latlngs[i])}deg);"></i>`,
                    iconSize: [10, 10]
                })
            }).addTo(routeMap);
            routeMarkers.push(m);
        }
    }

    // Add Current/End marker
    const endMarker = L.marker(latlngs[latlngs.length - 1], {
        icon: L.divIcon({
            className: 'map-marker end',
            html: '<i class="fas fa-person-walking" style="color:#dc3545; font-size:24px; text-shadow: 0 0 3px white;"></i>'
        })
    }).addTo(routeMap).bindPopup("<b>Current Location</b><br>" + points[points.length - 1].recorded_at);

    routeMarkers.push(startMarker, endMarker);

    // Zoom to fit
    routeMap.fitBounds(routePolyline.getBounds(), { padding: [50, 50] });

    document.getElementById('routeStats').innerHTML = `
        <span class="badge blue">Total Points: ${points.length}</span>
        <span class="badge green">Last Update: ${points[points.length - 1].recorded_at}</span>
    `;
}

// Helper to calculate angle for rotation
function getAngle(p1, p2) {
    if (!p1 || !p2) return 0;
    const dy = p2[0] - p1[0];
    const dx = p2[1] - p1[1];
    let theta = Math.atan2(dy, dx);
    theta *= 180 / Math.PI;
    return theta;
}

// Live refresh for route map if open
let routeRefreshInterval = null;
function startRoutePolling(sid, memberId) {
    stopRoutePolling();
    routeRefreshInterval = setInterval(() => {
        if (document.getElementById('routeMapModal').style.display === 'flex') {
            fetchRouteData(sid, memberId);
        } else {
            stopRoutePolling();
        }
    }, 5000);
}

function stopRoutePolling() {
    if (routeRefreshInterval) clearInterval(routeRefreshInterval);
}

// --- LIVE PROFILE GRAPH & MONITORING LOGIC ---

window.openLiveProfile = (sessionId) => {
    showSection('liveProfileSection');
    const selector = document.getElementById('liveProfileSelector');
    if (selector) {
        selector.value = sessionId;
        selectLiveProfile(sessionId);
    }
};

function updateLiveSelector() {
    const selector = document.getElementById('liveProfileSelector');
    if (!selector) return;

    const currentSelection = selector.value;

    // Clear and add default
    selector.innerHTML = '<option value="">Select Officer to Monitor...</option>';

    // Sort all registered members by name
    const sortedMembers = [...globalMembers].sort((a, b) => a.name.localeCompare(b.name));

    sortedMembers.forEach(m => {
        const liveData = findMemberLiveStatus(m);
        const opt = document.createElement('option');

        if (liveData) {
            // Online: Use session_id
            opt.value = liveData.session_id;
            opt.textContent = `🟢 ${m.name} (${m.dept_id}) - ONLINE`;
            opt.className = "opt-online";
        } else {
            // Offline: Use member_id with prefix
            opt.value = `mid:${m.id}`;
            opt.textContent = `⚪ ${m.name} (${m.dept_id}) - OFFLINE`;
            opt.className = "opt-offline";
        }
        selector.appendChild(opt);
    });

    // Restore selection if possible
    selector.value = currentSelection;
}

// Rename state variable for clarity
let selectedLiveSessionId = null;

function selectLiveProfile(id) {
    if (!id) {
        stopLivePolling();
        document.getElementById('liveProfileContent').style.display = 'none';
        document.getElementById('lp_no_selection').style.display = 'block';
        return;
    }

    selectedLiveSessionId = id;
    document.getElementById('liveProfileContent').style.display = 'block';
    document.getElementById('lp_no_selection').style.display = 'none';

    initLiveChart();
    startLivePolling(id);
}
function initLiveChart() {
    const ctx = document.getElementById('liveProfileChart').getContext('2d');
    if (liveChart) liveChart.destroy();

    const verticalLinePlugin = {
        id: 'verticalLineOnHover',
        afterDraw: chart => {
            if (chart.tooltip?._active && chart.tooltip._active.length) {
                const bgCtx = chart.ctx;
                const activePoint = chart.tooltip._active[0];
                const x = activePoint.element.x;
                const topY = chart.chartArea.top;
                const bottomY = chart.chartArea.bottom;

                bgCtx.save();
                bgCtx.beginPath();
                bgCtx.moveTo(x, topY);
                bgCtx.lineTo(x, bottomY);
                bgCtx.lineWidth = 1;
                bgCtx.strokeStyle = '#64748b';
                bgCtx.setLineDash([5, 5]);
                bgCtx.stroke();
                bgCtx.restore();
            }
        }
    };

    liveChart = new Chart(ctx, {
        plugins: [verticalLinePlugin],
        type: 'line',
        data: {
            labels: [],
            datasets: [
                {
                    label: 'Heart Rate (BPM)',
                    data: [],
                    borderColor: '#ef4444',
                    backgroundColor: 'rgba(239, 68, 68, 0.1)',
                    borderWidth: 2,
                    pointRadius: 0,
                    pointHitRadius: 10,
                    pointBackgroundColor: '#ef4444',
                    fill: false,
                    tension: 0.6,
                    spanGaps: true,
                    yAxisID: 'y'
                },
                {
                    label: 'SpO2 (%)',
                    data: [],
                    borderColor: '#3b82f6',
                    backgroundColor: 'rgba(59, 130, 246, 0.1)',
                    borderWidth: 2,
                    pointRadius: 0,
                    pointHitRadius: 10,
                    pointBackgroundColor: '#3b82f6',
                    fill: false,
                    tension: 0.6,
                    spanGaps: true,
                    yAxisID: 'y1'
                },
                {
                    label: `Temperature (°${currentGraphTempUnit})`,
                    data: [],
                    borderColor: '#8e24aa',
                    backgroundColor: 'rgba(142, 36, 170, 0.1)',
                    borderWidth: 2,
                    pointRadius: 0,
                    pointHitRadius: 10,
                    pointBackgroundColor: '#8e24aa',
                    fill: false,
                    tension: 0.6,
                    spanGaps: true,
                    yAxisID: 'y2'
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                x: {
                    grid: { display: false },
                    ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 10 }
                },
                y: {
                    type: 'linear',
                    display: true,
                    position: 'left',
                    min: 0,
                    max: 150,
                    title: { display: true, text: 'Heart Rate' }
                },
                y1: {
                    type: 'linear',
                    display: true,
                    position: 'right',
                    min: 80,
                    max: 100,
                    grid: { drawOnChartArea: false },
                    title: { display: true, text: 'Oxygen %' }
                },
                y2: {
                    type: 'linear',
                    display: true,
                    position: 'right',
                    min: currentGraphTempUnit === 'C' ? 25 : 80,
                    max: currentGraphTempUnit === 'C' ? 45 : 110,
                    grid: { drawOnChartArea: false },
                    title: { display: true, text: 'Temperature' }
                }
            },
            plugins: {
                decimation: {
                    enabled: true,
                    algorithm: 'min-max',
                },
                legend: { position: 'top', align: 'end' },
                tooltip: {
                    mode: 'index',
                    intersect: false,
                    backgroundColor: 'rgba(255, 255, 255, 0.95)',
                    titleColor: '#334155',
                    bodyColor: '#334155',
                    borderColor: '#e2e8f0',
                    borderWidth: 1,
                    padding: 12,
                    bodySpacing: 8,
                    usePointStyle: true
                }
            },
            interaction: {
                mode: 'index',
                intersect: false
            },
            hover: {
                mode: 'index',
                intersect: false
            },
            animations: {
                y: { duration: 0 }
            }
        }
    });
}

function startLivePolling(id) {
    stopLivePolling();
    // Immediate fetch
    updateLiveProfileData(id);
    // Poll every 5 seconds
    livePollInterval = setInterval(() => updateLiveProfileData(id), 5000);
}

function stopLivePolling() {
    if (livePollInterval) clearInterval(livePollInterval);
    selectedLiveSessionId = null;
}

async function updateLiveProfileData(id, forceRefresh = false) {
    try {
        const timeRangeSelect = document.getElementById('graphTimeRange');
        const datePicker = document.getElementById('graphDatePicker');
        let selectedHours = timeRangeSelect ? timeRangeSelect.value : 8;
        let selectedDate = datePicker ? datePicker.value : "";

        let url = `${SERVER_URL}/api/vitals-history?hours=${selectedHours}`;

        if (id && id.startsWith('mid:')) {
            const mid = id.split(':')[1];
            url = `${SERVER_URL}/api/vitals-history?member_id=${mid}`;
            if (selectedDate) url += `&date=${selectedDate}`;
            else url += `&hours=0`;
        } else {
            url += `&session_id=${encodeURIComponent(id)}`;
            if (selectedDate) {
                // Determine member_id to support cross-session date fetch
                const session = latestLiveStatusMap[id];
                if (session && session.member_id) {
                    url = `${SERVER_URL}/api/vitals-history?member_id=${session.member_id}&date=${selectedDate}`;
                } else {
                    url += `&date=${selectedDate}`;
                }
            }
        }

        const res = await authedFetch(url);
        if (!res.ok) return;
        const data = await res.json();

        if (data.length > 0) {
            // Decrypt all samples in history
            const decryptedHistory = data.map(r => {
                const s = decryptSample(r.raw_blob || `${r.esp_timestamp},${r.heart_rate},${r.spo2},0,0,0,0,0,0,${r.temp_c}`);
                const v = parseVitals(s);
                return {
                    heart_rate: parseFloat(v.hr) || 0,
                    spo2: parseFloat(v.spo2) || 0,
                    temp_c: v.temp,
                    recorded_at: r.recorded_at
                };
            });

            const latest = decryptedHistory[decryptedHistory.length - 1];
            document.getElementById('lp_hr').innerHTML = `${latest.heart_rate} <span style="font-size:12px; color: var(--text-light); font-weight: 400;">bpm</span>`;
            document.getElementById('lp_spo2').innerHTML = `${latest.spo2} <span style="font-size:12px; color: var(--text-light); font-weight: 400;">%</span>`;

            // USE GRAPH UNIT FOR TEXT BOX TO AVOID CONFUSION
            const t = formatTemp(latest.temp_c, currentGraphTempUnit);
            const unitSymbol = currentGraphTempUnit === 'F' ? '°F' : '°C';
            document.getElementById('lp_temp').innerHTML = `${t.toFixed(1)} <span style="font-size:12px; color: var(--text-light); font-weight: 400;">${unitSymbol}</span>`;
            document.getElementById('lp_timestamp').innerText = `Last updated: ${latest.recorded_at}`;

            if (liveChart) {
                // Determine max points based on the time window selected to remove visual noise
                let maxPoints = 1500; // Limit visible points
                let chartHistory = decryptedHistory;

                if (decryptedHistory.length > maxPoints) {
                    const step = Math.ceil(decryptedHistory.length / maxPoints);
                    // Downsample array to reduce noise and spike fluctuation
                    chartHistory = decryptedHistory.filter((_, index) => index % step === 0);
                    // Ensure the absolute latest reading is always included
                    if (chartHistory[chartHistory.length - 1] !== latest) {
                        chartHistory.push(latest);
                    }
                }

                liveChart.data.labels = chartHistory.map(r => {
                    if (!r.recorded_at) return '--:--:--';
                    const dt = r.recorded_at.split(' ');
                    return dt[1] || r.recorded_at;
                });

                // Use the smoothed downsampled array
                liveChart.data.datasets[0].data = chartHistory.map(r => r.heart_rate);
                liveChart.data.datasets[1].data = chartHistory.map(r => r.spo2);
                liveChart.data.datasets[2].data = chartHistory.map(r => parseFloat(formatTemp(r.temp_c, currentGraphTempUnit)) || 0);

                liveChart.data.datasets[2].label = `Temperature (°${currentGraphTempUnit})`;

                // Ensure axes match current unit
                liveChart.options.scales.y2.min = currentGraphTempUnit === 'C' ? 25 : 80;
                liveChart.options.scales.y2.max = currentGraphTempUnit === 'C' ? 45 : 115;
                liveChart.options.scales.y2.title.text = `Temperature (°${currentGraphTempUnit})`;

                liveChart.update(); // Forced full update
            }
        } else {
            console.log(`No history data for session: ${sessionId}`);
        }
    } catch (e) {
        console.warn("Live Profile Polling Error", e);
    }
}

// --- AI LOG MANAGEMENT & SIMULATION (NEW FEATURES) ---

function clearAiLog() {
    if (!selectedAISessionId) return;
    aiBehaviorMemory.set(selectedAISessionId, []);
    const logEl = document.getElementById('aiBehaviorLog');
    if (logEl) logEl.innerHTML = '<div style="color: #64748b;">[AI-CORE] Log cleared. Waiting for pulse...</div>';
}

function exportAiLog() {
    if (!selectedAISessionId) { alert("Please select an officer."); return; }
    const history = aiBehaviorMemory.get(selectedAISessionId) || [];
    if (!history.length) { alert("Nothing to export."); return; }

    let text = `AI BEHAVIORAL REPORT - ${document.getElementById('aiActiveOfficerName').innerText}\n`;
    text += `Time: ${new Date().toLocaleString()}\n-----------------------------------\n\n`;
    history.forEach(h => text += `[${h.time}] State: ${h.state_label} | Cognitive: ${h.cognitive_label}\n`);

    const blob = new Blob([text], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `AI_Report_${new Date().toISOString().slice(0,10)}.txt`;
    a.click();
}

// STATE/COGNITIVE label helpers
const COGNITIVE_LABELS = ['Focused', 'Normal', 'Distracted'];
const STATE_LABELS = ['Stress', 'Physical Activity', 'Focus'];

const COGNITIVE_COLORS = { Focused: '#22c55e', Normal: '#eab308', Distracted: '#ef4444' };
const STATE_COLORS    = { 'Stress': '#f97316', 'Physical Activity': '#3b82f6', 'Focus': '#22c55e' };

// Timeline chart instance for AI Hub
let aiTimelineChart = null;

function initAITimelineChart() {
    const canvas = document.getElementById('aiBehaviorTimelineChart');
    if (!canvas) return;
    if (aiTimelineChart) { aiTimelineChart.destroy(); aiTimelineChart = null; }

    aiTimelineChart = new Chart(canvas, {
        type: 'line',
        data: {
            labels: [],
            datasets: [
                {
                    label: 'Cognitive Engagement (0=Focused,1=Normal,2=Distracted)',
                    data: [],
                    borderColor: '#ef4444',
                    backgroundColor: 'rgba(239,68,68,0.1)',
                    borderWidth: 2,
                    tension: 0.3,
                    fill: true,
                    yAxisID: 'yLeft'
                },
                {
                    label: 'Officer State (0=Stress,1=PhysActivity,2=Focus)',
                    data: [],
                    borderColor: '#8b5cf6',
                    backgroundColor: 'rgba(139,92,246,0.1)',
                    borderWidth: 2,
                    tension: 0.3,
                    fill: false,
                    yAxisID: 'yLeft'
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'top', labels: { font: { size: 11 } } },
                tooltip: {
                    callbacks: {
                        label: (ctx) => {
                            const val = ctx.raw;
                            if (ctx.datasetIndex === 0) return `Cognitive: ${COGNITIVE_LABELS[val] || val}`;
                            return `State: ${STATE_LABELS[val] || val}`;
                        }
                    }
                }
            },
            scales: {
                yLeft: {
                    min: -0.2, max: 2.2,
                    ticks: {
                        stepSize: 1,
                        callback: (v) => {
                            if (v === 0) return '0';
                            if (v === 1) return '1';
                            if (v === 2) return '2';
                            return '';
                        }
                    },
                    title: { display: true, text: 'Class Index' }
                },
                x: {
                    ticks: { maxTicksLimit: 10, maxRotation: 0, font: { size: 10 } }
                }
            }
        }
    });
}

// =====================================================
// MAIN ONNX PREDICTION FUNCTION
// Calls /api/onnx-predict and renders all AI Hub cards
// =====================================================
async function runOnnxPrediction() {
    const btn = document.getElementById('aiRunBtn');
    if (!selectedAISessionId) {
        alert('Please select an officer first.');
        return;
    }

    if (btn) { btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Running Models...'; btn.disabled = true; }

    try {
        let url = `${SERVER_URL}/api/onnx-predict`;
        if (selectedAISessionId.startsWith('mid:')) {
            url += `?member_id=${selectedAISessionId.split(':')[1]}`;
        } else {
            url += `?session_id=${encodeURIComponent(selectedAISessionId)}`;
        }

        const res = await authedFetch(url);
        if (!res.ok) {
            const err = await res.json();
            throw new Error(err.error || 'Prediction failed');
        }
        const data = await res.json();

        if (!data.success) throw new Error('Server returned failure');

        // ---- Update COGNITIVE ENGAGEMENT (Model 1) ----
        const cogSummary = data.summary.cognitive;
        const cogCounts = cogSummary.counts;
        const cogTotal = Math.max(1, cogCounts.Focused + cogCounts.Normal + cogCounts.Distracted);

        const focusedPct  = Math.round((cogCounts.Focused   / cogTotal) * 100);
        const normalPct   = Math.round((cogCounts.Normal    / cogTotal) * 100);
        const distractedPct = Math.round((cogCounts.Distracted / cogTotal) * 100);

        setElementText('cog_focused_pct',    `${focusedPct}%`);
        setElementText('cog_normal_pct',     `${normalPct}%`);
        setElementText('cog_distracted_pct', `${distractedPct}%`);
        setElementStyle('cog_focused_bar',    `width: ${focusedPct}%`);
        setElementStyle('cog_normal_bar',     `width: ${normalPct}%`);
        setElementStyle('cog_distracted_bar', `width: ${distractedPct}%`);

        const latestCog = data.latest.cognitive;
        setElementText('cog_latest_label',   latestCog?.cognitive_label || '—');
        setElementText('cog_dominant_label', cogSummary.dominant_label || '—');
        setElementText('cog_sample_count',   data.sample_count);

        // Badge color
        const cogBadge = document.getElementById('cognitiveStatusBadge');
        if (cogBadge) {
            const cl = latestCog?.cognitive_label || 'Normal';
            const colorMap = { Focused: { bg: '#dcfce7', fg: '#15803d' }, Normal: { bg: '#fef9c3', fg: '#a16207' }, Distracted: { bg: '#fee2e2', fg: '#b91c1c' } };
            const cm = colorMap[cl] || colorMap.Normal;
            cogBadge.textContent = cl;
            cogBadge.style.background = cm.bg; cogBadge.style.color = cm.fg;
        }

        // ---- Update OFFICER STATE (Model 2) ----
        const stateSummary = data.summary.state;
        const stateCounts = stateSummary.counts;
        const stateTotal = Math.max(1, stateCounts.Stress + stateCounts.Physical_Activity + stateCounts.Focus);

        const stressPct   = Math.round((stateCounts.Stress            / stateTotal) * 100);
        const activityPct = Math.round((stateCounts.Physical_Activity / stateTotal) * 100);
        const focusPct    = Math.round((stateCounts.Focus             / stateTotal) * 100);

        setElementText('state_stress_pct',    `${stressPct}%`);
        setElementText('state_activity_pct',  `${activityPct}%`);
        setElementText('state_focus_pct',     `${focusPct}%`);
        setElementStyle('state_stress_bar',   `width: ${stressPct}%`);
        setElementStyle('state_activity_bar', `width: ${activityPct}%`);
        setElementStyle('state_focus_bar',    `width: ${focusPct}%`);

        const latestState = data.latest.state;
        setElementText('state_latest_label',   latestState?.state_label || '—');
        setElementText('state_dominant_label', stateSummary.dominant_label || '—');

        const stateBadge = document.getElementById('stateStatusBadge');
        if (stateBadge) {
            const sl = latestState?.state_label || 'Unknown';
            const sm = { 'Stress': { bg: '#ffedd5', fg: '#c2410c' }, 'Physical Activity': { bg: '#dbeafe', fg: '#1d4ed8' }, 'Focus': { bg: '#dcfce7', fg: '#15803d' } };
            const sc = sm[sl] || { bg: '#e2e8f0', fg: '#475569' };
            stateBadge.textContent = sl;
            stateBadge.style.background = sc.bg; stateBadge.style.color = sc.fg;
        }

        // ---- Update AI Timeline Chart ----
        if (!aiTimelineChart) initAITimelineChart();
        if (aiTimelineChart && data.timeline && data.timeline.length > 0) {
            const labels = data.timeline.map(t => {
                const dt = (t.recorded_at || '').split(' ');
                return dt[1] ? dt[1].slice(0, 5) : (dt[0] || '');
            });
            const cogData = data.timeline.map(t => t.cognitive?.cognitive_class ?? 1);
            const stateData = data.timeline.map(t => t.state?.state_class ?? -1);

            aiTimelineChart.data.labels = labels;
            aiTimelineChart.data.datasets[0].data = cogData;
            aiTimelineChart.data.datasets[1].data = stateData.map(v => v < 0 ? null : v);
            aiTimelineChart.update();
        }

        // ---- Update Behavior Log ----
        const logEl = document.getElementById('aiBehaviorLog');
        if (logEl) {
            const time = new Date().toLocaleTimeString();
            const cogLbl = latestCog?.cognitive_label || '—';
            const stateLbl = latestState?.state_label || '—';
            const colorCog = COGNITIVE_COLORS[cogLbl] || '#6b7280';
            const colorState = STATE_COLORS[stateLbl] || '#6b7280';

            const line = document.createElement('div');
            line.style.cssText = 'border-left: 3px solid ' + colorCog + '; padding-left: 8px; margin-bottom: 4px;';
            line.innerHTML = `<span style="color:#64748b;">[${time}]</span> Cognitive: <b style="color:${colorCog}">${cogLbl}</b> | State: <b style="color:${colorState}">${stateLbl}</b>`;
            logEl.insertBefore(line, logEl.firstChild);
        }

        // Store in memory
        if (!aiBehaviorMemory.has(selectedAISessionId)) aiBehaviorMemory.set(selectedAISessionId, []);
        const log = aiBehaviorMemory.get(selectedAISessionId);
        log.unshift({
            time: new Date().toLocaleTimeString(),
            cognitive_label: latestCog?.cognitive_label || 'Normal',
            state_label: latestState?.state_label || 'Unknown',
            // backward compat
            activity: latestState?.state_label || 'Unknown',
            distraction: latestCog?.cognitive_label || 'Normal'
        });
        if (log.length > 50) log.pop();

        // Update watchlist sidebar
        updateAIWatchlist({
            session_id: selectedAISessionId,
            officer_name: document.getElementById('aiActiveOfficerName')?.innerText || 'Unknown',
            dept_id: '—',
            ai: {
                activity: latestState?.state_label || 'Unknown',
                distraction: latestCog?.cognitive_label === 'Distracted' ? 'DISTRACTED!' : latestCog?.cognitive_label || 'Normal',
                distraction_raw: latestCog?.distraction_raw || 0,
                cognitive_label: latestCog?.cognitive_label || 'Normal',
                cognitive_class: latestCog?.cognitive_class ?? 1,
                state_label: latestState?.state_label || 'Unknown',
                state_class: latestState?.state_class ?? -1
            }
        });

        // Show "LLM ready" hint
        const hubCard = document.getElementById('aiHubInsightContent');
        if (hubCard && hubCard.textContent.includes('Select an officer')) {
            hubCard.innerHTML = `<span style="color:#3b82f6; font-style:normal;">Models ran on <strong>${data.sample_count}</strong> samples. Click <b>"Ask AI"</b> for LLM medical recommendation.</span>`;
        }

    } catch (err) {
        console.error('[ONNX] Prediction failed:', err);
        alert(`AI Prediction Failed: ${err.message}`);
    } finally {
        if (btn) { btn.innerHTML = '<i class="fas fa-brain"></i> Run AI Models'; btn.disabled = false; }
    }
}

// Utility helpers
function setElementText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
}
function setElementStyle(id, styleStr) {
    const el = document.getElementById(id);
    if (el) el.style.cssText = el.style.cssText + '; ' + styleStr;
}

// ----- Simulation using new 3-class labels -----
function runAiSimulation(stateLabel, distractionRaw, cognitiveLabel) {
    const sid = selectedAISessionId || (globalMembers.length ? `mid:${globalMembers[0].id}` : 'SIM_01');
    const name = selectedAISessionId ? (document.getElementById('aiActiveOfficerName')?.innerText || 'Simulated') :
        (globalMembers[0]?.name || 'Simulated Officer');

    const cogClass = cognitiveLabel === 'focused' ? 0 : cognitiveLabel === 'distracted' ? 2 : 1;
    const stateClass = stateLabel === 'high_stress' ? 0 : stateLabel === 'moderate_activity' ? 1 : 2;
    const stateHuman = ['Stress', 'Physical Activity', 'Focus'][stateClass] || 'Unknown';
    const cogHuman = COGNITIVE_LABELS[cogClass] || 'Normal';

    const packet = {
        session_id: sid,
        officer_name: name,
        dept_id: 'SIM-DEV',
        ai: {
            activity: stateHuman,
            state_label: stateHuman,
            state_class: stateClass,
            distraction: cogClass === 2 ? 'DISTRACTED!' : cogHuman,
            distraction_raw: distractionRaw,
            cognitive_label: cogHuman,
            cognitive_class: cogClass
        }
    };
    updateAIWatchlist(packet);
    if (document.getElementById('aiBehaviorHubSection').style.display === 'none') {
        showSection('aiBehaviorHubSection');
    }

    // Show in behavior log
    const logEl = document.getElementById('aiBehaviorLog');
    if (logEl) {
        const time = new Date().toLocaleTimeString();
        const line = document.createElement('div');
        line.style.cssText = `border-left: 3px solid ${COGNITIVE_COLORS[cogHuman] || '#6b7280'}; padding-left: 8px; margin-bottom: 4px;`;
        line.innerHTML = `<span style="color:#64748b;">[${time}] SIM</span> Cognitive: <b>${cogHuman}</b> | State: <b>${stateHuman}</b>`;
        logEl.insertBefore(line, logEl.firstChild);
    }
}

// LLM recommendation from AI Hub (uses /api/ai-insights)
async function refreshAIInsightsFromHub() {
    const btn = document.getElementById('aiGroqRefreshBtn');
    const container = document.getElementById('aiHubInsightContent');

    if (!selectedAISessionId) {
        alert('Please select an officer first.');
        return;
    }
    if (btn) { btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>'; btn.disabled = true; }
    if (container) container.innerHTML = '<span style="color:#64748b;">🔍 Consulting LLM...</span>';

    try {
        let url = `${SERVER_URL}/api/ai-insights`;
        if (selectedAISessionId.startsWith('mid:')) {
            url += `?member_id=${selectedAISessionId.split(':')[1]}`;
        } else {
            url += `?session_id=${encodeURIComponent(selectedAISessionId)}`;
        }
        const res = await authedFetch(url);
        if (!res.ok) throw new Error('AI Insights unavailable');
        const data = await res.json();
        if (data.error) throw new Error(data.error);

        let statusColor = '#10b981', statusIcon = 'fa-check-circle';
        if (data.status === 'warning') { statusColor = '#f59e0b'; statusIcon = 'fa-exclamation-triangle'; }
        else if (data.status === 'anomaly') { statusColor = '#ef4444'; statusIcon = 'fa-radiation'; }

        container.innerHTML = `
            <div style="display:flex; gap:10px; align-items:flex-start; padding:10px; background:rgba(59,130,246,0.07); border-radius:8px; border:1px solid rgba(59,130,246,0.2); margin-bottom:10px;">
                <i class="fas ${statusIcon}" style="color:${statusColor}; font-size:16px; margin-top:2px;"></i>
                <div>
                    <span style="font-size:10px; font-weight:800; text-transform:uppercase; letter-spacing:1px; color:${statusColor};">Status: ${data.status}</span>
                    <p style="margin:4px 0 0; font-size:13px; color:#1e293b; line-height:1.4;">${data.message}</p>
                </div>
            </div>
            <div style="font-size:12px; color:#475569; font-style:italic; background:#f8fafc; padding:10px; border-radius:6px; border:1px solid #e2e8f0;">
                💡 ${data.recommendation}
            </div>
        `;
    } catch (err) {
        if (container) container.innerHTML = `<span style="color:#ef4444;">Error: ${err.message}</span>`;
    } finally {
        if (btn) { btn.innerHTML = '<i class="fas fa-sync-alt"></i> Ask AI'; btn.disabled = false; }
    }
}

// Update the main refreshAIInsights for Live Profile section
async function refreshAIInsights() {
    const btn = document.getElementById('aiRefreshBtn');
    const container = document.getElementById('aiInsightContent');

    if (!selectedLiveSessionId) {
        alert("Please select an officer from the Live Profile dropdown first.");
        return;
    }

    if (btn) btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Analyzing...';
    if (container) {
        container.innerHTML = `
            <div style="padding: 20px; text-align: center; color: #64748b; font-size: 14px;">
                <i class="fas fa-circle-notch fa-spin" style="font-size: 24px; color: #3b82f6; margin-bottom: 15px; display: block;"></i>
                Synthesizing biometric streams via AI model...
            </div>
        `;
    }

    try {
        let url = `${SERVER_URL}/api/ai-insights`;
        if (selectedLiveSessionId.startsWith('mid:')) {
            url += `?member_id=${selectedLiveSessionId.split(':')[1]}`;
        } else {
            url += `?session_id=${encodeURIComponent(selectedLiveSessionId)}`;
        }

        const res = await fetch(url);
        if (!res.ok) throw new Error("AI analysis unavailable.");
        const data = await res.json();

        if (data.error) throw new Error(data.error);

        let statusColor = "#10b981";
        let statusBg = "rgba(16, 185, 129, 0.1)";
        let statusBorder = "rgba(16, 185, 129, 0.3)";
        let statusIcon = "fa-check-circle";

        if (data.status === 'warning') {
            statusColor = "#f59e0b";
            statusBg = "rgba(245, 158, 11, 0.1)";
            statusBorder = "rgba(245, 158, 11, 0.3)";
            statusIcon = "fa-exclamation-triangle";
        } else if (data.status === 'anomaly') {
            statusColor = "#ef4444";
            statusBg = "rgba(239, 68, 68, 0.1)";
            statusBorder = "rgba(239, 68, 68, 0.3)";
            statusIcon = "fa-radiation";
        }

        container.innerHTML = `
            <div style="padding: 12px 15px; border-radius: 8px; border: 1px solid ${statusBorder}; background: ${statusBg}; display: flex; align-items: flex-start; gap: 12px; transition: all 0.3s;">
                <i class="fas ${statusIcon}" style="color: ${statusColor}; font-size: 18px; margin-top: 3px;"></i>
                <div>
                    <span style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; color: ${statusColor};">Status: ${data.status}</span>
                    <p style="margin: 5px 0 0 0; font-size: 14px; font-weight: 500; color: #1e293b; line-height: 1.4;">${data.message}</p>
                </div>
            </div>
            <div style="margin-top: 10px;">
                <h4 style="font-size: 11px; font-weight: 800; color: #94a3b8; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 5px;">Protocol Recommendation</h4>
                <p style="font-size: 13px; color: #475569; font-style: italic; line-height: 1.5; background: #fff; padding: 12px; border-radius: 6px; border: 1px solid #e2e8f0;">"${data.recommendation}"</p>
            </div>
        `;
    } catch (err) {
        container.innerHTML = `
            <div style="padding: 15px; text-align: center; color: #ef4444; background: rgba(239, 68, 68, 0.1); border-radius: 8px; border: 1px dashed #ef4444;">
                <i class="fas fa-exclamation-circle" style="margin-bottom: 8px; font-size: 20px;"></i>
                <p style="font-size: 13px; font-weight: 500;">AI Engine Error: ${err.message}</p>
            </div>
        `;
    } finally {
        if (btn) btn.innerHTML = '<i class="fas fa-sync-alt"></i> Ask AI';
    }
}
// --- AI SURVEY & FEEDBACK LOGIC (Online Learning Support) ---

async function submitAiSurvey() {
    if (!selectedAISessionId) { alert("Please select an officer first."); return; }
    
    const fatigue = document.getElementById('survey_fatigue').value;
    const environment = document.getElementById('survey_environment').value;
    const notes = document.getElementById('survey_notes').value;

    const member_id = selectedAISessionId.startsWith('mid:') ? selectedAISessionId.split(':')[1] : 
                      (latestLiveStatusMap[selectedAISessionId]?.member_id);

    try {
        const res = await authedFetch(`${SERVER_URL}/api/ai-surveys`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                member_id: member_id,
                session_id: selectedAISessionId,
                survey_json: { fatigue, environment, notes, timestamp: new Date().toISOString() }
            })
        });
        if (res.ok) {
            alert("Survey integrated. Next AI analysis will include this context.");
            document.getElementById('survey_notes').value = "";
        }
    } catch (e) { console.error(e); }
}

function showFeedbackCorrection() {
    document.getElementById('feedbackCorrectionRow').style.display = 'flex';
}

async function submitAiFeedback(accuracy) {
    if (!selectedAISessionId) return;

    const predicted = document.getElementById('cognitiveStatusBadge')?.textContent || "Unknown";
    const actual = accuracy === 'Correct' ? predicted : document.getElementById('correct_class_select').value;

    try {
        const res = await authedFetch(`${SERVER_URL}/api/ai-feedback`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                session_id: selectedAISessionId,
                model_name: 'distraction_model',
                predicted_class: predicted,
                actual_class: actual
            })
        });
        if (res.ok) {
            const row = document.getElementById('feedbackCorrectionRow');
            if (row) row.style.display = 'none';
            alert(accuracy === 'Correct' ? "Model reinforced. Label confirmed." : "Correction logged. Model will prioritize this label in re-training.");
        }
    } catch (e) { console.error(e); }
}
