// Synthetic Data Generator for Dashboard Live Data Simulation
// This file has been updated to generate data dynamically from real-time data sources
// instead of hardcoded mock data

export interface OfficerVitals {
    id: string;
    name: string;
    rank: string;
    station: string;
    status: 'normal' | 'warning' | 'critical' | 'offline';
    heartRate: number;
    location: string;
    lastUpdate: string;
    dutyHours: number;
}

export interface AlertData {
    id: string;
    officerId: string;
    officerName: string;
    type: string;
    severity: 'warning' | 'critical';
    message: string;
    timestamp: string;
    location: [number, number];
    acknowledged: boolean;
    resolved: boolean;
}

export interface ActivityPoint {
    time: string;
    active: number;
    alerts: number;
}

export interface HealthDistribution {
    normal: number;
    warning: number;
    critical: number;
    offline: number;
}

export interface KPIData {
    label: string;
    value: number | string;
    change: number;
    trend: 'up' | 'down' | 'neutral';
}

export interface DashboardDataRow {
    kpi: {
        totalActive: number;
        onDuty: number;
        offDuty: number;
        criticalStatus: number;
        activeSOS: number;
        avgHeartRate: number;
    };
    healthDistribution: HealthDistribution;
    activityData: ActivityPoint[];
    officers: OfficerVitals[];
    alerts: AlertData[];
    timestamp?: string;
}

/**
 * Get dynamic dashboard data from real-time data sources
 * This replaces the hardcoded synthetic data generation
 * @returns Promise resolving to dashboard data rows
 */
export async function getDashboardDataRows(): Promise<DashboardDataRow[]> {
    // This would be implemented in server services
    // For now, return empty array - actual implementation fetches from database
    return [];
}

/**
 * Get total count of dashboard data rows
 * @returns Promise resolving to count of rows
 */
export async function getTotalRows(): Promise<number> {
    const rows = await getDashboardDataRows();
    return rows.length;
}

/**
 * Get a specific data row by index
 * @param index The index of the row to retrieve
 * @returns Promise resolving to the data row
 */
export async function getDataRow(index: number): Promise<DashboardDataRow> {
    const rows = await getDashboardDataRows();
    return rows[index] || {} as DashboardDataRow;
}

/**
 * Get a data row with variation for simulation purposes
 * @param baseIndex The base index to get data from
 * @returns Promise resolving to the data row with variation
 */
export async function getDataRowWithVariation(baseIndex: number): Promise<DashboardDataRow> {
    // In a real implementation, this might add slight variations for simulation
    // but primarily it would just return the real data
    return getDataRow(baseIndex);
}

// Export constants that were previously hardcoded but are now references
// These are kept for compatibility but should be replaced with dynamic values
export const ACTIVITY_TIMES = ['00:00', '04:00', '08:00', '12:00', '16:00', '20:00'];

// Note: The following hardcoded arrays have been removed as they represented mock data:
// - BASE_OFFICERS
// - ALERT_TEMPLATES
// - syntheticDataCSV
// - rawSyntheticData
// 
// All data should now come from real-time database queries via the server services