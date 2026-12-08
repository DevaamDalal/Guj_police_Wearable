# Mobile Migration Guide — Watch ↔ Officer Linkage

**Audience:** engineers working on the Flutter app in `mobA/`.
**Server change:** migration `0007_link_health_data_to_watch`.
**Endpoint affected:** `POST /api/health/ingest`.

---

## 1. Why this is changing

Until now a health reading was stored against `user_id` only. Which watch produced
it had to be guessed later by replaying the assignment history. That guess was
wrong in three situations, all of which happen in the field:

- A watch whose MAC the backend had never seen was **dropped from the link entirely** —
  the reading was stored, but nothing recorded which device it came from, permanently.
- At the moment a watch changed hands, the reading matched **both** the outgoing and
  incoming officer, so it was counted twice.
- A watch worn by two officers on the same day came back as **one merged series**
  with no officer labels, so nobody could tell whose vitals they were looking at.

From now on every reading is stamped, at write time, with the watch that produced it
and the wear session it belongs to. The backend can then answer both questions
exactly: *"show me this officer's health data"* and *"show me this watch's data, split
per officer who wore it."*

### What this needs from the app

The backend can only stamp what the app tells it. Six changes are needed, listed in
priority order in §3. **None of them are breaking** — an app that ships nothing keeps
working, with degraded attribution (see §10).

---

## 2. Server behaviour changes you should know about

| Behaviour | Before | Now |
|---|---|---|
| Packet with an unregistered `mac_address` | Device link silently dropped | Watch is **auto-registered** on first sight and linked |
| `device_name` | Ignored | Stored as the watch's display name |
| `session_id` | Ignored | Stored on every reading; used to segment a shared watch |
| Watch assignment | Best-effort, could end up with duplicates | One open assignment per officer **and** per watch, enforced by the database |
| Ingest response | `ok`, `user_id`, `timestamp`, `vitals`, `location` | Adds `device` and `session_id` |

The auto-registration in row 1 is the reason §3.2 matters so much: a placeholder MAC
now creates a real watch record instead of being harmlessly ignored.

---

## 3. Required changes

### 3.1 Send `device_name` — the watch's display name

The backend stores this as the watch's human-readable label. Operators see it on the
Devices page and can look up stats by it instead of typing a MAC address.

**Where:** both packet builders.

- `mobA/lib/main.dart:1559` — foreground packet (`BridgeManager`)
- `mobA/lib/main.dart:507` — `_buildBackgroundPacket` (packet map at `:519`)

Foreground has the device object to hand:

```dart
Map<String, dynamic> packet = {
  "session_id": sessionId,
  "mac_address": activeDevice?.remoteId.toString(),
  "device_name": activeDevice?.platformName,   // <-- add
  // ...
};
```

The background isolate currently only receives `deviceId`, so the name has to be
passed through the service invoke at `mobA/lib/main.dart:793`:

```dart
FlutterBackgroundService().invoke("startBridging", {
  "serverIp": targetIp,
  "serverPort": port,
  "sessionId": sessionId,
  "deviceId": device?.remoteId.toString(),
  "deviceName": device?.platformName,          // <-- add
  // ...
});
```

then read it back where `bgSessionId` is read (`mobA/lib/main.dart:252`) and thread it
into `_buildBackgroundPacket` alongside `deviceId`.

Notes:

- Send it on **every** packet, not just the first. The backend only overwrites the
  stored name when the field is present and non-empty, so a later packet without it
  never wipes the name — but a watch that is renamed propagates immediately.
- If `platformName` is empty (common on iOS before the first connect), fall back to
  `advName`, then omit the field. **Do not** send `"Unknown"`.

### 3.2 Stop sending placeholder MAC addresses — important

Both builders currently fall back to a literal string when no device is connected:

```dart
"mac_address": deviceId ?? "SIMULATED",                       // main.dart:527
"mac_address": activeDevice?.remoteId.toString() ?? "SIMULATED", // main.dart:1566
"mac_address": activeDevice?.remoteId.toString() ?? "N/A",    // main.dart:1642
```

