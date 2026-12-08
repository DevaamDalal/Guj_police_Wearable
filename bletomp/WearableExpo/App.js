import React, { useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import DeviceList from './src/screens/DeviceList';
import DeviceDetail from './src/screens/DeviceDetail';
import Simulator from './src/screens/Simulator';
import SyncManager from './src/sync/SyncManager';
import BackgroundSync from './src/sync/BackgroundSync';

const Stack = createNativeStackNavigator();

export default function App() {
  useEffect(() => {
    // default auto-sync to local dev server reachable from Android emulator
    const serverUrl = 'http://10.0.2.2:3000/sync';
    SyncManager.startAutoSync(serverUrl, 60_000); // sync every 60s
    // configure periodic background fetch and headless handling
    BackgroundSync.configure({ minimumFetchInterval: 15, stopOnTerminate: false, startOnBoot: true });
    BackgroundSync.registerHeadless();
    return () => {
      SyncManager.stopAutoSync();
    };
  }, []);

  return (
    <NavigationContainer>
      <Stack.Navigator>
        <Stack.Screen name="Devices" component={DeviceList} />
        <Stack.Screen name="Device" component={DeviceDetail} />
        <Stack.Screen name="Simulator" component={Simulator} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
