export type { UserRole } from "@/types/auth";
import type { UserRole } from "@/types/auth";

export type ViewScope = {
    districtId?: string;
    subdistrictId?: string;
    stationId?: string;
};

const VIEW_SCOPE_STORAGE_KEY = "spandan_view_scope";

function getStoredViewScope(): ViewScope | null {
    if (typeof window === "undefined") return null;
    try {
        const raw = window.localStorage.getItem(VIEW_SCOPE_STORAGE_KEY);
        if (!raw) return null;
        return JSON.parse(raw) as ViewScope;
    } catch {
        return null;
    }
}

function emitViewScopeChanged() {
    if (typeof window === "undefined") return;
    window.dispatchEvent(new Event("view-scope-changed"));
}

export function setViewScope(scope: ViewScope) {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(VIEW_SCOPE_STORAGE_KEY, JSON.stringify(scope));
    emitViewScopeChanged();
}

export function clearViewScope() {
    if (typeof window === "undefined") return;
    window.localStorage.removeItem(VIEW_SCOPE_STORAGE_KEY);
    emitViewScopeChanged();
}

export function getViewScope() {
    return getStoredViewScope();
}

export interface AppUser {
    id: string;
    name: string;
    email: string;
    role: UserRole;
    district?: string;
    districtId?: string;
    subdistrict?: string;
    subdistrictId?: string;
    station?: string;
    stationId?: string;
    isScopedView?: boolean;
}

export type AlertStatus = "ACTIVE" | "ACKNOWLEDGED" | "RESOLVED";

export interface AlertRecord {
    id: string;
    /** Which table the alert came from — health alerts are tied to an officer. */
    source: "health" | "incident";
    type: "critical" | "warning" | "info";
    severity: "HIGH" | "MEDIUM" | "LOW";
    status: AlertStatus;
    /** Machine-readable cause, e.g. HIGH_HEART_RATE. Null for incident alerts. */
    alertType: string | null;
    message: string;
    district: string;
    officerId: string | null;
    officerName: string | null;
    officerBadge: string | null;
    deviceSerial: string | null;
    createdAt: string;
    acknowledgedAt: string | null;
    acknowledgedByName: string | null;
    resolvedAt: string | null;
    resolvedByName: string | null;
    resolutionNote: string | null;
}

export interface AlertCounts {
    active: number;
    acknowledged: number;
    critical: number;
    resolvedRecently: number;
}

export interface AlertsResponse {
    alerts: AlertRecord[];
    counts: AlertCounts;
}

export interface PersonnelRecord {
    id: string;
    name: string;
    badge: string;
    district: string;
    subdistrict: string;
    status: "online" | "offline";
    heartRate: number;
    spO2: number;
    battery: number;
    deviceId: string | null;
}

export interface TransferRecord {
    id: string;
    personnelId: string;
    personnelName: string;
    badge: string;
    fromSubdistrict: string;
    fromDistrict: string;
    toSubdistrict: string;
    toDistrict: string;
    reason: string | null;
    requestedBy: string;
    requestedByRole: string;
    status: "pending_district" | "pending_rural_admin" | "approved" | "denied";
    districtApproval: "pending" | "approved" | "denied" | "not_required";
    ruralAdminApproval: "pending" | "approved" | "denied" | "not_required";
    createdAt: string;
    updatedAt: string;
}

export interface CreateUserInput {
    /** Required: the address the account-setup invite is sent to. */
    email: string;
    role: UserRole;
    stationId: string;
    name?: string;
    rank?: string;
    age?: number;
    gender?: "male" | "female" | "other";
    bloodGroup?: string;
    height?: number;
    weight?: number;
    phone?: string;
    emergencyContact?: string;
    badgeId?: string;
    password?: string;
}

export interface CreateUserResult {
    id: string;
    invited: boolean;
    inviteEmailSent: boolean;
    inviteEmailError?: string;
}