Previously harmless — the backend looked for a watch with that serial, found none, and
moved on. **That is no longer true.** The backend now creates a watch whose serial is
literally `SIMULATED` and assigns it to whoever sent the packet. Because a watch can
only have one open assignment, every simulating officer yanks the `SIMULATED` watch
away from the previous one, and all their readings pile up under a single fake device.

**Change to:** omit the key entirely when there is no real device.

```dart
final packet = <String, dynamic>{
  "session_id": sessionId,
  // ...
};

final mac = activeDevice?.remoteId.toString();
if (mac != null && mac.isNotEmpty) {
  packet["mac_address"] = mac;
  final name = activeDevice?.platformName;
  if (name != null && name.isNotEmpty) packet["device_name"] = name;
}
```

When `mac_address` is absent the backend falls back to the officer's currently
assigned watch, which is the correct behaviour for a dropped BLE link mid-session:
readings stay attributed to the watch they were actually coming from.

### 3.3 Send timestamps as UTC ISO-8601 — highest impact

All three call sites use:

```dart
DateFormat('yyyy-MM-dd HH:mm:ss').format(DateTime.now())
```

This produces local wall-clock time (IST) **with no timezone marker**, e.g.
`"2026-07-05 14:30:00"`. The backend parses it with JavaScript's `new Date(...)`, which
interprets an offset-less string in the *server's* local zone. The backend containers
set no `TZ`, so they run UTC:

| App sends | Real time (IST) | Stored as | Error |
|---|---|---|---|
| `"2026-07-05 14:30:00"` | 14:30 IST | `2026-07-05T14:30:00Z` = 20:00 IST | **+5h30m** |

Every reading is currently filed five and a half hours into the future, which shifts
readings across date boundaries and puts them in the wrong bucket for the dashboard's
day filters.

**Change to** either form — both are unambiguous:

```dart
// Preferred: UTC, explicit Z
"timestamp": DateTime.now().toUtc().toIso8601String(),   // 2026-07-05T09:00:00.000Z

// Also fine: local time with an explicit offset
"timestamp": DateTime.now().toIso8601String() + "+05:30",
```

Apply at `mobA/lib/main.dart:530` (background packet), `:1557` (foreground packet)
and `:1644` (event notification).

Queued offline packets must keep the timestamp captured **at sample time**, not at
flush time — the backend trusts what you send and only falls back to server-now when
the field is missing or unparseable.

### 3.4 Make `session_id` unique and tie it to the watch

Good news: the app already sends `session_id`. The value needs two fixes.

Currently minted at `mobA/lib/main.dart:783`:

```dart
sessionId = DateFormat('yyyy-MM-dd HH-mm-ss').format(DateTime.now());
```

Two problems: two officers starting a bridge in the same second produce the **same**
session id, and the value carries no hint of which officer or watch it belongs to.

**Change to** something globally unique that encodes the pairing:

```dart
String _mintSessionId(String? mac, int userId) {
  final stamp = DateTime.now().toUtc().toIso8601String()
      .replaceAll(RegExp(r'[-:.TZ]'), '');            // 20260705090000000
  final device = (mac ?? 'nodev').replaceAll(':', '').toUpperCase();
  return 'sess_${device}_${userId}_$stamp';
}
```

#### Session lifecycle rules

Mint a **new** `session_id` when:

- the bridge starts (`BridgeManager.start`, `mobA/lib/main.dart:783`) — already the case;
- the officer connects to a **different** watch without stopping the bridge;
- a different officer logs in on the same handset.

**Keep the same** `session_id` across:

- transient BLE reconnects to the same watch;
- foreground ↔ background handover;
- offline queue flushes (the session id belongs to when the sample was taken).

Clear it on logout/stop — already handled at `mobA/lib/main.dart:1062`.

Why it matters: the backend starts a new reporting segment whenever the
`(officer, session_id)` pair changes. Getting this right is what makes a shift handover
render as two clean blocks instead of one merged line.

### 3.5 Send resolved vitals at the root — currently being lost

The foreground packet at `mobA/lib/main.dart:1559` sends **no root-level vitals at
all**. Its only vitals source is:

