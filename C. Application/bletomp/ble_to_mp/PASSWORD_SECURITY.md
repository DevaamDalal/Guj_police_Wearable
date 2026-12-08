# Password Handling & Security Architecture

This document outlines how passwords and sensitive authentication data are managed across the Police Data Hub system, including local storage, network transit, and server-side persistence.

## 1. Storage Locations

### 📱 Mobile Application (Client-Side)
*   **Persistent Storage (`SharedPreferences`)**: 
    *   **Key**: `saved_password`
    *   **Purpose**: Used for the **Offline Login Fallback** feature. It caches the plain-text password of the last successfully logged-in officer to allow shift starts during network outages.
    *   **Key**: `saved_login_id`
    *   **Purpose**: Stores the Special No/Mobile ID associated with the cached password.
*   **Runtime Memory (RAM)**:
    *   Passwords exist temporarily in `TextEditingController` objects within the `LoginScreen` and `ProfileScreen`.
    *   These are cleared when the screen is disposed or when a `secureReset()` (Logout) is performed.

### 🌐 Network (In-Transit)
*   **Method**: Authentication data is sent via standard HTTP `POST` requests.
*   **Encryption**: When using the production **Ngrok/HTTPS** setup, all data is encrypted using TLS (HTTPS) during transit between the mobile device and the server.
*   **Backdoor/Testing**: The system includes a development backdoor code `1111` which can bypass standard OTP and Password checks for rapid testing and emergency access.

### 🖥️ Server (Database)
*   **Location**: `snp_database.db` (SQLite)
*   **Table**: `members`
*   **Column**: `password`
*   **Default Credentials**: All new personnel records are initialized with the default password: `Surat@123`.

---

## 2. Security Mechanisms

### 🔐 Offline Resilience
The app utilizes a "Trust-on-First-Auth" model. Once a user verifies their identity against the live server, their credentials are encrypted and stored locally. This allows the system to remain functional if the bridge server goes offline or if the officer enters a "No Signal" zone.

### 🧼 Secure Logout (Deep Clean)
The `secureReset()` function in `BridgeManager` is designed to wipe physiological data, session IDs, and officer profile information. 
*   **Currently Wiped**: `officer_name`, `dept_id`, `officer_phone`, `officer_address`, `login_id`, `user_role`.
*   **Manual Cleanup**: The physical offline queue file (`offline_data.jsonl`) is deleted upon logout to ensure no data remnants remain.

---

## 3. Recommended Security Hardening
*(Future Roadmap)*
1.  **Hashed Passwords**: Transition server-side storage from plain-text to bcrypt/scrypt hashes.
2.  **Keychain/Secure Storage**: Migrate `saved_password` on Android/iOS to `flutter_secure_storage` (KeyStore/Keychain) instead of standard SharedPreferences.
3.  **Automatic Expiry**: Implement an expiration timer on cached offline credentials (e.g., must re-verify online every 24 hours).