export interface OfficerProfile {
    id: number;
    name: string;
    special_no: string;
    mobile: string;
    email: string;
    dept_id: string;
    position_id: string;
    address: string;
    role: string;
    gender: string;
    dob: string;
    emergencyContact: string;
    emergencyContact2: string;
    height: number;
    weight: number;
    hasHighBp: boolean;
    hasDiabetes: boolean;
    otherDisease: string;
}

export interface UpdateProfileInput {
    name?: string;
    mobile?: string;
    email?: string;
    address?: string;
    gender?: string;
    dob?: string;
    emergencyContact?: string;
    emergencyContact2?: string;
    height?: number;
    weight?: number;
    hasHighBp?: boolean;
    hasDiabetes?: boolean;
    otherDisease?: string;
}

export interface CompleteInviteInput {
    token: string;
    password: string;
    name?: string;
    badgeId?: string;
    phone?: string;
    emergencyContact?: string;
    height?: number;
    weight?: number;
}

export interface OfficerDirectoryRecord {
    id: string;
    userId?: string;
    badgeId: string;
    karmyogiId?: string;
    email?: string;
    /** True while the officer has been invited but has not completed setup. */
    isPendingSetup?: boolean;
    name: string;
    rank: string;
    age: number;
    gender: "male" | "female" | "other";
    bloodGroup: string;
    height?: number;
    weight?: number;
    contact: string;
    emergencyContact: string;
    district: string;
    subdistrict: string;
    stationId: string;
    station: string;
    deviceId: string;
    status: "normal" | "warning" | "critical" | "offline";
    heartRate: number;
    spo2: number;
    temperature: number;
    stressLevel: number;
    batteryLevel: number;
    batV?: number | null;
    macAddress?: string;
    lastUpdated: string;
    accelX?: number | null;
    accelY?: number | null;
    accelZ?: number | null;
    gyroX?: number | null;
    gyroY?: number | null;
    gyroZ?: number | null;
    magX?: number | null;
    magY?: number | null;
    magZ?: number | null;
    isDataStale?: boolean;
    lastSeenSeconds?: number | null;
    latitude?: number | null;
    longitude?: number | null;
    altitude?: number | null;
    locationSource?: "live" | "last_seen" | "unavailable";
    isOnDuty: boolean;
    dutyHours: number;
}

export interface DashboardStationMeta {
    id: string;
    name: string;
    subdistrictId: string;
    personnel: number;
    devices: number;
    alerts: number;
    onlineRate: number;
}

export interface DashboardSubdistrictMeta {
    id: string;
    name: string;
    districtId: string;
    personnel: number;
    devices: number;
    alerts: number;
    onlineRate: number;
    stations: DashboardStationMeta[];
}

export interface DashboardDistrictMeta {
    id: string;
    name: string;
    personnel: number;
    devices: number;
    alerts: number;
    onlineRate: number;
    subdistricts: DashboardSubdistrictMeta[];
}

export interface DashboardMetaResponse {
    summary: {
        totalPersonnel: number;
        activeDevices: number;
        activeAlerts: number;
        riskIndex: number;
        onlineRate: number;
    };
    healthDistribution: {
        normal: number;
        warning: number;
        critical: number;
        offline: number;
    };
    districts: DashboardDistrictMeta[];
}

export interface HealthReadingPoint {
    timestamp: string;
    pulse: number | null;
    spo2: number | null;
    temperature: number | null;
    latitude: number | null;
    longitude: number | null;
    altitude: number | null;
    accelX: number | null;
    accelY: number | null;
    accelZ: number | null;
    gyroX: number | null;
    gyroY: number | null;
    gyroZ: number | null;
    magX: number | null;
    magY: number | null;
    magZ: number | null;
    batV: number | null;
    barometer: number | null;
}

export interface StatsRecord {
    timestamp: string;
    pulse: number | null;
    spo2: number | null;
    temperature: number | null;
    latitude: number | null;
    longitude: number | null;
    altitude: number | null;
}

export interface StatsWatch {
    device_id: number | null;
    serial_no: string | null;
    name: string | null;
    device_type?: string;
    connection_status?: string;
    battery?: number;
    firmware?: string;
    last_sync?: string | null;
}

