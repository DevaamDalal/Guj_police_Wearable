import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, Button } from 'react-native';
import BLEManager from '../../src/ble/BLEManager';
import BackgroundSync from '../sync/BackgroundSync';
import SyncManager from '../sync/SyncManager';

export default function DeviceList({ navigation }) {
  const [devices, setDevices] = useState([]);
  const [scanning, setScanning] = useState(false);

  useEffect(() => {
    return () => BLEManager.stopScan();
  }, []);

  const start = async () => {
    setScanning(true);
    BLEManager.startScan((device) => {
      setDevices((prev) => {
        const map = new Map(prev.map(d => [d.id, d]));
        map.set(device.id, device);
        return Array.from(map.values()).sort((a,b)=>b.lastSeen-a.lastSeen);
      });
    });
  };

  const stop = () => { BLEManager.stopScan(); setScanning(false); };

  return (
    <View style={styles.container}>
      <View style={styles.controls}>
        <Button title={scanning ? 'Stop' : 'Scan'} onPress={scanning ? stop : start} />
        <View style={{ height: 8 }} />
        <Button title="Trigger Background Sync" onPress={async () => {
          const res = await BackgroundSync.runOnce();
          const dead = await SyncManager.deadCount();
          alert('Background run result: ' + JSON.stringify(res) + '\nDead items: ' + dead);
        }} />
        <View style={{ height: 8 }} />
        <Button title="Clear Dead Queue" color="#b00" onPress={async () => { await SyncManager.clearDead(); alert('Cleared dead queue'); }} />
      </View>
      <FlatList
        data={devices}
        keyExtractor={item => item.id}
        renderItem={({item}) => (
          <TouchableOpacity style={styles.item} onPress={() => navigation.navigate('Device', { id: item.id, name: item.name })}>
            <Text style={styles.title}>{item.name}</Text>
            <Text style={styles.meta}>{item.id}</Text>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 12 },
  controls: { marginBottom: 8 },
  item: { padding: 12, borderBottomWidth: 1, borderColor: '#eee' },
  title: { fontSize: 16, fontWeight: '600' },
  meta: { fontSize: 12, color: '#666' }
});
