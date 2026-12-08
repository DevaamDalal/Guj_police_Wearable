export interface Subdistrict {
  id: string;
  name: string;
  districtId: string;
  personnel: number;
  devices: number;
  alerts: number;
  onlineRate: number;
}

export interface District {
  id: string;
  name: string;
  personnel: number;
  devices: number;
  alerts: number;
  onlineRate: number;
  subdistricts: Subdistrict[];
}

export const DISTRICTS: District[] = [
  {
    id: 'd1', name: 'Mandvi', personnel: 178, devices: 162, alerts: 5, onlineRate: 91,
    subdistricts: [
      { id: 's1-1', name: 'Tadkeshvar', districtId: 'd1', personnel: 42, devices: 38, alerts: 1, onlineRate: 90 },
      { id: 's1-2', name: 'Umarpada', districtId: 'd1', personnel: 48, devices: 44, alerts: 2, onlineRate: 92 },
      { id: 's1-3', name: 'Junkhvav', districtId: 'd1', personnel: 38, devices: 35, alerts: 1, onlineRate: 89 },
      { id: 's1-4', name: 'Mandvi', districtId: 'd1', personnel: 50, devices: 45, alerts: 1, onlineRate: 93 },
    ],
  },
  {
    id: 'd2', name: 'Mangrol', personnel: 156, devices: 142, alerts: 4, onlineRate: 91,
    subdistricts: [
      { id: 's2-1', name: 'Mangrol', districtId: 'd2', personnel: 40, devices: 36, alerts: 1, onlineRate: 90 },
      { id: 's2-2', name: 'Kosamba', districtId: 'd2', personnel: 38, devices: 35, alerts: 1, onlineRate: 92 },
      { id: 's2-3', name: 'Palod', districtId: 'd2', personnel: 35, devices: 32, alerts: 1, onlineRate: 91 },
      { id: 's2-4', name: 'Kim', districtId: 'd2', personnel: 43, devices: 39, alerts: 1, onlineRate: 90 },
    ],
  },
  {
    id: 'd3', name: 'Kamrej', personnel: 198, devices: 182, alerts: 7, onlineRate: 92,
    subdistricts: [
      { id: 's3-1', name: 'Kamrej', districtId: 'd3', personnel: 72, devices: 66, alerts: 3, onlineRate: 92 },
      { id: 's3-2', name: 'Olpad', districtId: 'd3', personnel: 65, devices: 60, alerts: 2, onlineRate: 92 },
      { id: 's3-3', name: 'Kadodara', districtId: 'd3', personnel: 61, devices: 56, alerts: 2, onlineRate: 91 },
    ],
  },
  {
    id: 'd4', name: 'Bardoli', personnel: 262, devices: 241, alerts: 6, onlineRate: 92,
    subdistricts: [
      { id: 's4-1', name: 'Bardoli Town', districtId: 'd4', personnel: 52, devices: 48, alerts: 1, onlineRate: 92 },
      { id: 's4-2', name: 'Palsana', districtId: 'd4', personnel: 45, devices: 41, alerts: 1, onlineRate: 91 },
      { id: 's4-3', name: 'Bardoli Rural', districtId: 'd4', personnel: 40, devices: 37, alerts: 1, onlineRate: 93 },
      { id: 's4-4', name: 'Mahuva', districtId: 'd4', personnel: 38, devices: 35, alerts: 1, onlineRate: 92 },
      { id: 's4-5', name: 'Anaval', districtId: 'd4', personnel: 42, devices: 39, alerts: 1, onlineRate: 91 },
      { id: 's4-6', name: 'Madhi', districtId: 'd4', personnel: 45, devices: 41, alerts: 1, onlineRate: 93 },
    ],
  },
];

export const getAllSubdistricts = () => DISTRICTS.flatMap(d => d.subdistricts);

export const getDistrictById = (id: string) => DISTRICTS.find(d => d.id === id);
export const getSubdistrictById = (id: string) => getAllSubdistricts().find(s => s.id === id);

export const KPI_DATA = {
  totalPersonnel: DISTRICTS.reduce((s, d) => s + d.personnel, 0),
  activeDevices: DISTRICTS.reduce((s, d) => s + d.devices, 0),
  activeAlerts: DISTRICTS.reduce((s, d) => s + d.alerts, 0),
  riskIndex: 12.4,
  onlineRate: 91.6,
  avgHeartRate: 76,
  avgSpO2: 97.2,
  avgSteps: 8420,
};

