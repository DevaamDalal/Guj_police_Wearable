import { BleManager } from 'react-native-ble-plx';
import { Platform, PermissionsAndroid } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import SyncManager from '../../src/sync/SyncManager';

class BLEManagerSingleton {
  constructor() {
    this.manager = new BleManager();
    this.devices = new Map();
    this.parsers = []; // { match: fn(deviceId) -> bool, parse: fn(bytes)->obj }
  }

  async ensurePermissions() {
    if (Platform.OS === 'android') {
      const granted = await PermissionsAndroid.requestMultiple([
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
        PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
      ]).catch(() => ({ }));
      return granted;
    }
    return true;
  }

  // Register a parser for devices matching `match`.
  // match: (deviceId) => boolean
  // parse: (bytes: Uint8Array) => object
  registerParser(match, parse) {
    this.parsers.push({ match, parse });
  }

  findParser(deviceId) {
    for (const p of this.parsers) if (p.match(deviceId)) return p.parse;
    return null;
  }

  // Start scanning and call `onDevice` for discovered devices
  async startScan(onDevice) {
    await this.ensurePermissions();
    this.manager.startDeviceScan(null, { scanMode: 'LowLatency' }, (error, device) => {
      if (error) return;
      if (!device) return;
      const id = device.id;
      const now = Date.now();
      const entry = { id, name: device.name || device.localName || 'Unknown', raw: device, lastSeen: now };
      this.devices.set(id, entry);
      onDevice && onDevice(entry);
    });
  }

  stopScan() {
    try { this.manager.stopDeviceScan(); } catch (e) {}
  }

  // connect and monitor a device's characteristic
  async connectAndMonitor(deviceId, serviceUUID, charUUID, onData) {
    try {
      const device = await this.manager.connectToDevice(deviceId);
      await device.discoverAllServicesAndCharacteristics();
      const sub = device.monitorCharacteristicForService(serviceUUID, charUUID, async (err, characteristic) => {
        if (err) return;
        const raw = characteristic.value; // base64
        const bytes = this.base64ToBytes(raw);
        const parser = this.findParser(deviceId);
        let parsed = null;
        if (parser) parsed = parser(bytes);
        else parsed = { deviceId, rawHex: Array.from(bytes).map(b => b.toString(16).padStart(2,'0')).join(''), ts: Date.now() };

        parsed = { ...parsed, deviceId, ts: Date.now() };
        onData && onData(parsed);

        // persist locally and queue for sync
        await this.persistReading(deviceId, parsed);
        await SyncManager.queueReading(deviceId, parsed);
      });
      return sub;
    } catch (e) {
      throw e;
    }
  }

  // Basic base64 to bytes helper
  base64ToBytes(b64) {
    if (!b64) return new Uint8Array();
    if (typeof atob === 'function') {
      const bin = atob(b64);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      return arr;
    }
    if (typeof Buffer !== 'undefined') {
      return Uint8Array.from(Buffer.from(b64, 'base64'));
    }
    return new Uint8Array();
  }

  // Append reading to AsyncStorage under key `readings:<deviceId>`
  async persistReading(deviceId, reading) {
    try {
      const key = `readings:${deviceId}`;
      const raw = await AsyncStorage.getItem(key);
      const arr = raw ? JSON.parse(raw) : [];
      arr.push(reading);
      // keep last 500 for safety
      const trimmed = arr.slice(-500);
      await AsyncStorage.setItem(key, JSON.stringify(trimmed));
    } catch (e) {
      // ignore storage errors for now
    }
  }

  // Read stored readings for a device
  async getReadings(deviceId) {
    try {
      const key = `readings:${deviceId}`;
      const raw = await AsyncStorage.getItem(key);
      return raw ? JSON.parse(raw) : [];
    } catch (e) { return []; }
  }

}

const BLEManager = new BLEManagerSingleton();

// Example: register a default parser for device ids starting with "heart-"
BLEManager.registerParser(
  (id) => id && id.startsWith('heart-'),
  (bytes) => {
    // assume [hr (1), spo2 (1), status (1)]
    const hr = bytes.length >= 1 ? bytes[0] : null;
    const spo2 = bytes.length >= 2 ? bytes[1] : null;
    const status = bytes.length >= 3 ? bytes[2] : null;
    return { hr, spo2, status };
  }
);

export default BLEManager;
