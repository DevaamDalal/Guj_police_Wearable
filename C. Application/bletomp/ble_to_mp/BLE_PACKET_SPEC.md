# Police Data Hub - Bluetooth Data Packet Documentation

This file documents the supported data packet formats transmitted via BLE from the sensor hardware to the mobile application.

## 📡 Supported Packet Formats (Comma/Semicolon Separated)

| Format Name | Field Count | Field Mapping (Index-based) | Example Packet |
| :--- | :---: | :--- | :--- |
| **Production Protocol** | **11** | `[0]TS, [1]HR, [2]SpO2, [3,4,5]ACC, [6,7,8]GYRO, [9]Temp, [10]Batt` | `1710404,72.5,98.0,0,0,0,0,0,0,36.5,85` |
| **Standard Protocol** | **10** | `[0]TS, [1]HR, [2]SpO2, [3,4,5]ACC, [6,7,8]GYRO, [9]Temp` | `1710404,75.0,98.2,0,0,0,0,0,0,36.8` |
| **Advanced Fallback** | **4** | `[0]TS, [1]HR, [2]SpO2, [3]Temp` | `1710404,80,99,37.1` |
| **Minimal Fallback** | **3** | `[0]HR, [1]SpO2, [2]Temp` | `82.5,98.0,36.6` |
| **Optical Raw Feed** | **5** | `[0]TS, [1]RED, [2]IR, [3]HR, [4]SpO2` | `1710404,18500,17200,75,98` |
| **Labeled Format** | **Var** | `Key:Value pairs (e.g., HR, SpO2, Temp, Batt)` | `HR:75,SpO2:97,Temp:36.6` |
| **Pipe Labeled Feed** | **Var** | `Key=Value pairs delimited by pipes` | `HR=0.0 \| SpO2=90.0 \| Temp=36.8` |

---

## 🔍 Detailed Specification

### 1. Vitals Data
*   **Heart Rate (HR)**: Extracted from `vals[1]` (standard) or `vals[0]` (minimal).
*   **Oxygen (SpO2)**: Extracted from `vals[2]` (standard) or `vals[1]` (minimal).
*   **Temperature (Temp)**: Extracted from `vals[9]` (10/11 fields), `vals[3]` (4 fields), or `vals[2]` (3 fields).
*   **Battery (Batt)**: Extracted from `vals[10]` (available ONLY in 11-field protocol).

### 2. Motion Data (IMU)
*   **Accelerometer**: `X, Y, Z` values located at indices 3, 4, 5.
*   **Gyroscope**: `X, Y, Z` values located at indices 6, 7, 8.

### 3. Smart Labeled Mode (Fallback)
The app also supports keyword-based parsing if separators fail:
*   `HR:75` or `Heart:75`
*   `SpO2:98` or `Oxy:98`
*   `Batt:90` or `Battery:90`
*   `HR=0.0 | SpO2=90.0 | Temp=36.8 | IR=110769 | Motion=0.0031`

---
*Last Updated: 2026-03-15 (Temperature & Pipe Labeled Format Enabled)*