```dart
"ble_samples": _encryptSamples(samples),
```

`_encryptSamples` (`mobA/lib/main.dart:1528`) AES-encrypts each sample and prefixes it
with `e2e:`. **The backend has no decryption for this.** It tries to parse each sample
as JSON, fails, falls back to regex, and extracts nothing. Every foreground packet
therefore stores null pulse, null SpO₂ and null temperature.

Fix by putting the parsed vitals at the root, the same way `_buildBackgroundPacket`
already does:

```dart
"pulse": latest.hr,          // int, or omit
"spo2": latest.spo2,         // int, or omit
"temperature": latest.temp,  // double, or omit
"battery": latest.batPct,    // int, or omit
"ir": latest.ir,
"red": latest.red,
"ble_samples": _encryptSamples(samples),   // keep for audit; backend ignores them
```

#### Do not send `0` as "no reading"

The existing `?? 0` / `?? 0.0` defaults are actively harmful. The backend nulls values
that fall **outside** the valid range but stores in-range ones verbatim:

| Field | Accepted range | `0` sent → |
|---|---|---|
| `pulse` | 0–240 | stored as **0 bpm** |
| `spo2` | 0–100 | stored as **0 %** |
| `battery` | 0–100 | watch shown at **0 %** on the Devices page |
| `temperature` | 25–45 | nulled (0 is out of range) |
| `stress` | 0–10 | stored as **0** |

Omit the key, or send `null`, when there is no reading.

### 3.6 Use the `auth_token` issued by the server

`POST /api/auth/login` already returns a correctly signed token:

```json
{ "success": true, "profile": { ... }, "user": { ... }, "auth_token": "eyJhbGciOiJIUzI1NiIs..." }
```

It is an HS256 JWT signed with the server's `INGEST_JWT_SECRET`, carrying `user_id`,
`sub`, `iat` and `exp` (7 days). Persist it at login and send it verbatim.

Do **not** self-sign with a hard-coded secret. `docs/health-ingest-api.md` shows a
sample that signs with `SecretKey("POLICE_SECRET_789")`; that only verifies if it
happens to match the deployed `INGEST_JWT_SECRET`, and the backend's current
behaviour on a verification failure is to log it and fall back to trusting the
`user_id` in the body — so a broken token looks like it works while providing no
authentication at all. Treat a signed token as required.

Re-authenticate when the token is within ~24h of `exp`.

---

## 4. Full example packet (after migration)

```json
{
  "user_id": 75,
  "auth_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "timestamp": "2026-07-05T09:00:00.000Z",
  "session_id": "sess_AABBCCDDEE56_75_20260705090000000",

  "mac_address": "AA:BB:CC:DD:EE:56",
  "device_name": "SVNIT_CRL_01",

  "location": { "lat": 21.1702, "lng": 72.8311, "alt": 13.5 },

  "pulse": 75,
  "spo2": 98,
  "temperature": 36.5,
  "battery": 85,
  "ir": 120000.0,
  "red": 105000.0,

  "ble_samples": [
    "IR=120000,Red=105000,HR=75.0,SpO2=98.0,Temp=36.5,BatPct=85,BatV=4.20,accX=0.00,accY=0.00,accZ=9.81,gyroX=0.01,gyroY=0.01,gyroZ=0.01,magX=45.0,magY=10.0,magZ=-20.0"
  ],

  "background_mode": true
}
```

### Field reference

