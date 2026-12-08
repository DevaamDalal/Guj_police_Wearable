import React, { useState, useEffect } from 'react';
import { View, Text, Button, StyleSheet, TextInput, FlatList } from 'react-native';
import BLEManager from '../ble/BLEManager';
import SyncManager from '../sync/SyncManager';

function randomReading(deviceId) {
  const hr = Math.floor(60 + Math.random() * 60);
  const spo2 = Math.floor(94 + Math.random() * 6);
  return { deviceId, hr, spo2, ts: Date.now() };
}

export default function Simulator() {
  const [deviceId, setDeviceId] = useState('heart-sim-01');
  const [count, setCount] = useState('5');
  const [queued, setQueued] = useState(0);
  const [stored, setStored] = useState(0);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const q = await SyncManager.queueLength();
      const r = await BLEManager.getReadings(deviceId);
      if (mounted) { setQueued(q); setStored(r.length); }
    })();
    return () => { mounted = false; };
  }, [deviceId]);

  const generate = async () => {
    const n = parseInt(count) || 1;
    for (let i = 0; i < n; i++) {
      const reading = randomReading(deviceId);
      await BLEManager.persistReading(deviceId, reading);
      await SyncManager.queueReading(deviceId, reading);
    }
    const q = await SyncManager.queueLength();
    const r = await BLEManager.getReadings(deviceId);
    setQueued(q); setStored(r.length);
  };

  const doSync = async () => {
    const res = await SyncManager.syncAll('http://10.0.2.2:3000/sync');
    const q = await SyncManager.queueLength();
    setQueued(q);
    alert('Sync result: ' + JSON.stringify(res));
  };

  return (
    <View style={styles.container}>
      <Text style={styles.h}>Simulator</Text>
      <Text>Device ID:</Text>
      <TextInput value={deviceId} onChangeText={setDeviceId} style={styles.input} />
      <Text>Generate count:</Text>
      <TextInput value={count} onChangeText={setCount} keyboardType="numeric" style={styles.input} />
      <View style={{ marginVertical: 8 }}>
        <Button title="Generate Readings" onPress={generate} />
      </View>
      <View style={{ marginVertical: 8 }}>
        <Button title="Sync Queue to Server" onPress={doSync} />
      </View>
      <Text style={{ marginTop: 12 }}>Queued readings: {queued}</Text>
      <Text>Stored readings for {deviceId}: {stored}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex:1, padding:12 },
  h: { fontSize:18, fontWeight:'700', marginBottom:8 },
  input: { borderWidth:1, borderColor:'#ccc', padding:8, borderRadius:6, marginBottom:8 }
});
