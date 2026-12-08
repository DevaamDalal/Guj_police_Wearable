# 📊 Police Data Hub: System Capacity & Infrastructure Plan (5,000 Users)

This document outlines the hardware, networking, and storage requirements to scale the Police Data Hub from a development prototype to a high-load production system supporting **1,100 - 5,000 Concurrent Officers** and **50-75 Real-time Dashboards** with **ML-based Anomaly Detection**.

---

## 🏗️ 1. Hardware Specifications (Physical Server)

To handle 5,000 simultaneous connections and real-time processing, the server machine must meet these professional benchmarks:

| Component | specification | Purpose |
| :--- | :--- | :--- |
| **CPU** | 32-Core Enterprise (e.g., AMD EPYC or Ryzen 9 7950X) | Multi-threaded processing for thousands of incoming packets and ML inference. |
| **RAM** | 64GB - 128GB DDR5 | Crucial for **Redis (Memurai)** to store 5,000 active state objects in-memory for instant dashboard updates. |
| **OS Drive** | 2TB NVMe Gen4 SSD (7,000MB/s+) | Required for SQLite **WAL (Write-Ahead Logging)** to handle high-frequency database commits without lagging. |
| **Data Drive** | 10TB - 20TB Enterprise HDD (7200 RPM) | Deep archive for long-term CSV logging and monthly database backups. |
| **GPU** | NVIDIA RTX 3060 (12GB VRAM+) | Accelerates ML Anomaly Detection models (Optional but recommended). |

---

## 📡 2. Networking & Traffic

| Metric | Requirement | Target |
| :--- | :--- | :--- |
| **Bandwidth** | 1 Gbps Dedicated Fiber | To prevent packet drop when 5,000 phones hit the API simultaneously. |
| **IP Address** | Dedicated Static Public IP | Essential for 24/7 direct connectivity (Replacing Ngrok). |
| **Firewall** | Hardware Firewall (Optional) | To protect against DDoS and unauthorized login attempts to the DB. |

---

## 💾 3. Storage Projection (Data Growth)

Calculated based on 5,000 officers sending data every 10 seconds (batch mode) during 8-hour shifts.

### A. Database Storage (SQLite)
*Index-optimized reading for Dashboards.*
*   **Daily**: ~8.5 GB
*   **Monthly**: ~255 GB
*   **Yearly**: **~3.1 TB**

### B. CSV Archive Storage
*Raw backup logs for forensic/legal verification.*
*   **Daily**: ~12 GB
*   **Monthly**: ~360 GB
*   **Yearly**: **~4.3 TB**

### C. Total Infrastructure Footprint
*Estimated combined storage needed per year: **~7.5 TB to 10 TB**.*

---

## 🧠 4. ML Model Integration (Anomaly Detection)

For processing vitals (Heart Rate, SpO2) at scale, the following "Side-Car" architecture is planned:

1.  **Framework**: TensorFlow Lite or Scikit-Learn (Python-based service).
2.  **Inference Logic**:
    *   **Phase 1**: Rule-based screening in the Node.js server (Immediate).
    *   **Phase 2**: Machine Learning deep analysis (Batch/Background).
    *   **Phase 3**: Predictive alerting for Stress levels or Medical Fatigue.
3.  **Resource Impact**: ML will consume ~30% of CPU/GPU; therefore, 32GB+ RAM is non-negotiable.

---

## 🛠️ 5. Scalability Configurations

To reach 1,100+ concurrent users on a single machine, these OS-level optimizations are required:
1.  **Redis (Memurai)**: Must be used for the `active_duty` store to offload the Database.
2.  **Max Sockets**: Increase Windows `TcpNumTableSlots` in the Registry to allow 5,000+ simultaneous TCP handsakes.
3.  **Retention Policy**: Automatically migrate SQLite data older than 60 days to the CSV Archive to keep the Dashboard fast.

---
*Document Version: 1.0.0*
*Target Deployment: Dedicated Windows 11 / Server 2022 Machine*
