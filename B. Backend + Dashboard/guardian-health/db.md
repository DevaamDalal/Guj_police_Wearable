## 🚔 Police Officer Health Monitoring System — Database Architecture (Formatted)

### 🎯 Objective
Design a **modular, scalable, and extensible database architecture** for monitoring police officers’ health using wearable devices, supporting:

- Hierarchical user management (**State → District → SubDistrict → Police Station**)
- Real-time health tracking
- Transfer workflows (with multi-level approvals)
- Activity logging / audit trails
- Future expansion (**Surat → Gujarat → India**)

---

## 🧱 1) Design Principles

- ✅ Fully **hierarchical & jurisdiction-based access**
- ✅ **Karmyogi ID = unique identifier** for officers (column `badge_id`)
- ✅ **Loose coupling** between modules (users, devices, logs, workflows)
- ✅ **History preservation** (avoid overwriting; store timelines)
- ✅ **Scalable IoT storage strategy**
- ✅ **Role-based access control (RBAC)**

---

## 🏢 2) Organizational Hierarchy

```sql
State (
  state_id PK,
  name
)

District (
  district_id PK,
  state_id FK,
  name
)

SubDistrict (
  subdistrict_id PK,
  district_id FK,
  name,
  dsp_id FK (User)
)

PoliceStation (
  station_id PK,
  subdistrict_id FK,
  name
)
```

---

## 👮 3) User & Authentication System

### 🔑 Core User Table

```sql
User (
  user_id PK,
  badge_id UNIQUE NULL,       -- Karmyogi ID; PRIMARY IDENTIFIER.
                              -- Nullable: an invited account has none until
                              -- the officer completes setup.
  karmyogi_id UNIQUE NULL,    -- 8-digit number derived from badge_id
  name NULL,                  -- supplied by the officer at setup
  rank,
  phone,
  email UNIQUE NULL,          -- where the account-setup invite is sent
  password_hash NULL,         -- NULL until the officer chooses one
  status,                     -- ACTIVE / INACTIVE / ARCHIVE / PENDING
  created_by,                 -- Admin who created
  created_at
)
```

### 🔐 Roles & Access Control (RBAC)

```sql
Role (
  role_id PK,
  role_name                  -- RURALADMIN, DIVISION_HEAD,
                             -- SUBDISTRICT_OFFICER, TRAFFIC, LCB, SOG
)

UserRole (
  user_id FK,
  role_id FK
)
```

### 📍 Posting (Jurisdiction Mapping)

```sql
UserPosting (
  posting_id PK,
  user_id FK,
  station_id FK,
  start_date,
  end_date,
  is_current
)
```

✅ Ensures:
- Officers always belong to a jurisdiction (via current posting)
- Full transfer history preserved (posting timeline)

---

### 🧾 Account Creation Flow

- Users are created via **dashboard only**
- An admin assigns only an **email address, role and police station**. The account
  is created with status `PENDING` and a one-time `INVITE` token
  (`password_reset_tokens.purpose = 'INVITE'`); the officer is emailed a
  `/complete-signup?token=...` link and supplies their own name, Karmyogi ID,
  password and health details. Completing setup flips the account to `ACTIVE`
  and emails the officer's phone number to `CONTROL_ROOM_EMAIL`.
- Created by:
  - **Rural Admin (super admin, RA-0001)** → any role, any station
  - **Division Head** → division-level and station-level users within their division
  - **Station-scoped roles** (`SUBDISTRICT_OFFICER`, `TRAFFIC`, `LCB`, `SOG`)
    → station-level users at their own station only
- Login credentials stored in `User`
- Same credentials used for mobile app login

---

## 📡 4) Device & Wearable Integration

```sql
Device (
  device_id PK,
  device_type,
  serial_no UNIQUE,   -- the watch id; what the device reports as `mac_address`
  name,               -- friendly watch label, reported as `device_name`
  connection_status,
  battery,
  firmware,
  last_sync
)

UserDevice (
  user_device_id PK,
  user_id FK,
  device_id FK,
  assigned_at,
  removed_at
)
```

### 🔗 Watch ↔ Officer Linkage

A watch is **reassignable**: the same device may be worn by different officers
over time, so identity and attribution are kept apart.

