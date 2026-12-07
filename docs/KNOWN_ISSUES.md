# Known Issues & Bugs — Spandan Wearable

> Track all known issues here. Reference by number in commit messages and status reports.

---

## Open Issues

### #3 — SpO2 reads ~92% on healthy skin
**Severity:** Medium (sensor calibration, not a code bug)
**Since:** Always
**Symptom:** SpO2 consistently reads lower than actual. Formula `112.5 - 25*R` is uncalibrated.
**Fix planned:** Later chat — calibrate against reference oximeter after sensors are mounted properly.

### #4 — Battery reads high on USB
**Severity:** Low (known behaviour, now understood from schematic)
**Since:** Always
**Symptom:** Battery percentage shows inflated values while on USB power.
**Root cause:** Schematic confirms the 200k/100k divider on IO4 samples the **VCC rail**, not the battery directly. On USB the voltage reads ~4.6–4.7 V (charger output). No fuel gauge on board. ETA6098 STAT pin only drives LED2 — no GPIO carries charge status or USB presence.
**Mitigation:** Charging bolt (⚡) is now shown on the watch face (stage 7 v0), estimated from the voltage trend. To get exact charge status, a wire from ETA6098 STAT (with series resistor) to a free GPIO (e.g. IO18) would be needed — not planned now.

### #8 — Charging estimate can lag up to 1 minute
**Severity:** Low (cosmetic)
**Since:** Stage 7 v0
**Symptom:** The lightning bolt (charging indicator) on the watch face may appear/disappear with up to ~1 minute delay.
**Root cause:** Charging detection is estimated from voltage trend, not from a hardware charge-status signal. The board has no GPIO connected to ETA6098 STAT.
**Fix planned:** Not urgent. Could be improved with a STAT→GPIO wire (hardware mod).

### #5 — RAM tight after BLE (~51 KB free, improved in 7v3)
**Severity:** Medium (monitored, improved by PSRAM queue)
**Since:** Stage 6 v0 (updated in Stage 7 v2 & Stage 7 v3)
**Symptom:** After BLE init, ~51 KB internal RAM free (largest block ~32 KB).
**Stage 7 v3 mitigation:** The 40-item SD writer queue was moved to PSRAM using `xQueueCreateStatic` (with internal RAM fallback). This saves ~16 KB of internal RAM. Monitor `heap after BLE` at boot and check minfree numbers in `SYSLOG.TXT`.

### #10 — AUTH token value open (waiting for CSE team)
**Severity:** Medium (blocks secured BLE write validation)
**Since:** Stage 7 v1 / v2
**Symptom:** The exact authentication token required for `AUTH:<token>` is not yet specified by the CSE app team.
**Mitigation:** Default token is empty (`""`). In this state, `TIME` sync is accepted whenever the watch clock is untrusted or unset. The token can be set without recompiling via Serial command `A<token>` and is saved in NVS.

### #12 — Stuck boot after Serial Monitor is closed (fix in 7v3.1, test still pending)
**Severity:** High (intermittent boot hang on host disconnect)
**Since:** Stage 7 v1 / v2 (observed in v3)
**Symptom:** When the host Serial Monitor is closed, the host sends DTR/RTS signals triggering an ESP32-S3 USB reset (`ESP_RST_USB`, code 11). The watch reboots and stays stuck showing `--:--` with no HR/SpO2 until the Serial Monitor is opened again.
**Suspected root cause:** Host reset occurring mid-I2C bus transaction may leave an I2C slave holding SDA low, hanging subsequent I2C transactions in `setup()`.
**Fix added in Stage 7 v3.1 (and updated for dual I2C in v3.2):**
- `i2cBusClear()` runs prior to `Wire.begin` / `I2Cext.begin` (clock pulses + STOP to release hung SDA/SCL lines on both buses).
- Post-init probe of MAX30102, QMI8658, MLX90614, and RTC across both buses with up to 3 retries and automatic bus clearing.
- `RTC_NOINIT` memory records boot stage and failed boot counter to log exact crash/freeze points in SYSLOG.
- Hardware boot watchdog (25 s, max 3 restarts) and FreeRTOS loop watchdog (`enableLoopWDT`).
**Pending verification:** **Still pending** — flash and test closing Serial Monitor without hanging, then check `SYSLOG.TXT`.

### #13 — Touch suspected not working (undiagnosed)
**Severity:** High (blocks swipe navigation and on-watch settings)
**Since:** Observed prior to Stage 7 v3.2
**Symptom:** Touch is suspected dead / unresponsive (`touch NOT FOUND` or no swipe response). With `touch NOT FOUND` the watch face still runs, but page swiping is unavailable.
**Root cause:** Undiagnosed in Stage 7 v3.2 (not investigated in this build).
**Workaround:** Stage 7 v3.2 sets `SCREEN_ALWAYS_ON 1` by default so the screen does not require touch-wake, and `DISPLAY_ROTATION_DEG` is configurable in `.ino`.