export interface StatsOfficer {
    user_id: number | null;
    name: string | null;
    badge_id: string | null;
    karmyogi_id: string | null;
    rank: string | null;
}

interface StatsSegmentBase {
    session_id: string | null;
    count: number;
    first_reading: string | null;
    last_reading: string | null;
    readings: StatsRecord[];
}

/** One stint of a watch on a single officer. */
export interface StatsWatchSegment extends StatsSegmentBase {
    user: StatsOfficer;
}

/** One stint of a single officer on a given watch. */
export interface StatsUserSegment extends StatsSegmentBase {
    watch: StatsWatch;
}

export interface StatsByWatchResponse {
    scope: "watch";
    date: string;
    watch: StatsWatch;
    count: number;
    truncated: boolean;
    segments: StatsWatchSegment[];
}

export interface StatsByUserResponse {
    scope: "user";
    date: string;
    user: StatsOfficer;
    count: number;
    truncated: boolean;
    segments: StatsUserSegment[];
}

export interface FleetTelemetryRecord {
    deviceId: number;
    deviceName: string;
    macAddress: string;
    connectionStatus: "online" | "offline";
    battery: number;
    lastSync: string | null;
    userId: number;
    officerName: string;
    badgeId: string;
    rank: string;
    totalPackets: number;
    sessionCount: number;
    firstReading: string | null;
    lastReading: string | null;
    activeHours: number;
    avgPulse: number | null;
    avgSpo2: number | null;
    avgTemperature: number | null;
    avgBatteryVoltage: number | null;
}

export interface FleetStatsResponse {
    date: string;
    kpi: {
        activeDevices: number;
        activeOfficers: number;
        totalFleetHours: number;
        totalPackets: number;
        avgBattery: number;
    };
    records: FleetTelemetryRecord[];
    count: number;
}

const API_BASE = import.meta.env.VITE_API_BASE_URL || "";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const scopedView = getStoredViewScope();
    const response = await fetch(`${API_BASE}${path}`, {
        credentials: "include",
        headers: {
            "Content-Type": "application/json",
            ...(scopedView ? { "x-view-scope": JSON.stringify(scopedView) } : {}),
            ...(init?.headers || {}),
        },
        ...init,
    });

    if (!response.ok) {
        const data = await response.json().catch(() => ({ error: "Request failed" }));
        throw new Error(data.error || `Request failed: ${response.status}`);
    }

    return response.json() as Promise<T>;
}

