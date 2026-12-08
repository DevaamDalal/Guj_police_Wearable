import BackgroundFetch from 'react-native-background-fetch';
import SyncManager from './SyncManager';
import AsyncStorage from '@react-native-async-storage/async-storage';

const DEFAULT_SERVER = 'http://10.0.2.2:3000/sync';

async function resolveServerUrl() {
  try {
    const s = await AsyncStorage.getItem('syncServerUrl');
    return s || DEFAULT_SERVER;
  } catch (e) { return DEFAULT_SERVER; }
}

async function onFetch(taskId) {
  try {
    const server = await resolveServerUrl();
    await SyncManager.syncAll(server);
  } catch (e) {
    console.warn('BackgroundSync:onFetch error', e?.message || e);
  }
  BackgroundFetch.finish(taskId);
}

function onTimeout(taskId) {
  BackgroundFetch.finish(taskId);
}

export default {
  async configure(opts = {}) {
    const cfg = {
      minimumFetchInterval: opts.minimumFetchInterval || 15, // minutes
      stopOnTerminate: opts.stopOnTerminate === undefined ? false : opts.stopOnTerminate,
      startOnBoot: opts.startOnBoot === undefined ? true : opts.startOnBoot,
      enableHeadless: true,
      requiredNetworkType: BackgroundFetch.NETWORK_TYPE_ANY
    };

    try {
      await BackgroundFetch.configure(cfg, onFetch, onTimeout);
      const status = await BackgroundFetch.status();
      console.log('BackgroundFetch configured, status=', status);
    } catch (e) {
      console.warn('BackgroundFetch configure failed', e?.message || e);
    }
  },

  // register a headless task for Android
  registerHeadless() {
    BackgroundFetch.registerHeadlessTask(async (event) => {
      const taskId = event.taskId || event; // event may be just id
      try {
        const server = await resolveServerUrl();
        await SyncManager.syncAll(server);
      } catch (e) {
        console.warn('BackgroundSync headless error', e?.message || e);
      }
      BackgroundFetch.finish(taskId);
    });
  },

  // run a one-off sync now using persisted server URL
  async runOnce() {
    const server = await resolveServerUrl();
    return SyncManager.syncAll(server);
  }
};
