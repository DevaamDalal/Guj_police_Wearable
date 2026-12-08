import AsyncStorage from '@react-native-async-storage/async-storage';

const QUEUE_KEY = 'syncQueue:v2';
const DEAD_KEY = 'syncDead:v1';

const DEFAULT_MAX_ATTEMPTS = 5;

const SyncManager = {
  // queue a reading for later sync; attaches timestamp and attempts
  async queueReading(deviceId, reading) {
    try {
      const raw = await AsyncStorage.getItem(QUEUE_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      const item = { deviceId, reading, ts: Date.now(), attempts: 0 };
      arr.push(item);
      // prevent runaway queue
      const trimmed = arr.slice(-2000);
      await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(trimmed));
    } catch (e) { console.warn('queueReading error', e); }
  },

  // attempt to send queued readings to serverUrl (POST). Implements in-call retries and moves repeatedly-failing items to dead-letter store.
  async syncAll(serverUrl, options = {}) {
    const retries = options.retries || 2;
    const retryDelay = options.retryDelay || 1000;
    const maxAttempts = options.maxAttempts || DEFAULT_MAX_ATTEMPTS;

    try {
      const raw = await AsyncStorage.getItem(QUEUE_KEY);
      let arr = raw ? JSON.parse(raw) : [];
      if (!arr.length) return { ok: true, synced: 0 };

      // try immediate retries for transient errors
      for (let attempt = 0; attempt <= retries; attempt++) {
        try {
          const res = await fetch(serverUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
            body: JSON.stringify(arr)
          });

          if (res.ok) {
            await AsyncStorage.removeItem(QUEUE_KEY);
            return { ok: true, synced: arr.length };
          } else {
            // non-OK response, don't retry infinitely
            console.warn('syncAll non-ok status', res.status);
            break;
          }
        } catch (err) {
          if (attempt < retries) {
            await new Promise(r => setTimeout(r, retryDelay * Math.pow(2, attempt)));
            continue;
          }
          // final failure: fall through to mark attempts
        }
      }

      // failed to sync: increment attempts and move stale items to dead-letter
      const deadRaw = await AsyncStorage.getItem(DEAD_KEY);
      const dead = deadRaw ? JSON.parse(deadRaw) : [];
      const remaining = [];
      for (const it of arr) {
        const copy = { ...it, attempts: (it.attempts || 0) + 1, lastErrorTs: Date.now() };
        if (copy.attempts >= maxAttempts) {
          dead.push(copy);
        } else {
          remaining.push(copy);
        }
      }
      await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(remaining));
      await AsyncStorage.setItem(DEAD_KEY, JSON.stringify(dead.slice(-5000)));
      return { ok: false, synced: 0, remaining: remaining.length, dead: dead.length };
    } catch (e) {
      return { ok: false, error: String(e) };
    }
  },

  // peek queue length
  async queueLength() {
    try {
      const raw = await AsyncStorage.getItem(QUEUE_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return arr.length;
    } catch (e) { return 0; }
  },

  async deadCount() {
    try {
      const raw = await AsyncStorage.getItem(DEAD_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return arr.length;
    } catch (e) { return 0; }
  },

  async clearDead() {
    try { await AsyncStorage.removeItem(DEAD_KEY); } catch (e) {}
  }
};

let _autoSyncTimer = null;

function startAutoSync(serverUrl, intervalMs = 60000) {
  stopAutoSync();
  if (!serverUrl) return;
  _autoSyncTimer = setInterval(async () => {
    try {
      await SyncManager.syncAll(serverUrl);
    } catch (e) {
      console.warn('autoSync error', e?.message || e);
    }
  }, intervalMs);
}

function stopAutoSync() {
  if (_autoSyncTimer) {
    clearInterval(_autoSyncTimer);
    _autoSyncTimer = null;
  }
}

export default {
  ...SyncManager,
  startAutoSync,
  stopAutoSync,
  _getQueueLength: SyncManager.queueLength
};