export const api = {
    auth: {
        me: () => request<{ user: AppUser | null; sessionUser: AppUser | null }>("/api/auth/me"),
        login: (identifier: string, password: string) =>
            request<{ user: AppUser }>("/api/auth/login", {
                method: "POST",
                body: JSON.stringify({ identifier, password }),
            }),
        logout: () => request<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),
        forgotPassword: (emailOrBadgeId: string) =>
            request<{ message: string }>("/api/auth/forgot-password", {
                method: "POST",
                body: JSON.stringify({ emailOrBadgeId }),
            }),
        resetPassword: (token: string, newPassword: string) =>
            request<{ message: string }>("/api/auth/reset-password", {
                method: "POST",
                body: JSON.stringify({ token, newPassword }),
            }),
        getProfile: () =>
            request<{ profile: OfficerProfile; user: AppUser | null }>("/api/auth/profile"),
        updateProfile: (input: UpdateProfileInput) =>
            request<{ success: boolean; user: AppUser | null; profile: OfficerProfile }>(
                "/api/auth/update-profile",
                { method: "POST", body: JSON.stringify(input) },
            ),
        completeInvite: (input: CompleteInviteInput) =>
            request<{ success: boolean; user: AppUser; profile: OfficerProfile | null }>(
                "/api/auth/complete-invite",
                { method: "POST", body: JSON.stringify(input) },
            ),
    },
    meta: {
        dashboard: () => request<DashboardMetaResponse>("/api/meta/dashboard"),
        districts: () =>
            request<{
                districts: Array<{
                    id: string;
                    name: string;
                    personnel: number;
                    devices: number;
                    alerts: number;
                    onlineRate: number;
                    subdistricts: Array<{
                        id: string;
                        name: string;
                        districtId: string;
                        personnel: number;
                        devices: number;
                        alerts: number;
                        onlineRate: number;
                        stations: Array<{
                            id: string;
                            name: string;
                            subdistrictId: string;
                            personnel: number;
                            devices: number;
                            alerts: number;
                            onlineRate: number;
                        }>;
                    }>;
                }>;
            }>("/api/meta/districts"),
    },
    alerts: {
        list: () => request<AlertsResponse>("/api/alerts"),
        acknowledge: (id: string) =>
            request<{ alert: AlertRecord }>(
                `/api/alerts/${encodeURIComponent(id)}/acknowledge`,
                { method: "POST" },
            ),
        resolve: (id: string, note: string) =>
            request<{ alert: AlertRecord }>(
                `/api/alerts/${encodeURIComponent(id)}/resolve`,
                { method: "POST", body: JSON.stringify({ note }) },
            ),
    },
    devices: {
        list: () =>
            request<{
                devices: Array<{
                    id: string;
                    name: string | null;
                    assignedTo: string;
                    assignedUserId: number | null;
                    status: "online" | "offline";
                    battery: number;
                    firmware: string;
                    lastSync: string;
                }>;
            }>("/api/devices"),
    },
    personnel: {
        list: (search?: string) =>
            request<{ personnel: PersonnelRecord[] }>(
                `/api/personnel${search ? `?search=${encodeURIComponent(search)}` : ""}`,
            ),
        officers: () =>
            request<{ officers: OfficerDirectoryRecord[] }>("/api/personnel/officers"),
        add: (input: {
            name: string;
            badge: string;
            subdistrictId: string;
            deviceId?: string;
        }) =>
            request<{ id: string }>("/api/personnel", {
                method: "POST",
                body: JSON.stringify(input),
            }),
        remove: (id: string) =>
            request<{ ok: boolean }>(`/api/personnel/${encodeURIComponent(id)}`, {
                method: "DELETE",
            }),
        exportCsv: async (params?: { startDate?: string; endDate?: string }) => {
              const query = new URLSearchParams();
              if (params?.startDate) query.append('start', params.startDate);
              if (params?.endDate) query.append('end', params.endDate);
              const qs = query.toString();
              const url = `${API_BASE}/api/personnel/export${qs ? `?${qs}` : ''}`;
              const response = await fetch(url, {
                credentials: "include",
              });
              if (!response.ok) throw new Error("Failed to export personnel");
              return response.text();
            },
        routeHistory: (params: { sessionId?: string; memberId?: string; date?: string }) => {
            const query = new URLSearchParams();
            if (params.sessionId) query.append("session_id", params.sessionId);
            if (params.memberId) query.append("member_id", params.memberId);
            if (params.date) query.append("date", params.date);
            return request<Array<{ lat: number; lng: number; recorded_at: string }>>(
                `/api/route-history?${query.toString()}`
            );
        },
    },
    transfers: {
        list: () => request<{ transfers: TransferRecord[] }>("/api/transfers"),
        initiate: (input: { personnelId: string; toSubdistrictId: string; reason?: string }) =>
            request<{ id: string; status: string }>("/api/transfers/initiate", {
                method: "POST",
                body: JSON.stringify(input),
            }),
        approve: (id: string) =>
            request<{ ok: boolean }>(`/api/transfers/${encodeURIComponent(id)}/approve`, {
                method: "POST",
            }),
        deny: (id: string) =>
            request<{ ok: boolean }>(`/api/transfers/${encodeURIComponent(id)}/deny`, {
                method: "POST",
            }),
        exportCsv: async () => {
            const response = await fetch(`${API_BASE}/api/transfers/export`, {
                credentials: "include",
            });
            if (!response.ok) throw new Error("Failed to export transfers");
            return response.text();
        },
    },
    users: {
        officers: (stationIds?: string[]) =>
            request<{ officers: OfficerDirectoryRecord[] }>(
                `/api/users/officers${stationIds?.length ? `?stationIds=${encodeURIComponent(stationIds.join(","))}` : ""}`,
            ),
        remove: (id: string) =>
            request<{ ok: boolean }>(`/api/users/${encodeURIComponent(id)}`, {
                method: "DELETE",
            }),
        createSampleOfficers: () =>
            request<{ created: number; skipped: number; total: number }>("/api/users/sample-officers", {
                method: "POST",
            }),
        create: (input: CreateUserInput) =>
            request<CreateUserResult>("/api/users", {
                method: "POST",
                body: JSON.stringify(input),
            }),
    },
    health: {
        history: (params: { memberId: string; start?: string; end?: string; raw?: boolean }) => {
            const query = new URLSearchParams({ member_id: params.memberId });
            if (params.start) query.set("start", params.start);
            if (params.end) query.set("end", params.end);
            if (params.raw) query.set("raw", "true");
            return request<{
                readings: HealthReadingPoint[];
                count: number;
                downsampled?: boolean;
                bucketSeconds?: number;
            }>(`/api/health-history?${query.toString()}`);
        },
        exportCsvUrl: (params: { memberId?: string; deviceId?: string; start?: string; end?: string }) => {
            const query = new URLSearchParams();
            if (params.memberId) query.set("member_id", params.memberId);
            if (params.deviceId) query.set("device_id", params.deviceId);
            if (params.start) query.set("start", params.start);
            if (params.end) query.set("end", params.end);
            return `${API_BASE}/api/health/export?${query.toString()}`;
        },
        downloadCsv: async (params: { memberId?: string; deviceId?: string; start?: string; end?: string; filename?: string }) => {
            const query = new URLSearchParams();
            if (params.memberId) query.set("member_id", params.memberId);
            if (params.deviceId) query.set("device_id", params.deviceId);
            if (params.start) query.set("start", params.start);
            if (params.end) query.set("end", params.end);
            const response = await fetch(`${API_BASE}/api/health/export?${query.toString()}`, {
                credentials: "include",
            });
            if (!response.ok) throw new Error("Failed to export health logs");
            const blob = await response.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = params.filename || `health_export_${new Date().toISOString().slice(0, 10)}.csv`;
            a.click();
            URL.revokeObjectURL(url);
        },
    },
    stats: {
        /** Readings a watch produced on a day, split per officer who wore it. */
        byWatch: (params: { watchId: string; date: string }) => {
            const query = new URLSearchParams({ watchid: params.watchId, date: params.date });
            return request<StatsByWatchResponse>(`/api/stats?${query.toString()}`);
        },
        /** Readings an officer produced on a day, split per watch they wore. */
        byUser: (params: { userId: string; date: string }) => {
            const query = new URLSearchParams({ userid: params.userId, date: params.date });
            return request<StatsByUserResponse>(`/api/stats?${query.toString()}`);
        },
        /** Fleet-wide telemetry: watches, officers, active hours, packets. */
        fleet: (params?: { date?: string; search?: string }) => {
            const query = new URLSearchParams();
            if (params?.date) query.set("date", params.date);
            if (params?.search) query.set("search", params.search);
            return request<FleetStatsResponse>(`/api/stats/fleet?${query.toString()}`);
        },
        /** Download CSV summary of fleet telemetry for a date. */
        downloadFleetCsv: async (params?: { date?: string }) => {
            const query = new URLSearchParams();
            if (params?.date) query.set("date", params.date);
            const response = await fetch(`${API_BASE}/api/stats/export?${query.toString()}`, {
                credentials: "include",
            });
            if (!response.ok) throw new Error("Failed to export fleet analytics");
            const blob = await response.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `fleet_analytics_${params?.date || new Date().toISOString().slice(0, 10)}.csv`;
            a.click();
            URL.revokeObjectURL(url);
        },
    },
};
