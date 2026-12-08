# Police Data Hub - Technology Stack Overview

This document provides a comprehensive technical breakdown of the systems powering the Police Personnel Health Monitoring System.

---

## 1. Core Architecture
The system follows a **Distributed Bridge Architecture** where mobile devices act as intelligent gateways between field hardware and the central command center.

### 📱 Mobile Application (The Edge Gateway)
- **Framework**: Flutter (Dart)
- **Bluetooth**: `flutter_blue_plus` (Low-latency BLE peripheral management)
- **State Management**: Singleton Pattern (`BridgeManager`) for persistent background connectivity.
- **Background Execution**: `flutter_background_service` with High-Priority Foreground Notifications.
- **Persistence**: 
    - `SharedPreferences` (Settings/Auth Caching)
    - `JSONL` (File-based offline data vault for zero-data-loss).
- **Security**: AES-256 GCM End-to-End Encryption (E2EE) using the `encrypt` package.
- **Location**: High-Precision GNSS (GPS/Altitude) tracking via `geolocator`.

### 🖥️ Backend Infrastructure (The Intelligence Hub)
- **Runtime**: Node.js (Version 18+)
- **Web Framework**: Express.js
- **Clustering**: Multi-core worker logic for linear horizontal scaling (handles 1100+ concurrent workers).
- **Database**: 
    - **SQLite**: Primary persistent storage for structured personnel data and historical sessions.
    - **Redis**: High-speed O(1) in-memory cache for real-time fleet status tracking.
- **File System**: Automated Daily CSV consolidation (one file per officer per day).
- **Process Management**: `PM2` for production-grade daemonizing and auto-start on boot.

### 📊 Command Center Dashboard (The Visualization layer)
- **Frontend**: Vanilla HTML5, CSS3, ES6+ JavaScript.
- **Mapping**: `Leaflet.js` for real-time fleet tracking and historical route path visualization.
- **Analytics**: `Chart.js` for triple-metric (HR, SpO2, Temp) 10-minute sliding window trend analysis.
- **Security**: Client-side AES decryption using `CryptoJS` (Data remains opaque to the server).

---

## 2. Communication & Protocols

| Channel | Protocol | Usage |
| :--- | :--- | :--- |
| **Hardware to App** | **BLE (Bluetooth 5.0)** | High-frequency vital signs telemetry. |
| **App to Server** | **HTTPS / JSON** | RESTful APIs for Auth, Handshakes, and Data Ingestion. |
| **Server Discovery**| **UDP (Port 8081)** | Automated local network probing ("Smart-Probe"). |
| **Remote Access** | **LocalTunnel / Ngrok** | Global secure cloud tunneling for field operations. |
| **Data Format** | **JSON / CSV** | Structured logging for both instant display and forensic review. |

---

## 3. Security & Resilience Protocols
- **E2EE**: Encrypt-at-source policy ensures physiological privacy.
- **OTP MFA**: 6-digit email/mobile verification for all identity changes.
- **Offline Fallback**: Automatic failover to local storage during network outages.
- **Recursive Handshake**: Infinite auto-reconnection logic for hardware persistence in high-interference environments.

