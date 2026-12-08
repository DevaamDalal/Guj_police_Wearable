# SNF Police Data Hub - API Endpoints Documentation

This document lists all the API endpoints called by the mobile application to the central server.

## 1. Authentication & Onboarding
These endpoints manage user access, registration, and security.

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/auth/login` | `POST` | Internal login using identifier (ID/Mobile/Email) and password. |
| `/api/send-otp` | `POST` | Requests an OTP for various authentication methods (Special No, Mobile, or Email). |
| `/api/verify-firebase-token` | `POST` | Verifies a Firebase SMS-based OTP token on the backend for secure login. |
| `/api/verify-reset-otp` | `POST` | Verifies an OTP specifically for the password reset flow. |
| `/api/reset-password` | `POST` | Resets the user's password after the OTP has been successfully verified. |
| `/api/add-member` | `POST` | Registers a new officer/member in the system. |
| `/api/positions` | `GET` | Fetches available job positions for the registration dropdown. |
| `/api/departments` | `GET` | Fetches available police departments/units for the registration dropdown. |

## 2. Health Data Sync & Monitoring
The core endpoints for real-time data transmission and historical recovery.

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/health/ingest` | `POST` | **Main Data Ingest**: Sends batches of sensor data (Heart Rate, SpO2, Temp, Location, etc.) to the server. |
| `/ws` | `WS` | **WebSocket**: Provides a persistent connection for real-time data streaming and receiving AI-driven condition updates. |
| `/api/recovery` | `POST` | Fetches historical reading data from the server's database to populate the app's graphs. |
| `/api/daily-summary` | `POST` | Sends a summary of the previous day's vital signs for long-term tracking and verification. |

## 3. Configuration & Settings
Used to sync health thresholds and system rules.

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/config` | `GET` | Fetches current health monitoring thresholds (e.g., critical HR levels) from the server. |
| `/api/config` | `POST` | Updates health monitoring thresholds on the server (used in Admin settings). |

## 4. Discovery & System Events
Maintenance endpoints for connectivity checks and status reporting.

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/` | `GET` | **Health Check**: Probe/Ping to check if the server is alive and accessible. |
| `/api` | `POST` | **Event Notification**: Reports specific app events, such as `SENSOR_DISCONNECTED`, to the server. |

---

## Technical Configuration
- **Base URL**: `https://preservation-magazine-carter-sprint.trycloudflare.com/api` (as defined in `AppConfig`)
- **Default Headers**:
    - `X-Security-Token`: `POLICE_SECRET_789`
    - `Content-Type`: `application/json`
    - `ngrok-skip-browser-warning`: `true`
    - `Bypass-Tunnel-Reminder`: `true`
- **Security**: Sensor data packets are secured via **JWT** tokens using the local `SURAT_POLICE_SECURE_TOKEN_2024_JWT` secret.
