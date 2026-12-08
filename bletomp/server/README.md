# BLE Sync Server (example)

This tiny Express server accepts POSTs at `/sync` and responds with a JSON acknowledgement. It's useful for local testing with the mobile app's `SyncManager`.

Quick start

```bash
cd server
npm install
npm start
```

From an Android emulator use `http://10.0.2.2:3000/sync` as the server URL in the mobile app. From iOS simulator use `http://localhost:3000/sync`.
