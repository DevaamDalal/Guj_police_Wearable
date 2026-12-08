# Health Ingestion API Documentation

> **Migrating?** See [mobile-watch-linkage-migration.md](./mobile-watch-linkage-migration.md)
> for the watch/session changes introduced by migration `0007_link_health_data_to_watch`
> and what the app needs to do about them.

## Overview
The Health Ingest API is the primary endpoint for the mobile application to send real-time health data, location, and device status to the Guardian Health backend. The server processes this data, updates the officer's live status, stores historical logs, and triggers critical health alerts if necessary.

---

## Endpoint Details

- **URL:** `POST /api/health/ingest`
- **Content-Type:** `application/json`
- **Authentication:** Token is passed inside the payload (`auth_token`), not in the headers.

---

## Request Payload

The backend is highly flexible and will attempt to extract vitals from the root of the JSON packet, or by parsing the `ble_samples` array. 

### Core Schema

```json
{
  "user_id": 75,
  "auth_token": "eyJhbGciOiJIUz...", 
  "timestamp": "2026-07-05T09:00:00.000Z",
  "session_id": "sess_AABBCCDDEE56_75_20260705090000000",

  "mac_address": "AA:BB:CC:DD:EE:56",
  "device_name": "SVNIT_CRL_01",
  
  "location": {
    "lat": 21.1702,
    "lng": 72.8311,
    "alt": 13.5
  },

  "pulse": 75,
  "spo2": 98,
  "temperature": 36.5,
  "battery": 85,
  "ir": 120000.0,
  "red": 105000.0,

  "ble_samples": [
    "{\"hr\": 75, \"spo2\": 98, \"ir\": 120000, \"red\": 105000}"
  ],

  "background_mode": true
}
```

### Field Definitions

| Field | Type | Required | Description |
|---|---|---|---|
| `user_id` | `integer`\|`string` | **Yes** | The officer's ID. Must be a positive integer (or parsable string). |
| `auth_token` | `string` | **Yes** | JWT token signed with the server secret. The `user_id` inside the token must match the payload's `user_id`. |
| `timestamp` | `string` | No | Time of reading. **Must carry a timezone** (`2026-07-05T09:00:00Z` or `...+05:30`) — an offset-less string is read in the *server's* zone, which is UTC in production. Defaults to server time if omitted. |
| `session_id` | `string` | No | One continuous wear session. Stored on every reading and used to split a shared watch's data per officer. Should be globally unique. |
| `mac_address` | `string` | No | The watch id (BLE MAC). Marks the device online, updates its battery, **registers the watch if unseen**, and assigns it to `user_id`. Omit it when no device is connected — do not send a placeholder. |
| `device_name` | `string` | No | Friendly watch label (e.g. `SVNIT_CRL_01`). Only overwrites the stored name when present and non-empty. |
| `location` | `object` | No | Object containing `lat`, `lng`, and `alt` (all floats). |
| `ir` / `red` | `float` | No | Raw PPG sensor values. Can be placed at the root level. |
| `pulse` / `hr` | `integer` | No | Heart rate value. (Backend checks `pulse`, `hr`, and `heart_rate`). |
| `spo2` / `spO2`| `integer` | No | Blood oxygen percentage. |
| `temperature` | `float` | No | Body temperature. (Backend checks `temperature` or `temp`). |
| `battery` | `integer` | No | Device battery percentage. |
| `stress` | `integer` | No | Calculated stress index (0-10). |
| `ble_samples` | `array` | No | Array of raw BLE strings or JSON objects. |

### How Vitals are Resolved
The backend uses a cascading fallback system to resolve vitals:
1. **Root Level (Highest Priority):** It checks if `pulse`, `spo2`, `ir`, `red`, etc., exist directly at the root of your JSON packet.
2. **BLE Samples (JSON):** If a vital is missing at the root, it loops through `ble_samples`. If a sample is a valid JSON string or object, it extracts the keys (e.g., `{"hr": 80, "ir": 120000}`).
3. **BLE Samples (Regex):** If a sample is plain text, it extracts using regex (e.g., `HR=80, IR=120000`).

*Best Practice:* Extract the vitals in the mobile app and send them directly at the root of the packet for the fastest and most reliable ingestion.

---

## Response Format

### Success (200 OK)
The backend responds with the exact resolved data that was broadcasted to the dashboard.

```json
{
  "ok": true,
  "user_id": 75,
  "device": {
    "device_id": 1,
    "serial_no": "AA:BB:CC:DD:EE:56",
    "name": "SVNIT_CRL_01"
  },
  "session_id": "sess_AABBCCDDEE56_75_20260705090000000",
  "timestamp": "2026-07-05T09:00:00.000Z",
  "vitals": {
    "pulse": 75,
    "spo2": 98,
    "temperature": 36.5,
    "battery": 85,
    "ir": 120000.0,
    "red": 105000.0
  },
  "location": {
    "lat": 21.1702,
    "lng": 72.8311,
    "alt": 13.5
  },
  "app_message": "ingested",
  "ai_state": ""
}
```

### Error (400 / 403 / 404 / 500)
```json
{
  "error": "user_id is required and must be a positive integer"
}
```
*Note: A 403 error means the `user_id` inside the `auth_token` JWT did not match the `user_id` in the payload.*