| Field | Type | Required | Maps to |
|---|---|---|---|
| `user_id` | int > 0 | **yes** | the officer on every stored row |
| `auth_token` | string (HS256 JWT) | **yes** | verified against `INGEST_JWT_SECRET`; its `user_id` must equal the body's |
| `timestamp` | ISO-8601 **with offset or `Z`** | no | `health_logs.timestamp`; defaults to server-now |
| `session_id` | string, globally unique | **new** | `health_logs.session_id`; segments a shared watch |
| `mac_address` | string | **omit if absent** | `devices.serial_no`; auto-registers the watch, assigns it to `user_id` |
| `device_name` | string | **new** | `devices.name` |
| `location.lat` | −90..90 | no | nulled if out of range; last known value is carried forward |
| `location.lng` | −180..180 | no | as above |
| `location.alt` | double | no | as above |
| `pulse` / `hr` / `heart_rate` | 0–240 | no | rounded to int; out of range → null |
| `spo2` / `spO2` / `SpO2` | 0–100 | no | rounded to int; out of range → null |
| `temperature` / `temp` | 25–45 | no | out of range → null |
| `battery` | 0–100 | no | `devices.battery` (not stored per reading) |
| `stress` / `stress_level` | 0–10 | no | drives the `HIGH_STRESS` alert |
| `ir`, `red`, `batV`, `accelX/Y/Z`, `gyroX/Y/Z`, `magX/Y/Z` | double | no | stored verbatim on the reading |
| `ble_samples` | array | no | fallback vitals source only; **not** parsed if encrypted |
| `officer_name`, `dept_id`, `phone`, `verified_login_id`, `address`, `service_uuid`, `char_uuid`, `background_mode`, `app_origin_url` | any | no | **accepted and ignored.** Officer identity comes from `user_id` only |

---

## 5. Response — new fields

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
  "vitals": { "pulse": 75, "spo2": 98, "temperature": 36.5, "battery": 85, "ir": 120000, "red": 105000 },
  "location": { "lat": 21.1702, "lng": 72.8311, "alt": 13.5 },
  "app_message": "ingested",
  "ai_state": ""
}
```

Use it as a self-check — it is the backend telling you exactly what it recorded:

- **`device` is `null`** → the reading was stored with no watch attached. Means you sent
  no `mac_address` and the officer has no watch currently assigned. Surface it in the
  debug screen; it is the signal that §3.2 is misconfigured.
- **`device.serial_no` is not your connected MAC** → the fallback path ran. Your
  `mac_address` was missing or empty.
- **`device.name` is `null`** → the watch has no label yet; you are not sending
  `device_name`.
- **`vitals` come back all `null`** → the backend could not resolve them, i.e. §3.5.
- **`timestamp` is far from what you sent** → timezone handling, i.e. §3.3.

The existing debug list at `mobA/lib/main.dart:3194` shows the outbound packet; showing
the returned `device` and `session_id` next to it makes all five conditions visible in
the field without a backend log.

---

## 6. Errors and retries

| `error` string | Meaning | Retry? |
|---|---|---|
| `Request body must be a JSON object` | malformed body | **No** — fix and drop |
| `user_id is required and must be a positive integer` | malformed packet | **No** — fix and drop |
| `auth_token user mismatch` | a *validly signed* token carried a different `user_id` than the body | **No** — re-login |
| `user_id not found or inactive` | account missing or not `ACTIVE` | **No** — re-login |
| network timeout, or 5xx with no `error` body | transport or server fault | **Yes**, with backoff — this is what the offline queue is for |

Note that a token that fails signature verification produces **no error at all**: the
backend logs it and proceeds using the `user_id` from the body. A malformed or
wrongly-signed token therefore looks like success from the app's side, which is why
§3.6 matters and why you cannot use ingest to test whether your token is valid.

⚠️ **Caveat on status codes:** the controller currently maps *every* ingest error to
HTTP **500**, so you cannot distinguish "bad packet, give up" from "server down, retry"
by status code alone. Until that is fixed, branch on the `error` string, and cap
retries so a permanently rejected packet cannot wedge the offline queue. Worth fixing
server-side — flag it and it can be corrected to return the real 400/403/404.

---

## 7. Alert thresholds (unchanged, for reference)

Breaching these creates a health alert and a dashboard incident, de-duplicated within a
30-second window (`PERSONNEL_LIVE_STALE_MS`):

| Alert | Condition |
|---|---|
| `HIGH_HEART_RATE` | `pulse >= 120` |
| `LOW_SPO2` | `0 < spo2 < 90` |
| `TEMP_CRITICAL` | `temperature >= 39` or `temperature < 35` |
| `LOW_BATTERY` | `0 < battery < 20` |
| `HIGH_STRESS` | `stress >= 7` |

`LOW_BATTERY` alerts now name the watch, which is only useful if §3.1 and §3.2 are done.

---

## 8. Test plan

Run against a staging backend that has migration `0007` applied.

1. **Watch registers on first sight.** Connect a watch whose MAC the backend has never
   seen. Send one packet. Response `device.device_id` is non-null and
   `device.name` equals your `device_name`.
2. **Name propagates.** Rename the watch, send another packet. `device.name` updates.
   Send a packet *without* `device_name` — the name must not be wiped.
3. **No placeholder watch.** Run the app in simulation mode with no device. Response
   `device` is `null` (or the officer's real assigned watch). Confirm no watch named
   `SIMULATED` or `N/A` exists on the Devices page.
4. **Timestamps land correctly.** Send a packet at a known wall-clock time. The
   dashboard must show that time, not a time 5½ hours later.
5. **Session continuity.** Force a BLE reconnect mid-session. All readings keep one
   `session_id` and appear as a single block.
6. **Handover splits.** Officer A wears watch W and sends readings; stop, log in as
   officer B on the same watch, send more. Ask the backend for
   `GET /api/stats?watchid=<MAC>&date=<today>` — it must return **two** segments, one per
   officer, with correct counts and non-overlapping time ranges.
   *(That endpoint is rural-admin only, so have a backend operator run it.)*
7. **Vitals are non-null.** Confirm the foreground path stores real pulse/SpO₂/temp, not
   nulls (§3.5).
8. **Offline flush.** Queue packets with the device off, reconnect, flush. Timestamps
   must reflect sample time and all readings must carry the original `session_id`.

### Quick curl

```bash
curl -X POST https://<host>/api/health/ingest \
  -H 'Content-Type: application/json' \
  -d '{
    "user_id": 75,
    "auth_token": "<token from /api/auth/login>",
    "timestamp": "2026-07-05T09:00:00.000Z",
    "session_id": "sess_AABBCCDDEE56_75_20260705090000000",
    "mac_address": "AA:BB:CC:DD:EE:56",
    "device_name": "SVNIT_CRL_01",
    "pulse": 75, "spo2": 98, "temperature": 36.5, "battery": 85
  }'
