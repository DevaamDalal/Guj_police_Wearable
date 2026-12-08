import React, { useEffect, useState } from 'react';
import { View, Text, Button, StyleSheet, FlatList, TextInput, Dimensions } from 'react-native';
import { LineChart } from 'react-native-chart-kit';
import BLEManager from '../../src/ble/BLEManager';
import SyncManager from '../../src/sync/SyncManager';
import AsyncStorage from '@react-native-async-storage/async-storage';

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
      // load persisted server URL if available
      try {
        const s = await AsyncStorage.getItem('syncServerUrl');
        if (s) setServerUrl(s);
      } catch (e) {}
    })();
    return () => { mounted = false; };
  }, [id]);

  const doSync = async () => {
    const res = await SyncManager.syncAll(serverUrl);
    const ql = await SyncManager.queueLength();
    setQueueLen(ql);
    alert('Sync result: ' + JSON.stringify(res));
  };

  // persist server URL when changed
  useEffect(() => {
    AsyncStorage.setItem('syncServerUrl', serverUrl).catch(() => {});
  }, [serverUrl]);

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>{name}</Text>
      <Text style={styles.meta}>{id}</Text>
      <View style={styles.card}>
        <Text style={styles.label}>Last reading:</Text>
        <Text>{last ? JSON.stringify(last) : 'No data yet'}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Heart rate (latest)</Text>
        {readings && readings.length > 0 ? (
          <LineChart
            data={{
              labels: readings.slice(0, 20).reverse().map(() => ''),
              datasets: [{ data: readings.slice(0, 20).reverse().map(r => r.hr || 0) }]
            }}
            width={Math.min(Dimensions.get('window').width - 48, 600)}
            height={160}
            yAxisSuffix=" bpm"
            chartConfig={{
              backgroundGradientFrom: '#fff',
              backgroundGradientTo: '#fff',
              decimalPlaces: 0,
              color: (opacity = 1) => `rgba(0,122,255, ${opacity})`,
              labelColor: () => '#666',
              style: { borderRadius: 8 },
              propsForDots: { r: '3', strokeWidth: '1', stroke: '#007AFF' }
            }}
            bezier
            style={{ borderRadius: 8 }}
          />
        ) : (
          <Text>No HR data to chart</Text>
        )}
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
  label: { fontWeight: '600', marginBottom: 6 },
  input: { borderWidth: 1, borderColor: '#ccc', padding: 8, borderRadius: 6 }
});
