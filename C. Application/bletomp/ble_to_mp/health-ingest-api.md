# Health Ingestion API Documentation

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
  "timestamp": "2026-07-05 14:30:00",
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
| `timestamp` | `string` | No | Time of reading (e.g., `yyyy-MM-dd HH:mm:ss` or ISO 8601). Defaults to server time if omitted. |
| `mac_address` | `string` | No | BLE Mac Address. Used to mark the wearable device as "online" and update its battery level. |
| `device_name` | `string` | No | Connected watch's Bluetooth platform name or advertised name. |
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
  "timestamp": "2026-07-05T14:30:00.000Z",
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
    List<String> samples, String sid, Map? info, String? deviceId) async {
  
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
    // Sign with the production JWT Secret Key
    authToken = jwt.sign(SecretKey("SURAT_POLICE_SECURE_TOKEN_2024_JWT"));
  } catch (e) {
    authToken = "ERROR_SIGNING"; 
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
    "timestamp": DateFormat('yyyy-MM-dd HH:mm:ss').format(DateTime.now()),
    "mac_address": deviceId ?? "SIMULATED",
    
    // Extracted Vitals at Root (Preferred by Backend)
    "pulse": latestVitals['hr'] ?? latestVitals['pulse'] ?? 0,
    "spo2": latestVitals['spo2'] ?? 0,
    "temperature": latestVitals['temp'] ?? latestVitals['temperature'] ?? 0.0,
    "battery": latestVitals['battery'] ?? latestVitals['batPct'] ?? 0,
    "ir": latestVitals['ir'] ?? 0.0,
    "red": latestVitals['red'] ?? 0.0,
    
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
        'X-Security-Token': 'POLICE_SECRET_789',
        'ngrok-skip-browser-warning': 'true',
        'Bypass-Tunnel-Reminder': 'true',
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

---

## Server-Side Ingestion Controller (Hono / Cloudflare Workers)

The following handler extracts, logs, processes, and responds to incoming client ingestion packets.

```typescript
import { Context } from "hono";

export const healthIngestController = async (c: Context) => {
    try {
        const body = await c.req.json();
        console.log("Received health ingest packet:", body);
        const result = await ingestMobileHealthPacket(body);
        return c.json(result, 200);
    } catch (error) {
        console.log(error);
        if (error instanceof IngestError) {
            return c.json({ error: error.message }, 500);
        }

        const message = error instanceof Error ? error.message : "Failed to ingest health packet";
        return c.json({ error: message }, 500);
    }
};
```