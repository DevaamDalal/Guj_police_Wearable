# Hardware Reference — Spandan Wearable

## Board

**Waveshare ESP32-S3-Touch-AMOLED-1.43**

| Spec | Value |
|------|-------|
| MCU | ESP32-S3R8 (dual-core Xtensa LX7, 240 MHz) |
| Flash | 16 MB |
| PSRAM | 8 MB OPI |
| Display | 1.43" round AMOLED, 466×466, QSPI |
| Display Controller | SH8601 **or** CO5300 (auto-detected at boot) |
| Touch | FT3168 / FT6146, I2C |
| IMU | QMI8658 (onboard), I2C |
| RTC | PCF85063 (onboard), I2C, backup battery connector |
| SD Card | TF/SD slot, SPI |
| Battery | LiPo connector, ETA6098 charger, voltage divider on GPIO4 |
| Fuel Gauge | **None** — battery level is voltage-estimate only |

### Links

- [Waveshare Product Page & Docs](https://docs.waveshare.com/ESP32-S3-Touch-AMOLED-1.43/Resources-And-Documents)
- [Waveshare Arduino Setup](https://docs.waveshare.com/ESP32-S3-Touch-AMOLED-1.43/Arduino)
- [Purchase (Robu.in)](https://robu.in/product/waveshare-esp32-s3-1-43inch-amoled-display-development-board-466x466-qspi-interface-round-display-optional-for-cnc-metal-case-esp32-with-display/)

## Pin Map

| Function | GPIO | Notes |
|----------|------|-------|
| I2C Bus 0 SDA (onboard) | **47** | Shared onboard (`Wire`): QMI8658 IMU, FT3168 touch, PCF85063 RTC |
| I2C Bus 0 SCL (onboard) | **48** | Shared onboard (`Wire`): same bus |
| I2C Bus 1 SDA (external) | **1** | External (`I2Cext`): MAX30102, MLX90614 (GY-906) — moved from 47/48 in Stage 7 v3.2 |
| I2C Bus 1 SCL (external) | **2** | External (`I2Cext`): same bus (relies on breakout pull-ups; GPIO 1/2 assumed free) |
| Display QSPI CS | 9 | |
| Display QSPI CLK | 10 | |
| Display QSPI D0 | 11 | |
| Display QSPI D1 | 12 | |
| Display QSPI D2 | 13 | |
| Display QSPI D3 | 14 | |
| Display RESET | 21 | |
| Display EN (AMOLED_EN) | 42 | ⚠️ **Not driven** — polarity unverified, display works without it |
| SD CS | 38 | |
| SD MOSI | 39 | |
| SD MISO | 40 | |
| SD CLK | 41 | |
| Battery ADC | 4 | Through 1/3 voltage divider |
| IMU INT | 8 | Unused in firmware |

## Dual I2C Buses (100 kHz, Stage 7 v3.2+)

### Bus 0 — Onboard (`Wire`, GPIO 47 SDA / GPIO 48 SCL)
Protected by `g_i2cMux` mutex (shared between sensor loop, LVGL touch task, and RTC calls).

| Device | Address | Notes |
|--------|---------|-------|
| QMI8658 (IMU) | `0x6B` | Onboard |
| FT3168 (touch) | `0x38` | Onboard |
| PCF85063 (RTC) | `0x51` | Onboard |

### Bus 1 — External (`I2Cext`, I2C controller 1, GPIO 1 SDA / GPIO 2 SCL)
Used only by the `loop()` sensor task — no mutex required. Isolates external breadboard/module wiring from the onboard touch/RTC/IMU bus.

| Device | Address | Notes |
|--------|---------|-------|
| MAX30102 (PPG) | `0x57` | External, wired to GPIO 1/2 |
| MLX90614 / GY-906 (IR temp) | `0x5A` | External, wired to GPIO 1/2 |

> Both buses run at 100 kHz (MLX90614 limits the external bus to 100 kHz; onboard bus 0 can be raised to 400 kHz later).
> External bus 1 relies on the sensor breakouts' own pull-up resistors.

## External Sensors (on breadboard)

Connected to 3V3, GND, and **GPIO 1 (SDA) / GPIO 2 (SCL)** (`I2Cext`, moved from the SH1.0 47/48 connector in Stage 7 v3.2):

1. **MAX30102** — PPG sensor for heart rate and SpO2
   - LED current: 0x19 (~5 mA each)
   - Sample rate: 200 sps, 8× averaging → 25 effective samples/s
   - 18-bit ADC, range 4096 nA
   - No interrupt line used (FIFO polled)
   - **Wrist vs. finger limitation:** MAX30102 is a reflective finger-clip/fingertip-tuned module; wrist perfusion is significantly weaker and more susceptible to motion and contact-pressure drift. Firmware does not clamp outputs to artificial ranges.

2. **MLX90614 / GY-906** — IR skin & ambient temperature
   - I2C only, max 100 kHz
   - Factory calibrated
   - **Wrist reading observation:** Wrist logs show MLX90614 object temperature around **34.3–34.6 °C** (normal peripheral wrist skin temp), whereas the pre-FYP 6th-semester report states 36.2–37.5 °C.

## Known Hardware Quirks

1. **GPIO42 (AMOLED_EN)** — polarity unknown, left floating. Display works without it. Only revisit for display power-down.
2. **RTC backup cell** — physically detached on the dev board. Time lost at power-off. Fix: solder a pre-tabbed cell or use a holder. **Never solder directly onto a bare coin cell.**
3. **Battery ADC** — reads falsely high when on USB power (charger active). Assumes 1/3 divider from Waveshare demo. Verify with multimeter.
4. **Touch at boot** — occasionally reports "not found" then works fine. Needs retry loop (planned cleanup).
5. **Breadboard sensors** — loose contact causes signal drift that looks like motion artifact. Will improve when sensors are mounted properly.

## Previous Board (for reference)

The project originally ran on an **ESP32-C6 SuperMini** with an external MPU-6050 IMU. That board was replaced by the Waveshare ESP32-S3 AMOLED board, and the MPU-6050 was replaced by the onboard QMI8658.
