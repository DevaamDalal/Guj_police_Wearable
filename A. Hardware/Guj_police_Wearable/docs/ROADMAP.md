# Roadmap & Status — Spandan Wearable

> **Current stage:** 7 v3.2 (dual I2C bus, display always on, display rotation)
> **Current tag:** `stage7-v3.2-dual-i2c`
> **Last updated:** 2026-12-07

> **Project Timeline Note (Before FYP vs. Current FYP Work):**
> - **Before FYP (6th Semester / Phase-I Report, May 2026):** Earlier POC1–POC4 prototypes (ESP32-C6 SuperMini, breadboard/THT PCB, and initial report benchmarks) were completed prior to the Final Year Project.
> - **Current Work (FYP — Final Year Project):** All current firmware, dual-I2C Waveshare ESP32-S3 AMOLED development (Stage 7+), hardware stabilization, calibration, and multi-department integration work is for the **Final Year Project (FYP)**.

---

## Step Status

| Step | Name | Status | Tag | Notes |
|------|------|--------|-----|-------|
| **A** | Board bring-up, QSPI AMOLED, memory fix | ✅ **DONE** | `stage4c-local` | Display + SD run together without boot loop |
| **B** | FIFO diagnostic | ✅ **DONE** | `stage4c-local` | Root cause: 90% stale reads. `F` command stays in firmware |
| **C** | New-sample gate for algorithm | ✅ **DONE** | `stage4c-local` | `MAX_GATE_NEW_SAMPLE 1`, SpO2 spread improved |
| **D** | BLE with Spandan app | ✅ **DONE** | `stage6-v0-ble` | Connects, reconnects, out-of-range test passed (2026-10-16) |
| **E** | Offline buffering ("blackout buffer") | ✅ **DONE** | `stage7-v0-offline-buffer` | BLEBUF.TXT on SD, replay after reconnect with TS= and BUF=1, verified on device (2026-10-17) |
| **F** | UI polish & settings | ✅ **COMPLETE** (pending on-device check) | `stage7-v3-status-icons` | 4th page (brightness, screen timeout, NVS persist), screen off & touch wake, BT label, charging bolt, SD dot (green/grey/red), contact line (CONTACT/NO CONTACT/etc.). Settings buttons act on release with 20px drag filter (#11 fixed). |
| **G** | Power management | ⬜ **NOT STARTED** | — | Display off/dim (panel DISPOFF in 7v2), lower CPU freq, sleep, verify GPIO42 polarity |

## Small Cleanups (do with next task)

- [x] Touch init retries 6× at boot (fixed in stage 7 v0)
- [x] Print detected display controller (SH8601/CO5300) at boot (fixed in stage 7 v0)
- [x] Fix diagnostic "value changes/s" counter (fixed in stage 7 v0)

## Later Chats (after sensors are off breadboard, one topic per chat)

1. **MAX30102 tuning:** LED current, amplitude limit, window sizes. Capture 3 min rest + 3 min movement, analyse in Python
2. **SpO2 calibration:** compare against reference oximeter. Current formula `112.5 - 25*R` reads ~92% on healthy skin
3. **MLX90614 tuning:** skin temperature for wrist use
4. **RTC backup cell:** solder a holder or pre-tabbed cell, verify with multimeter
5. **Battery voltage:** verify 1/3 divider assumption with multimeter

---

## Commit History

| Hash | Tag | Message |
|------|-----|---------|
| `1e598f7` | — | Step 1: Migrate firmware to ESP32-S3 and swap MPU6050 for QMI8658 |
| `7c62219` | — | docs: Add project context, hardware links, and pinouts to README |
| `9f11709` | `stage4c-local` | Port to Waveshare ESP32-S3-Touch-AMOLED-1.43: display, touch, watch UI, SD log, RTC, FIFO gate (stage 4c) |
| `5e5ab57` | `stage6-v0-ble` | BLE tested with the real Spandan app (stage 6 v0); unit name SVNIT_CRL_60 |
| `8a0b848` | — | repo: Add project docs, AI context, and repo structure |
| `522c8e1` | `stage7-v0-offline-buffer` | Stage 7 v0: offline BLE buffer on SD, charging bolt, boot cleanups |
| `577cac1` | `stage7-v2-settings-eventlog` | Stage 7 v2: screen timeout and brightness, SD event log, time sync test helpers |
| `21ee16d` | — | docs: Update for stage 7 v2 — settings page, SYSLOG.TXT, inbound TIME/AUTH protocol, issues #10 and #11 |
| `5120944` | — | docs: Update BLE_PROTOCOL.md with verified findings from ExponentialGrowth/bletomp app repo |
| `a7855fd` | `stage7-v3-status-icons` | Stage 7 v3: status icons (SD, finger contact), settings buttons on release (#11), replay validation, SD queue in PSRAM |
| `3fd86f8` | — | docs: Update for stage 7 v3 — Step F complete, #11 fixed, replay line validation, SD queue in PSRAM |
| `04b91fb` | `stage7-v3.1-boot-supervision` | Stage 7 v3.1: boot supervision (I2C bus clear, sensor retry, boot stage memory, boot + loop watchdog) |
| `c45c7d1` | — | docs: Update for stage 7 v3.1 — boot supervision, issue #12 (stuck boot), test history |
| `9d0226d` | — | docs: Add multi-department project report data and replication guide |
| `66d23d1` | `stage7-v3.2-dual-i2c` | Stage 7 v3.2: dual I2C bus, display always on, display rotation setting |

---

## Test History (on-device results)

| Date | Stage | Result |
|------|-------|--------|
| 2026-10-10 | Stage 1 | Display OK. HR 84–88, SpO2 82–99% (noisy, breadboard) |
| 2026-10-10 | Stage 2 | Touch OK, SpO2 90–100%, HR 88 |
| 2026-10-10 | Stage 3 | RTC valid, SD mounted. **Boot loop** (draw buffer too big) |
| 2026-10-10 | Stage 3 + fix | No crash. SD logs written, ~100 ms rows |
| 2026-10-13 | Stage 4b | FIFO diagnostic: 195 passes/s, 25 new samples/s, 90% empty |
| 2026-10-13 | Stage 4c | Gate works: 25 samples/s to algorithm, HR 63–81, SpO2 84–100% |
| 2026-10-15 | Stage 6 v0 | BLE connects to Spandan app, auto-reconnects. Heap: 51 KB free after BLE |
| 2026-10-16 | Stage 6 v0 | Out-of-range reconnect test passed — Step D fully closed |
| 2026-10-17 | Stage 7 v0 | Offline buffer replay verified (LOG0015/LOG0016). Charging bolt on watch face confirmed |
| 2026-10-18 | Stage 7 v2 | Syntax checked with stubs; SD event log & buffer logic host-tested. Settings page & screen sleep/wake built |
| 2026-10-19 | Stage 7 v3 | On-device test (Devaam): phone time sync worked (TIME ACCEPTED), replay worked (202 & 43 pkts), heap after BLE free 64 KB (16 KB internal saved via PSRAM queue). New open issue: stuck boot after Serial Monitor close |
| 2026-11-15 | Stage 7 v3.1 | Built with I2C bus clear, sensor retry, boot stage logging & watchdog. Pending on-device verification to confirm stuck-boot fix |
| 2026-12-07 | Stage 7 v3.2 | Dual I2C (`Wire` 47/48 onboard, `I2Cext` 1/2 external), `SCREEN_ALWAYS_ON 1`, `DISPLAY_ROTATION_DEG 0`. Stub syntax checked; not yet flashed. Pending: rewire MAX30102/GY-906 to GPIO 1/2, verify v3.1 stuck-boot (#12), diagnose touch (#13) |

---

## Memory Budget (stage 7 v3 / v3.1)

| After | Free Internal | Largest Block | Notes |
|-------|--------------|---------------|-------|
| Display | 153 KB | 102 KB | |
| SD | 126 KB | 78 KB | |
| **BLE** | **~64 KB** | **~31.7 KB** | Gained ~16 KB internal heap in 7v3 by placing SD queue in PSRAM (`xQueueCreateStatic`) |

---

## What Any AI Agent Needs to Know to Continue

1. **Read these docs first:** `docs/ARCHITECTURE.md`, `docs/HARDWARE.md`, this file
2. **The README.md** in the repo root is the detailed operational manual (Claude maintains it)
3. **Deliver code as:** complete files (not diffs) + `COMMIT_MESSAGE.txt` + `STATUS_REPORT_FOR_ANTIGRAVITY.md`
4. **Don't break:** init order (display before SD before BLE), mutex discipline, FreeRTOS task pinning
5. **RAM constraint:** only ~32 KB largest contiguous internal block available — use PSRAM for anything big
6. **Build settings:** Arduino IDE 2.3.10, ESP32 core 3.3.12, LVGL 8.4.0, partition "16M Flash (3MB APP/9.9MB FATFS)"
7. **BLE UUIDs and name prefix `SVNIT_CRL_`** are registered on the app server — do not change them
