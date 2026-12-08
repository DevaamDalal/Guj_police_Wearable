# Police Hub: Professional API & WebSocket Documentation

This document provides the necessary technical details for integrating the Police Hub backend with third-party dashboards, mobile apps, or command center terminals.

---

## 🛰️ 1. Connection Base Details

| Access Type | URL | Port | Security Header |
| :--- | :--- | :--- | :--- |
| **Local Network** | `http://[SERVER_IP]:8080` | 8080 | `x-access-token: POLICE_SECRET_789` |
| **Global Access** | `https://nest-achieving-conferencing-yarn.trycloudflare.com` | 443 | `x-access-token: POLICE_SECRET_789` |
| **Ngrok Main**    | `https://shank-boxer-helmet.ngrok-free.dev` | 443 | `x-access-token: POLICE_SECRET_789` |
| **Ngrok Failover**| `https://tautly-unsavable-shaunna.ngrok-free.dev` | 443 | `x-access-token: POLICE_SECRET_789` |

---

## 📡 2. REST API - Version 1 (New)

The V1 API provides high-performance, direct JSON access to officer data.

### **A. Live Fleet Snapshot (Recommended)**
Get a simplified array of all active officers and their latest telemetry.
- **Endpoint:** `GET /api/v1/live-fleet`
- **Security:** `x-access-token` required
- **Response Format:**
```json
[
  {
    "officer_name": "Devam",
    "officer_id": "HRPN-101",
    "vitals": { "hr": 72.5, "spo2": 98, "temp": 36.4, "ir": 119884, "red": 106813 },
    "imu": { "accX": -0.55, "gyroY": 15.05, "magZ": 0.0 },
    "battery": { "pct": 100, "volts": 4.41 },
    "location": { "lat": 21.18, "lng": 72.8 },
    "age_secs": 8,
    "last_updated": "2026-03-28 12:45:00"
  }
]
```

### **B. System Heartbeat (Watchdog)**
Verify the end-to-end tunnel health. Returns 200 OK if online.
- **Endpoint:** `GET /api/health/check` (or `GET /`)
- **Response:** `{ "status": "Online", "worker": 1234, "time": "2026-03-28 13:55:22" }`

---

## ⚡ 3. Real-Time WebSockets (Socket.io)
The server uses **Socket.io** with a **Redis Adapter** for instant, low-latency broadcasting across all active sessions.

### **Events to Subscribe To:**

#### `live-vitals-update`
Fired every time a 15-axis reading is received from an officer's hardware.
- **Raw Sensor Protocol (CSV):** `IR=...,Red=...,HR=...,SpO2=...,Temp=...,BatPct=...,BatADC=...,BatV=...,accX=...,accY=...,accZ=...,gyroX=...,gyroY=...,gyroZ=...,magX=...,magY=...,magZ=...`
- **Payload Example:**
```json
{
  "officer_name": "Devam",
  "dept_id": "DEPT-EC",
  "session_id": "2026-03-28 10-00-15",
  "location": { "lat": 21.18, "lng": 72.8, "alt": 5.0 },
  "latest_sample": "IR:119884,Red:106813,HR:17.5,Sp02:90,Temp:35.2,BatV:4.41",
  "technical_status": "STREAMING",
  "timestamp": "2026-03-28 13:50:22"
}
```

#### `sensor-status-event`
Fires for critical infrastructure changes (Disconnections, Low Battery, etc.).
- **Payload Example:**
```json
{
  "officer_name": "Devam",
  "technical_status": "SENSOR_LOST",
  "timestamp": "2026-03-17 10:20:00"
}
```

---

## 🌐 3. REST API Endpoints (JSON)

### **A. Live Fleet Snapshot**
Get the current state of all online officers.
- **Endpoint:** `GET /api/public/live-data`
- **Access:** Public

### **B. Historical Health Trends**
Fetch data points for plotting graphs.
- **Endpoint:** `GET /api/vitals-history?member_id=[ID]&hours=[N]&minutes=[M]&date=[YYYY-MM-DD]`
- **Parameters:** 
    - `member_id`: Numeric ID of officer.
    - `hours`: `1`, `4`, `8`, `24`, or `0` for the latest session.
    - `minutes`: Explicit window in minutes (e.g. `10`, `30`). Overrides `hours` if provided.
    - `date`: Explicit date in `YYYY-MM-DD` format (e.g. `2026-03-18`). Overrides time-based filters.
- **Example Usage (requested by app):**
    - **10 Min:** `/api/vitals-history?member_id=12&minutes=10`
    - **Historical Date:** `/api/vitals-history?member_id=12&date=2026-03-17`
    - **1 Day (Rolling):** `/api/vitals-history?member_id=12&hours=24`
Get the master list of all registered personnel.
- **Endpoint:** `GET /api/members`
- **Access:** Admin Restricted (requires token)

---

## 💻 4. Integration Example (JavaScript)

```javascript
// 1. Initialize Connection
const socket = io("http://your-server-ip:8080", {
    transports: ["websocket"] // High performance mode
});

// 2. Listen for Live Data
socket.on("live-vitals-update", (data) => {
    console.log(`Live Update for ${data.officer_name}:`, data.latest_sample);
    // Update your custom dashboard UI here
});

// 3. Handle System Alerts
socket.on("sensor-status-event", (event) => {
    if (event.technical_status === "SENSOR_LOST") {
        alert(`CRITICAL: Officer ${event.officer_name} link lost!`);
    }
});
```

---

## 🔍 5. Test Playground
A live demonstration of the WebSocket feed is available at:
`http://[SERVER_IP]:8080/dashboard/ws_demo.html`

*Note: This demo uses the exact same WebSocket events documented above.*
