const { io } = require("socket.io-client");

/**
 * Police Data Hub - Unified WebSocket Client
 * Combines live vitals monitoring with interactive messaging.
 */

const SERVER_URL = "https://plumular-unwrathful-kristan.ngrok-free.dev";

console.log(`🚀 Initializing connection to ${SERVER_URL}...`);

// Configuration merged from both scripts
const socket = io(SERVER_URL, {
    transports: ["websocket"],
    reconnection: true,
    extraHeaders: {
        "ngrok-skip-browser-warning": "true" // Necessary for ngrok tunnels
    }
});

// --- Event Handlers ---

socket.on("connect", () => {
    console.log("\n==============================================");
    console.log("✅ PROTOCOL ESTABLISHED: LIVE DATA STREAM ACTIVE");
    console.log(`📡 Socket ID: ${socket.id}`);
    console.log("==============================================\n");

    // Integration from Script 2: Sending an initial handshake
    socket.emit("message", "Hello Server! Data Hub Client Connected.");
});

// Listening for live vitals (Script 1)
socket.on("live-vitals-update", (data) => {
    const time = new Date().toLocaleTimeString();
    process.stdout.write(`[${time}] OFFICER: ${data.officer_name.padEnd(15)} | DATA: ${data.latest_sample} `);

    if (data.ai) {
        process.stdout.write(`| AI: ${data.ai.state_label}\n`);
    } else {
        process.stdout.write(`\n`);
    }
});

// Listening for generic messages (Script 2)
socket.on("message", (data) => {
    console.log(`📩 Incoming Message: ${data}`);
});

// Technical status alerts
socket.on("sensor-status-event", (data) => {
    console.log(`\n⚠️  ALERT: ${data.officer_name} STATUS -> ${data.technical_status}\n`);
});

// Error handling (Consolidated)
socket.on("connect_error", (err) => {
    console.error(`❌ Connection Error: ${err.message}`);
});

socket.on("disconnect", (reason) => {
    console.log(`🔌 Connection lost (${reason}). Attempting to reconnect...`);
});

/*const { io } = require("socket.io-client");

/**
 * Police Data Hub - Direct WebSocket Integration Example
 * This script connects directly to the server to stream biometric data
 * without requiring the web dashboard.
 * 
 * To run:
 * 1. npm install socket.io-client
 * 2. node direct_socket_client.js
 

const SERVER_URL = "https://plumular-unwrathful-kristan.ngrok-free.dev";

console.log(`Connecting to ${SERVER_URL}...`);

const socket = io(SERVER_URL, {
    transports: ["websocket"],
    reconnection: true,
    extraHeaders: {
        "ngrok-skip-browser-warning": "true"
    }
});

socket.on("connect", () => {
    console.log("\n==============================================");
    console.log("🔗 PROTOCOL ESTABLISHED: LIVE DATA STREAM ACTIVE");
    console.log("==============================================\n");
});

socket.on("live-vitals-update", (data) => {
    const time = new Date().toLocaleTimeString();
    console.log(`[${time}] OFFICER: ${data.officer_name.padEnd(15)} | DEPT: ${data.dept_id.padEnd(10)} | DATA: ${data.latest_sample}`);
    
    // You can also access AI predictions here:
    if (data.ai) {
        console.log(`        └─ AI STATUS: ${data.ai.state_label} | COGNITIVE: ${data.ai.cognitive_label}`);
    }
});

socket.on("sensor-status-event", (data) => {
    console.log(`\n⚠️  ALERT: ${data.officer_name} TECHNICAL STATUS -> ${data.technical_status}\n`);
});

socket.on("connect_error", (err) => {
    console.error(`Connection Error: ${err.message}`);
});

socket.on("disconnect", () => {
    console.log("Connection lost. Retrying...");
});
*/