```

---

## 9. Suggested order of work

| # | Change | Effort | Why this order |
|---|---|---|---|
| 1 | §3.3 timestamps → UTC ISO-8601 | trivial | Every stored reading is currently 5½h wrong |
| 2 | §3.2 drop placeholder MACs | trivial | Prevents bogus watches being created under the new behaviour |
| 3 | §3.5 root-level vitals + no `0` defaults | small | Foreground path currently records nothing |
| 4 | §3.1 send `device_name` | small | Needs background-service plumbing |
| 5 | §3.4 unique `session_id` | small | Improves segmentation quality |
| 6 | §3.6 server-issued `auth_token` | medium | Security; behaviour looks unchanged either way |

Items 1–3 are bug fixes that are worth shipping on their own even if the rest waits.

---

## 10. Compatibility — what happens if the app ships nothing

Nothing breaks. Ingest keeps accepting the current packet shape, and the new fields are
all optional. The degradation is:

- **No `device_name`** → the watch shows as its raw MAC everywhere; stats lookup by name
  does not work for it.
- **No `session_id`** → readings still split per officer, but two separate stints by the
  *same* officer on one day merge into one block.
- **Placeholder MAC still sent** → a junk watch record is created and passed around
  between simulating officers. This is the one case where doing nothing is worse than
  before; treat §3.2 as the minimum bar.
- **Offset-less timestamps** → readings continue to be filed 5½ hours in the future.

Historic readings from before the migration were backfilled with a best-effort guess
from the assignment history. Readings whose watch was never registered stay unattributed
— that data cannot be recovered, which is precisely why the stamping now happens at
write time.

---

## 11. Related documents

- `docs/health-ingest-api.md` — full endpoint reference and Dart samples
- `db.md` §4–5 — schema and the watch ↔ officer linkage model
- `server/drizzle/0007_link_health_data_to_watch.sql` — the migration itself
