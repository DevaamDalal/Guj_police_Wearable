export interface GeoFence {
    id: string;
    name: string;
    type: 'zone' | 'beat' | 'station';
    coordinates: [number, number][];
    color: string;
}

const stationCoordinates: Record<string, [number, number]> = {
    Tadkeshvar: [21.1892, 73.0978],
    Umarpada: [21.4429, 73.5004],
    Junkhvav: [21.3386, 73.3203],
    Mandvi: [21.2548, 73.3048],
    Mangrol: [21.1201, 72.7459],
    Kosamba: [21.4642, 72.9588],
    Palod: [21.3961, 73.0589],
    Kim: [21.2234, 73.3094],
    Kamrej: [21.269, 72.9073],
    Olpad: [21.3372, 72.7519],
    Kadodara: [21.1638, 72.9495],
    'Bardoli Town': [21.1236, 73.1116],
    Palsana: [21.0993, 72.9789],
    'Bardoli Rural': [21.1374, 73.1527],
    Mahuva: [21.0835, 73.0347],
    Anaval: [20.9631, 73.1145],
    Madhi: [21.1418, 73.0368],
};

function hashId(input: string) {
    let hash = 0;
    for (let index = 0; index < input.length; index += 1) {
        hash = (hash << 5) - hash + input.charCodeAt(index);
        hash |= 0;
    }
    return Math.abs(hash);
}

export function getOfficerPosition(stationName: string, officerId: string): [number, number] {
    const base = stationCoordinates[stationName] || [21.1702, 72.8311];
    const seed = hashId(officerId);
    const latOffset = ((seed % 100) - 50) / 6000;
    const lngOffset = (((seed / 100) % 100) - 50) / 6000;
    return [Number((base[0] + latOffset).toFixed(6)), Number((base[1] + lngOffset).toFixed(6))];
}

export const suratStations = Object.entries(stationCoordinates).map(([name, [lat, lng]]) => ({
    name,
    lat,
    lng,
}));

export const suratDistrictBoundary: GeoFence = {
    id: 'surat-district',
    name: 'Surat District',
    type: 'zone',
    coordinates: [
        [20.9, 72.65],
        [20.9, 73.55],
        [21.55, 73.55],
        [21.55, 72.65],
    ],
    color: '#2563EB',
};

export const suratZones: GeoFence[] = [
    {
        id: 'zone-north',
        name: 'North Zone',
        type: 'zone',
        coordinates: [
            [21.2, 72.75],
            [21.2, 73.35],
            [21.55, 73.35],
            [21.55, 72.75],
        ],
        color: '#16A34A',
    },
    {
        id: 'zone-central',
        name: 'Central Zone',
        type: 'zone',
        coordinates: [
            [21.05, 72.75],
            [21.05, 73.35],
            [21.25, 73.35],
            [21.25, 72.75],
        ],
        color: '#FACC15',
    },
    {
        id: 'zone-south',
        name: 'South Zone',
        type: 'zone',
        coordinates: [
            [20.9, 72.75],
            [20.9, 73.35],
            [21.1, 73.35],
            [21.1, 72.75],
        ],
        color: '#DC2626',
    },
];