### #14 — QMI8658 accelerometer scale mismatch (4096 vs ±4 g)
**Severity:** Medium (reported acceleration magnitude scaled off by 2×)
**Since:** Always (identified in final-year report review, 2026-12-07)
**Symptom:** Code divides raw QMI8658 accelerometer counts by `4096` (which corresponds to ±8 g sensitivity), while `CTRL2` is configured as `0x13` (±4 g, where sensitivity is `8192` LSB/g).
**Fix planned:** Update divisor or `CTRL2` register so sensitivity matches the configured full-scale range. **Not fixed in Stage 7 v3.2.**

### #15 — Report vs. wrist log sensor range differences (Reference Note)
**Severity:** Info (hardware/physiological characteristic, not a firmware bug)
**Since:** Recorded 2026-12-07
**Findings:**
- The pre-FYP 6th-semester final-year report states: **HR 85–106 bpm**, **SpO2 88–99 %**, **skin temperature 36.2–37.5 °C**.
- Our actual wrist logs show **MLX90614 object temperature at ~34.3–34.6 °C** (expected lower peripheral wrist skin temperature vs. core/finger).
- **Policy:** Firmware will **not** clamp outputs to the report ranges; instead, the wrist-vs-finger optical limitation of the MAX30102 and peripheral wrist temperature behaviour are documented.

### #6 — GPIO42 (AMOLED_EN) polarity unknown
**Severity:** Low (display works without it)
**Since:** Always
**Symptom:** Cannot use GPIO42 for display power management.
**Schematic finding (stage 7 v0):** IO42 goes through R9 which is marked **NC** (not connected). IO42 probably does nothing on this board revision.
**Fix planned:** Verify with multimeter/oscilloscope before implementing display sleep. May be a no-op.

### #9 — Schematic reference findings (stage 7 v0)
**Severity:** Info (recorded for reference)
**Since:** Stage 7 v0 analysis
**Findings:**
- Battery divider: 200k/100k on IO4, samples the VCC rail (not battery directly)
- IO42 (AMOLED_EN): goes through R9 marked NC — probably disconnected
- RTC backup header J2 sits behind diode D1 — check Waveshare wiki for correct cell type
- LED1 = power LED, LED2 = charge LED (driven by ETA6098 STAT)
- ETA6098 STAT only drives LED2 — no GPIO reads charge status

### #7 — RTC backup cell detached
**Severity:** Medium (time lost at power-off)
**Since:** Always
**Symptom:** PCF85063 RTC loses time when board power is removed.
**Fix planned:** Solder a pre-tabbed cell or use a holder. Never solder directly to bare coin cell.

---

## Resolved Issues

### ~#R1~ — Boot loop with SD + display (FIXED stage 3+)
**Fixed in:** `9f11709` (stage 4c)
**Root cause:** Second 108 KB LVGL draw buffer couldn't be allocated after SD driver took internal RAM.
**Fix:** Draw buffers reduced to 46 lines (~43 KB each), display init before SD.

### ~#R2~ — 90% stale FIFO reads (FIXED stage 4c)
**Fixed in:** `9f11709` (stage 4c)
**Root cause:** Main loop at ~200 Hz, MAX30102 at ~25 samples/s → 7.8 of 8 reads were stale.
**Fix:** `MAX_GATE_NEW_SAMPLE 1` — algorithm only runs on new FIFO data.

### ~#R3~ — Touch init flaky at boot (FIXED stage 7 v0)
**Fixed in:** `522c8e1` (stage 7 v0)
**Root cause:** I2C timing at startup.
**Fix:** `touch_init()` now retries up to 6 times with delay.

### ~#R4~ — Diagnostic "value changes/s" counter shows 0.0 (FIXED stage 7 v0)
**Fixed in:** `522c8e1` (stage 7 v0)
**Root cause:** Counter compared consecutive rows; with the gate on, skipped rows showed zero change.
**Fix:** Counter rewritten to only compare rows with new data.

### ~#R5~ — Settings buttons act on press (FIXED stage 7 v3)
**Fixed in:** `a7855fd` (stage 7 v3)
**Root cause:** Buttons triggered on `LV_EVENT_PRESSED`, which caught initial touch of a swipe gesture.
**Fix:** Changed trigger to `LV_EVENT_RELEASED` with a 20 px drag distance threshold. Swipes no longer alter setting values.

### ~#R6~ — Offline replay damaged line resilience (FIXED stage 7 v3)
**Fixed in:** `a7855fd` (stage 7 v3)
**Root cause:** Power loss or abrupt SD removal during logging could leave an incomplete/corrupted tail row in `BLEBUF.TXT`.
**Fix:** Added line validation during replay. Incomplete or malformed rows are skipped and counted; valid packets continue streaming at 80 ms ticks without stalling.