⚠️ The controller currently returns HTTP **500** for every ingest error, so clients must
branch on the `error` string rather than the status code when deciding whether to retry.

---

## Mobile Application Implementation (Dart / Flutter)

Below is the recommended Dart code to construct and transmit the health packet. It extracts the raw samples and guarantees the vitals (including `ir` and `red`) are placed at the root.

### 1. Packet Construction

```dart
import 'dart:convert';
import 'package:geolocator/geolocator.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:intl/intl.dart';
import 'package:dart_jsonwebtoken/dart_jsonwebtoken.dart';

Future<Map<String, dynamic>> buildIngestPacket(
    List<String> samples, String sid, Map? info, String? deviceId,
    String? deviceName) async {
  
  double lat = 0.0, lng = 0.0, alt = 0.0;
  try {
    Position? pos = await Geolocator.getCurrentPosition(
            desiredAccuracy: LocationAccuracy.high)
        .timeout(const Duration(seconds: 5),
            onTimeout: () => Geolocator.getLastKnownPosition().then((v) => v!));

    lat = pos.latitude;
    lng = pos.longitude;
    alt = 48.0 + pos.altitude; 
  } catch (e) {
    // Fallback to last known or 0.0
  }

  final prefs = await SharedPreferences.getInstance();
  final dynamic rawId = info?['user_id'] ?? prefs.getString('user_id');

  // Backend requires user_id to be a valid positive integer
  int userIdInt = (rawId == null || rawId.toString().contains("loggedInUser")) 
      ? 1 
      : (int.tryParse(rawId.toString()) ?? 1);

  // Sign JWT Token
  String authToken = "N/A";
  try {
    final jwt = JWT({
      'user_id': userIdInt,
      'iat': DateTime.now().millisecondsSinceEpoch ~/ 1000,
      'exp': DateTime.now().add(const Duration(hours: 24)).millisecondsSinceEpoch ~/ 1000,
      'issuer': 'SNP_POLICE_APP'
    });
    // Replace with your actual AppConfig.JWT_SECRET
    authToken = jwt.sign(SecretKey("POLICE_SECRET_789"));
  } catch (e) {
    authToken = "POLICE_SECRET_789"; 
  }

  // Parse the latest BLE sample for root-level vitals
  Map<String, dynamic> latestVitals = {};
  if (samples.isNotEmpty) {
    try {
      latestVitals = BridgeManager.unifiedParse(samples.last);
    } catch (e) {
      debugPrint("Sample parse error: $e");
    }
  }

  return {
    "session_id": sid,
    "user_id": userIdInt, // Send as integer
    "auth_token": authToken,
    "timestamp": DateTime.now().toUtc().toIso8601String(),
    // Omit mac_address entirely when no device is connected; a placeholder
    // string now registers a real (bogus) watch and reassigns it on every packet.
    if (deviceId != null && deviceId.isNotEmpty) "mac_address": deviceId,
    if (deviceName != null && deviceName.isNotEmpty) "device_name": deviceName,
    
    // Extracted vitals at root (preferred by backend).
    // Omit a key rather than sending 0 — an in-range 0 is stored as a real
    // reading (0 bpm, 0% SpO2, 0% battery), it is not treated as "missing".
    if ((latestVitals['hr'] ?? latestVitals['pulse']) != null)
      "pulse": latestVitals['hr'] ?? latestVitals['pulse'],
    if (latestVitals['spo2'] != null) "spo2": latestVitals['spo2'],
    if ((latestVitals['temp'] ?? latestVitals['temperature']) != null)
      "temperature": latestVitals['temp'] ?? latestVitals['temperature'],
    if ((latestVitals['battery'] ?? latestVitals['batPct']) != null)
      "battery": latestVitals['battery'] ?? latestVitals['batPct'],
    if (latestVitals['ir'] != null) "ir": latestVitals['ir'],
    if (latestVitals['red'] != null) "red": latestVitals['red'],
    
    "location": {
      "lat": lat, 
      "lng": lng, 
      "alt": alt
    },
    
    // Optional metadata
    "ble_samples": samples,
    "background_mode": true,
    "app_origin_url": prefs.getString('app_own_url') ?? "N/A"
  };
}
```

### 2. Packet Transmission

```dart
import 'package:http/http.dart' as http;

Future<bool> sendHealthPacket(Map<String, dynamic> packet, String serverUrl) async {
  try {
    final uri = Uri.parse(serverUrl); // e.g., https://spandan.app/api/health/ingest
    
    final response = await http.post(
      uri,
      headers: {
        'Content-Type': 'application/json',
      },
      body: jsonEncode(packet),
    ).timeout(const Duration(seconds: 10));

    if (response.statusCode >= 200 && response.statusCode < 300) {
      final responseBody = jsonDecode(response.body);
      debugPrint("[INGEST SUCCESS] Server resolved pulse: ${responseBody['vitals']['pulse']}");
      return true;
    } else {
      debugPrint("[INGEST FAILED] Status: ${response.statusCode} Body: ${response.body}");
      return false;
    }
  } catch (e) {
    debugPrint("[INGEST EXCEPTION] $e");
    return false;
  }
}
```