- `Device` is the watch's *identity* (watch id + watch name). A packet carrying
  an unseen `mac_address` **registers the watch on first sight** instead of
  being dropped, so a reading is never orphaned from its device.
- `UserDevice` is the *assignment timeline*. Two partial unique indexes enforce
  what the app assumes: an officer wears at most one watch at a time, and a
  watch is worn by at most one officer at a time. A handover closes the previous
  assignment and opens the new one in a single transaction.
- Every health row additionally carries `device_id` **and** `session_id`,
  stamped at write time. Attribution therefore does not depend on replaying the
  assignment timeline at read time — which was lossy for unregistered watches and
  ambiguous at the exact instant of a handover.

---

## ❤️ 5) Health Monitoring System

### 📊 Real-Time Snapshot (FAST ACCESS)

```sql
HealthLatest (
  user_id PK,
  device_id FK,     -- watch that produced this snapshot
  session_id,
  last_updated,
  spo2,
  pulse,
  temperature,
  latitude,
  longitude,
  altitude
)
```

### 📜 Structured Logs (Short-Term Storage)

```sql
HealthLog (
  log_id PK,
  user_id FK,
  device_id FK,     -- watch that produced this reading
  session_id,       -- one continuous wear session
  timestamp,
  spo2,
  pulse,
  temperature,
  latitude,
  longitude,
  altitude,
  accel_x,
  accel_y,
  accel_z,
  barometer
)
```

### 🗂️ Long-Term Storage (Recommended)

Raw sensor data → Object Storage (**MinIO / AWS S3**)

```sql
HealthLogArchive (
  archive_id PK,
  user_id FK,
  file_url,
  start_time,
  end_time
)
```

---

## 🚨 6) Health Alerts System

```sql
HealthAlert (
  alert_id PK,
  user_id FK,
  device_id FK,    -- watch that raised it; required for LOW_BATTERY to mean anything
  alert_type,      -- HIGH_HEART_RATE, LOW_SPO2, etc.
  severity,        -- LOW / MEDIUM / HIGH
  created_at,
  resolved_at
)
```

### 🔎 Querying Health Data

`GET /api/stats` (rural admin only) reads either side of the link for one day:

| Query | Returns |
| --- | --- |
| `?watchid=<serial or name>&date=YYYY-MM-DD` | The watch, plus one segment **per officer** who wore it |
| `?userid=<user_id>&date=YYYY-MM-DD` | The officer, plus one segment **per watch** they wore |

A segment breaks whenever the `(counterpart, session_id)` pair changes along the
timeline, so a watch handed over mid-shift returns two clearly attributed blocks
rather than one merged series.

---

## 📜 7) Activity Logging (Audit System)

```sql
ActivityLog (
  activity_id PK,
  user_id FK,
  action_type,
  description,
  timestamp,
  ip_address
)
```

---

## 🔄 8) Transfer Management System

### 📦 Transfer Request

```sql
TransferRequest (
  transfer_id PK,
  officer_id FK,
  from_station_id FK,
  to_station_id FK,
  status,          -- PENDING / APPROVED / REJECTED
  initiated_by,
  created_at
)
```

### 🔁 Multi-Level Approval System

```sql
TransferApproval (
  approval_id PK,
  transfer_id FK,
  level,           -- STATION / SUBDISTRICT / DISTRICT
  approver_id FK,
  status,          -- PENDING / APPROVED / REJECTED
  action_time
)
```

### 🔄 Workflow Logic

**Case 1: Same SubDistrict**
- Station → DSP → APPROVED → Transfer Complete

**Case 2: Different SubDistrict**
- Station → DSP → Division Head → Destination DSP → Destination Station → Complete

### ✅ Transfer Completion Logic (Posting Timeline)

```sql
-- End old posting
UPDATE UserPosting
SET end_date = NOW(),
    is_current = FALSE
WHERE user_id = ?
  AND is_current = TRUE;

-- Create new posting
INSERT INTO UserPosting(...)
```

---

## 🌍 9) Geo & Location Features (Future Ready)

```sql
GeoFence (
  fence_id PK,
  station_id FK,
  latitude,
  longitude,
  radius
)
```
