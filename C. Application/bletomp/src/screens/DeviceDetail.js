import React, { useEffect, useState } from 'react';
import { View, Text, Button, StyleSheet, FlatList, TextInput } from 'react-native';
import BLEManager from '../ble/BLEManager';
import SyncManager from '../sync/SyncManager';

export default function DeviceDetail({ route }) {
  const { id, name } = route.params;
  const [last, setLast] = useState(null);
  const [sub, setSub] = useState(null);
  const [readings, setReadings] = useState([]);
  const [serverUrl, setServerUrl] = useState('http://10.0.2.2:3000/sync');
  const [queueLen, setQueueLen] = useState(0);

  useEffect(() => {
    // Example: user should set the service/char UUIDs for their device here
    const SERVICE_UUID = '0000180d-0000-1000-8000-00805f9b34fb';
    const CHAR_UUID = '00002a37-0000-1000-8000-00805f9b34fb';

    let subscription;
    BLEManager.connectAndMonitor(id, SERVICE_UUID, CHAR_UUID, (data) => {
      setLast(data);
    }).then(sub => { subscription = sub; setSub(sub); }).catch(() => {});

    return () => {
      try { subscription && subscription.remove(); } catch (e) {}
    };
  }, [id]);

  useEffect(() => {
    // load stored readings
    let mounted = true;
    (async () => {
      const list = await BLEManager.getReadings(id);
      if (mounted) setReadings(list.reverse());
      const ql = await SyncManager.queueLength();
      if (mounted) setQueueLen(ql);
    })();
    return () => { mounted = false; };
  }, [id]);

  const doSync = async () => {
    const res = await SyncManager.syncAll(serverUrl);
    const ql = await SyncManager.queueLength();
    setQueueLen(ql);
    alert('Sync result: ' + JSON.stringify(res));
  };

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>{name}</Text>
      <Text style={styles.meta}>{id}</Text>
      <View style={styles.card}>
        <Text style={styles.label}>Last reading:</Text>
        <Text>{last ? JSON.stringify(last) : 'No data yet'}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Stored readings (latest first):</Text>
        <FlatList
          data={readings}
          keyExtractor={(item, idx) => String(idx)}
          style={{ maxHeight: 200 }}
          renderItem={({item}) => (
            <View style={{ paddingVertical: 6 }}>
              <Text>{new Date(item.ts).toLocaleString()} — {item.hr ? `HR: ${item.hr}` : ''} {item.spo2 ? `SpO2: ${item.spo2}` : ''}</Text>
            </View>
          )}
        />
      </View>

      <View style={{ marginBottom: 12 }}>
        <Text style={{ marginBottom: 6 }}>Server URL for sync:</Text>
        <TextInput value={serverUrl} onChangeText={setServerUrl} style={styles.input} />
        <Text style={{ marginTop: 6 }}>Queued readings: {queueLen}</Text>
        <Button title="Sync Now" onPress={doSync} />
      </View>

      <Button title="Disconnect" onPress={() => { try { sub && sub.remove(); } catch(e){} }} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex:1, padding: 12 },
  heading: { fontSize: 18, fontWeight: '700' },
  meta: { fontSize: 12, color: '#666', marginBottom: 12 },
  card: { padding: 12, borderWidth: 1, borderColor: '#ddd', borderRadius: 6, marginBottom: 12 },
  label: { fontWeight: '600', marginBottom: 6 }
});
