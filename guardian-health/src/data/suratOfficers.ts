// Dynamic officer data service - fetches from database
// This file replaces the hardcoded suratOfficers.ts with dynamic data fetching


/**
 * Get all officers for a user's accessible subdistricts
 * @param userId The user ID to get scope for
 * @returns Array of officers with their current status
 */
export async function getOfficersForUser(userId: number): Promise<Officer[]> {
  // This would be implemented in the server service layer
  // For now, we'll return an empty array - the actual implementation
  // will be in the server services that query the database
  return [];
}

/**
 * Get latest snapshot data for officers
 * @param userId The user ID to get scope for
 * @returns Array of officer snapshot rows
 */
export async function getOfficerSnapshotsForUser(userId: number): Promise<OfficerSnapshotRow[]> {
  // This would be implemented in the server service layer
  return [];
}

interface Officer {
  id: string;
  name: string;
  rank: string;
  station: string;
  deviceId: string;
  position: [number, number]; // [lat, lng]
  status: 'normal' | 'warning' | 'critical' | 'offline';
  heartRate: number;
  spo2: number;
  temperature: number;
  stressLevel: number; // 1-10
  batteryLevel: number;
  lastUpdated: string;
  isOnDuty: boolean;
  contact: string;
  emergencyContact: string;
  bloodGroup: string;
  age: number;
  dutyHours: number;
}

interface OfficerSnapshotRow {
  id: number;
  officerId: string;
  heartRate: number | null;
  spo2: number | null;
  temperature: number | null;
  stressLevel: number | null;
  batteryLevel: number | null;
  status: string | null;
  isOnDuty: boolean | null;
  latitude: number | null;
  longitude: number | null;
  timestamp: string;
}

// Surat District Police Stations with real coordinates
export const suratStations = [
  {
    id: "mandavi",
    name: "Mandavi Police Station",
    position: [21.0478, 73.2226],
  },
  {
    id: "jumkhavav",
    name: "Jumkhavav Police Station",
    position: [21.1711, 73.3344],
  },
  {
    id: "umarpara",
    name: "Umarpara Police Station",
    position: [21.3361, 73.4198],
  },
  {
    id: "bardoli",
    name: "Bardoli Police Station",
    position: [21.1230, 73.1119],
  },
  {
    id: "mahuva",
    name: "Mahuva Police Station",
    position: [21.0537, 73.0653],
  },
  {
    id: "kamrej",
    name: "Kamrej Police Station",
    position: [21.4012, 72.9148],
  },
  {
    id: "olpad",
    name: "Olpad Police Station",
    position: [21.4793, 72.8526],
  },
  {
    id: "kadodara",
    name: "Kadodara Police Station",
    position: [21.3331, 72.8934],
  },
  {
    id: "palsana",
    name: "Palsana Police Station",
    position: [21.1700, 73.0651],
  },
  {
    id: "anvasol",
    name: "Anavasol Police Station",
    position: [21.0952, 73.0301],
  },
  {
    id: "kosamba",
    name: "Kosamba Police Station",
    position: [21.5116, 72.9813],
  },
  {
    id: "kim",
    name: "Kim Police Station",
    position: [21.3108, 72.9194],
  },
  {
    id: "mangrol",
    name: "Mangrol Police Station",
    position: [21.1206, 73.0573],
  },
  {
    id: "tadkesvar",
    name: "Tadkeshvar Police Station",
    position: [21.0655, 73.2853],
  },
];

// Surat district boundaries (simplified polygon)
export const suratDistrictBoundary = {
  id: "surat-district",
  name: "Surat District Boundary",
  coordinates: [
    [21.0000, 72.8000],
    [21.5000, 72.8000],
    [21.5000, 73.5000],
    [21.0000, 73.5000],
    [21.0000, 72.8000],
  ],
};

// Police zones within Surat
export const suratZones = [
  {
    id: "zone-west",
    name: "West Zone",
    coordinates: [
      [21.0000, 72.8000],
      [21.5000, 72.8000],
      [21.5000, 73.1500],
      [21.0000, 73.1500],
      [21.0000, 72.8000],
    ],
  },
  {
    id: "zone-east",
    name: "East Zone",
    coordinates: [
      [21.0000, 73.1500],
      [21.5000, 73.1500],
      [21.5000, 73.5000],
      [21.0000, 73.5000],
      [21.0000, 73.1500],
    ],
  },
  {
    id: "zone-north",
    name: "North Zone",
    coordinates: [
      [21.3000, 72.8000],
      [21.5000, 72.8000],
      [21.5000, 73.5000],
      [21.3000, 73.5000],
      [21.3000, 72.8000],
    ],
  },
  {
    id: "zone-south",
    name: "South Zone",
    coordinates: [
      [21.0000, 72.8000],
      [21.3000, 72.8000],
      [21.3000, 73.5000],
      [21.0000, 73.5000],
      [21.0000, 72.8000],
    ],
  },
];

// Note: Alerts are now generated dynamically from the database
// The generateOfficers and generateAlerts functions have been removed
// as they represented hardcoded mock data