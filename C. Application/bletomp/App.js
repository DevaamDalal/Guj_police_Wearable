import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import DeviceList from './src/screens/DeviceList';
import DeviceDetail from './src/screens/DeviceDetail';

const Stack = createNativeStackNavigator();

export default function App() {
  return (
    <NavigationContainer>
      <Stack.Navigator>
        <Stack.Screen name="Devices" component={DeviceList} />
        <Stack.Screen name="Device" component={DeviceDetail} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
