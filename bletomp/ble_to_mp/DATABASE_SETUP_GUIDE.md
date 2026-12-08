# 🗄️ Database Setup & Migration Guide

This guide explains how to install, manage, and move the Police Data Hub database to a new server or machine.

---

## 🏗️ 1. Software to Download
To run and manage the database on a new machine, you need these **three** items:

### A. Redis (Memurai for Windows)
*   **What it does**: Stores "Live" officer states and high-speed temporary data.
*   **Download**: [https://www.memurai.com/get-memurai](https://www.memurai.com/get-memurai)
*   **Installation**: Choose the "Developer" or "Free" version. Ensure you check **"Add to Path"** and **"Run as a Windows Service"**.

### B. DB Browser for SQLite (Management Tool)
*   **What it does**: Allows you to open, edit, and export your `snp_database.db` file just like Excel.
*   **Download**: [https://sqlitebrowser.org/dl/](https://sqlitebrowser.org/dl/)
*   **Usage**: Use this on the server to manually fix member entries or export logs to CSV.

### C. Node.js (Runtime)
*   **What it does**: The server code uses the `sqlite3` driver to talk to the database.
*   **Download**: [https://nodejs.org/](https://nodejs.org/) (LTS Version).

---

## 📂 2. How to Transfer Data to another Machine

Since the database is a **single file**, migration is very simple.

### Step 1: Stop the Server
On the old machine, stop the process to ensure no data is being written:
```powershell
pm2 stop police-hub
```

### Step 2: Copy the Files
Copy these files from the `server/` folder to your USB drive or Cloud:
1.  `snp_database.db` (The core database)
2.  `logs/` folder (The CSV backup files)
3.  `members.json` (The legacy member list, if still used)

### Step 3: Paste on New Machine
Paste them into the same `server/` folder on the new machine.

### Step 4: Verification
Open **DB Browser for SQLite**, click **"Open Database"**, and select `snp_database.db`. If you see tables like `members` and `sensor_readings`, the transfer was successful.

---

## 🛠️ 3. Initialization on a Fresh Machine
If you want to start a **clean** server without old data:
1.  Delete the `snp_database.db` file.
2.  Run the server: `node tcp_server.js`.
3.  The server will automatically create a brand new, empty database with all the correct tables and indexes.

---

## 🛡️ 4. Maintenance & Backups
*   **Daily Backup**: Simply copy the `snp_database.db` file to a different drive once a day.
*   **WAL Mode**: The server is already configured to use **Write-Ahead-Logging (WAL)**. This creates a small `-wal` and `-shm` file next to your database. **Do not delete these** while the server is running; they contain the latest un-saved data.

---
*Created for: Police Data Hub Production Deployment*