export const RECENT_ALERTS = [
  { id: 'a1', type: 'critical' as const, message: 'Abnormal heart rate detected — Officer #4521', time: '2 min ago', district: 'Kamrej' },
  { id: 'a2', type: 'warning' as const, message: 'Device battery critical — Device WB-0892', time: '8 min ago', district: 'Olpad' },
  { id: 'a3', type: 'warning' as const, message: 'SpO2 below threshold — Officer #3187', time: '12 min ago', district: 'Bardoli' },
  { id: 'a4', type: 'info' as const, message: 'Device offline — WB-1204 reconnecting', time: '15 min ago', district: 'Mandvi' },
  { id: 'a5', type: 'critical' as const, message: 'High stress index — Officer #2891', time: '22 min ago', district: 'Kamrej' },
];

export const PERSONNEL_LIST = [
  { id: 'p1', name: 'Officer #4521', badge: '4521', district: 'Kamrej', subdistrict: 'Kamrej', status: 'online', heartRate: 112, spO2: 94, battery: 45, deviceId: 'WB-0891', macAddress: '00:1A:2B:3C:4D:5E', batV: 3.8, accelX: 0.1, accelY: 0.2, accelZ: 9.8, gyroX: 0.01, gyroY: -0.02, gyroZ: 0.00, magX: 45.0, magY: 10.0, magZ: -20.0, latitude: 25.143, longitude: 99.814, altitude: 113.0 },
  { id: 'p2', name: 'Officer #3187', badge: '3187', district: 'Bardoli', subdistrict: 'Bardoli Town', status: 'online', heartRate: 78, spO2: 91, battery: 72, deviceId: 'WB-1102', macAddress: 'AA:BB:CC:DD:EE:FF', batV: 4.0, accelX: 0.0, accelY: 0.0, accelZ: 9.8, gyroX: 0.0, gyroY: 0.0, gyroZ: 0.0, magX: 40.0, magY: 15.0, magZ: -25.0 },
  { id: 'p3', name: 'Officer #2891', badge: '2891', district: 'Kamrej', subdistrict: 'Kadodara', status: 'online', heartRate: 98, spO2: 96, battery: 33, deviceId: 'WB-0756', macAddress: '11:22:33:44:55:66', batV: 3.6, accelX: -0.5, accelY: 0.1, accelZ: 9.7, gyroX: 1.2, gyroY: 0.3, gyroZ: -0.1, magX: 35.0, magY: 20.0, magZ: -10.0 },
  { id: 'p4', name: 'Officer #5102', badge: '5102', district: 'Kamrej', subdistrict: 'Olpad', status: 'offline', heartRate: 0, spO2: 0, battery: 0, deviceId: 'WB-1204' },
  { id: 'p5', name: 'Officer #1987', badge: '1987', district: 'Mandvi', subdistrict: 'Mandvi', status: 'online', heartRate: 72, spO2: 98, battery: 88, deviceId: 'WB-0423', macAddress: 'FF:EE:DD:CC:BB:AA', batV: 4.1, accelX: 0.0, accelY: 0.0, accelZ: 9.81, gyroX: 0.0, gyroY: 0.0, gyroZ: 0.0, magX: 42.0, magY: 12.0, magZ: -22.0 },
  { id: 'p6', name: 'Officer #6234', badge: '6234', district: 'Mangrol', subdistrict: 'Mangrol', status: 'online', heartRate: 81, spO2: 97, battery: 65, deviceId: 'WB-0567', macAddress: '99:88:77:66:55:44', batV: 3.9, accelX: 0.2, accelY: -0.1, accelZ: 9.9, gyroX: 0.5, gyroY: -0.2, gyroZ: 0.1, magX: 48.0, magY: 8.0, magZ: -18.0 },
];

export const DEVICES_LIST = [
  { id: 'WB-0891', assignedTo: 'Officer #4521', status: 'online' as const, battery: 45, firmware: 'v2.4.1', lastSync: '1 min ago' },
  { id: 'WB-1102', assignedTo: 'Officer #3187', status: 'online' as const, battery: 72, firmware: 'v2.4.1', lastSync: '30 sec ago' },
  { id: 'WB-0756', assignedTo: 'Officer #2891', status: 'online' as const, battery: 33, firmware: 'v2.3.8', lastSync: '2 min ago' },
  { id: 'WB-1204', assignedTo: 'Officer #5102', status: 'offline' as const, battery: 0, firmware: 'v2.4.0', lastSync: '45 min ago' },
  { id: 'WB-0423', assignedTo: 'Officer #1987', status: 'online' as const, battery: 88, firmware: 'v2.4.1', lastSync: '15 sec ago' },
  { id: 'WB-0567', assignedTo: 'Officer #6234', status: 'online' as const, battery: 65, firmware: 'v2.4.1', lastSync: '1 min ago' },
];
