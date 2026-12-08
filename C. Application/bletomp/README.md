# Wearable BLE App (minimal scaffold)

This scaffold is a minimal React Native project to receive data from wearable devices via Bluetooth Low Energy (BLE). Each device reports sensor data (heartbeat, etc.) and includes a unique device id; the app maps parsing logic per device id.

Quick start

1. Install dependencies:

```bash
npm install
# or yarn
```

2. Install native dependencies for `react-native-ble-plx` per its docs (Android/iOS setup required).

3. Run on Android:

```bash
npm run android
```

Notes
- The scaffold includes `src/ble/BLEManager.js` with a parsing hook per-device-id and persistence into `AsyncStorage`.
- A simple `src/sync/SyncManager.js` queues readings and can POST them to a backend. Configure your server URL and call `SyncManager.syncAll(url)`.

Server example:
- A minimal example server is included in `server/` that accepts POST `/sync` and returns an acknowledgement. See `server/README.md` for run instructions.

Notes on base64 decoding:
- Characteristic payloads are provided as base64 strings. `BLEManager` decodes using `atob` if present or `Buffer` if available. If you see decode errors on your platform, install a base64 polyfill or the `buffer` package.
