# System Capacity & Load Specifications
**Project: Police Data Hub | Scaled Mission Support**
**Threshold: 1100+ Concurrent Officers**

---

## 1. Data Throughput (Ingestion)
This section calculates the network and processing load for the baseline requirement of 1100 simultaneous users.

| Metric | Calculation | Result |
| :--- | :--- | :--- |
| **Sampling Frequency** | 1 Sample / Second (1 Hz) | -- |
| **Batch Interval** | 60 Seconds (1 Minute) | -- |
| **Payload Size (per user)** | ~3.3 KB / Minute | Includes Metadata + 60 Vitals points |
| **Total Bandwidth (Ingestion)** | 1100 Users × 3.3 KB | **~3.6 MB / Minute** (60 KB/s) |
| **Total PPS (Packets Per Sec)** | 1100 / 60 | **~18.3 Requests / Second** |

> **Note**: While 18.3 req/s seems low, each request contains **60 database inserts**, meaning the backend handles **1,100 inserts per second**.

---

## 2. Storage Requirements (Disk Space)
Calculated based on an average 8-hour police shift with 1100 active officers.

### A. CSV Logs (Shift Archive)
*   **Per User (8 Hours)**: ~1.6 MB
*   **Total Fleet (1100 Users/Day)**: **~1.76 GB / Day**

### B. SQLite Database (Live/Recent Data)
*   **Table**: `sensor_readings`
*   **Row Size**: ~120 Bytes (Binary optimized)
*   **Total Rows/Shift**: 31.6 Million Rows (1100 Users × 3600s × 8h)
*   **Database Growth**: **~3.8 GB / Day**

**Total Daily Storage Provision: ~6 GB / Day** (Retention policy recommended for 7 days).

---

## 3. Computational Load (Server CPU/RAM)
Architecture: **Node.js Cluster Mode (Multi-Worker)**

### A. CPU Scaling
*   **Master Process**: 5-10% CPU (Orchestration & IPC Sync).
*   **Worker Processes**: Distributed load across `N` cores. 1100 users equate to approx. **200-300 concurrent sockets** per core on a Quad-Core system.
*   **Serialization Overhead**: GPS Geo-coding and CSV stream flushing.

### B. Memory (RAM) Allocation
*   **Live Status Map**: ~500 Bytes / User = **~0.6 MB** (Global RAM).
*   **Open File Descriptors**: 1100 WriteStreams = **~11 MB Buffer RAM**.
*   **V8/Node process overhead**: ~150MB per worker.
*   **Total RAM Footprint**: **~1 GB - 2 GB** Base usage for 1100 users.

---

## 4. Database Optimization Specs
To handle **1,100 inserts/second** in a single SQLite file, the following production parameters are enforced:

1.  **WAL Mode**: Enable `PRAGMA journal_mode = WAL` to prevent Read/Write blocking.
2.  **Transaction Batching**: Vitals are wrapped in `BEGIN TRANSACTION` / `COMMIT`.
3.  **Synchronous Normal**: `PRAGMA synchronous = NORMAL` to reduce disk wait.
4.  **IPC Centralization**: Live Monitoring data is synced via Master-Worker message passing to avoid redundant DB queries for the Dashboard.

---

## 5. Capacity Safe-Limits
*   **Tested Limit**: 1100 Concurrent Connections.
*   **Burst Limit**: 1500 Connections (30% overhead).
*   **Hard Limit**: ~2000 (Limited by OS File Descriptor limits `ulimit -n`).

---
*Generated: 2026-02-12*
*System Status: Scaled Performance Mode Active*
