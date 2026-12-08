import { Users, Watch, AlertTriangle, TrendingUp } from 'lucide-react';
import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import DetailedKPICard from './DetailedKPICard';
import DetailedQuickStats from './DetailedQuickStats';
import DetailedActivityChart from './DetailedActivityChart';
import DetailedOfficerStatusTable from './DetailedOfficerStatusTable';
import DetailedAlertsFeed, { type LiveOfficerAlert } from './DetailedAlertsFeed';
import { useAuth } from '@/contexts/AuthContext';
import { usePersonnelOfficersQuery } from '@/lib/query';
import type { OfficerDirectoryRecord } from '@/lib/api';

interface Props {
    subdistrict: {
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
    };
}

/** Mirror of the ingest thresholds — produces a human-readable reason for the alert. */
function deriveAlertReason(officer: OfficerDirectoryRecord): string {
    const { heartRate, spo2, temperature } = officer;
    const reasons: string[] = [];
    if (heartRate >= 120) reasons.push(`Heart rate ${heartRate} BPM`);
    if (spo2 > 0 && spo2 < 90) reasons.push(`SpO₂ ${spo2}%`);
    if (temperature >= 39) reasons.push(`Fever ${temperature}°C`);
    if (temperature > 0 && temperature < 35) reasons.push(`Hypothermia ${temperature}°C`);
    if (heartRate >= 100 && heartRate < 120 && !reasons.length) reasons.push(`Elevated heart rate ${heartRate} BPM`);
    if (spo2 > 0 && spo2 < 95 && spo2 >= 90 && !reasons.length) reasons.push(`Low SpO₂ ${spo2}%`);
    return reasons.length > 0 ? reasons.join(', ') : 'Vital signs outside normal range';
}

/** Derive severity from officer status — same source as the server's activeAlertMap. */
function toAlertSeverity(status: OfficerDirectoryRecord['status']): 'critical' | 'warning' | null {
    if (status === 'critical') return 'critical';
    if (status === 'warning') return 'warning';
    return null;
}

export const SubdistrictLiveDashboard = ({ subdistrict }: Props) => {
    const navigate = useNavigate();
    const { setViewScope } = useAuth();
    const officersQuery = usePersonnelOfficersQuery({ refetchIntervalMs: 5_000 });

    const stationIds = useMemo(
        () => subdistrict.stations.map((station) => station.id),
        [subdistrict.stations],
    );

    const scopedOfficers = useMemo(
        () => (officersQuery.data?.officers ?? []).filter((officer) => stationIds.includes(officer.stationId)),
        [officersQuery.data?.officers, stationIds],
    );

    const latestOfficerUpdateAt = useMemo(() => {
        const validTimes = scopedOfficers
            .map((officer) => new Date(officer.lastUpdated).getTime())
            .filter((time) => Number.isFinite(time));
        if (!validTimes.length) return null;
        return Math.max(...validTimes);
    }, [scopedOfficers]);

    const liveTelemetryCount = useMemo(
        () => scopedOfficers.filter((officer) => !officer.isDataStale && officer.status !== 'offline').length,
        [scopedOfficers],
    );

    const latestUpdateLabel = useMemo(() => {
        if (!latestOfficerUpdateAt) return 'No recent telemetry updates';
        const diffMinutes = Math.max(1, Math.round((Date.now() - latestOfficerUpdateAt) / 60_000));
        return diffMinutes < 2 ? 'Last updated: just now' : `Last updated: ${diffMinutes} mins ago`;
    }, [latestOfficerUpdateAt]);

    /**
     * Derive health distribution from live officer data — same pattern as DetailedQuickStats.
     * Officers are classified by the status set from the health ingest activeAlertMap on the server.
     */
    const healthDistribution = useMemo(() => ({
        normal: scopedOfficers.filter((o) => o.status === 'normal').length,
        warning: scopedOfficers.filter((o) => o.status === 'warning').length,
        critical: scopedOfficers.filter((o) => o.status === 'critical').length,
        offline: scopedOfficers.filter((o) => o.status === 'offline').length,
    }), [scopedOfficers]);

    /**
     * Derive live alerts from scopedOfficers — same pattern as healthDistribution above.
     * Officers whose status is 'critical' or 'warning' and whose telemetry is not stale
     * are surfaced as alerts, with their actual vitals and the specific reason.
     * Critical alerts first, then warnings.
     */
    const liveAlerts = useMemo((): LiveOfficerAlert[] => {
        const alertOfficers = scopedOfficers
            .filter((o) => !o.isDataStale && toAlertSeverity(o.status) !== null)
            .map((o): LiveOfficerAlert => ({
                officerId: o.id,
                name: o.name,
                badgeId: o.badgeId,
                station: o.station,
                severity: toAlertSeverity(o.status) as 'critical' | 'warning',
                reason: deriveAlertReason(o),
                heartRate: o.heartRate,
                spo2: o.spo2,
                temperature: o.temperature,
                lastUpdated: o.lastUpdated,
            }));

        // Critical first
        alertOfficers.sort((a, b) => {
            if (a.severity === b.severity) return 0;
            return a.severity === 'critical' ? -1 : 1;
        });

        return alertOfficers;
    }, [scopedOfficers]);

    const activeRosterCount = useMemo(
        () => scopedOfficers.filter((o) => o.status !== 'offline').length,
        [scopedOfficers],
    );

    /**
     * Activity chart — bucket active officers by the hour of their lastUpdated timestamp.
     * Alert count per bucket derived from liveAlerts' lastUpdated.
     */
    const activityData = useMemo(() => {
        const HOURS = ['00:00', '04:00', '08:00', '12:00', '16:00', '20:00'];
        return HOURS.map((time) => {
            const [h] = time.split(':').map(Number);
            const alertsInBucket = liveAlerts.filter((a) => {
                const hour = new Date(a.lastUpdated).getHours();
                return hour >= h && hour < h + 4;
            }).length;
            return { time, active: activeRosterCount, alerts: alertsInBucket };
        });
    }, [liveAlerts, activeRosterCount]);

    const formatRelativeTime = (isoDate: string) => {
        const diffMinutes = Math.max(1, Math.round((Date.now() - new Date(isoDate).getTime()) / 60_000));
        return diffMinutes < 2 ? 'Just now' : `${diffMinutes} mins ago`;
    };

    const officers = useMemo(() => scopedOfficers.map((officer) => ({
        id: officer.id,
        name: officer.name,
        badge: officer.badgeId,
        station: officer.station,
        status: officer.status,
        heartRate: officer.heartRate,
        location: officer.station,
        lastUpdate: formatRelativeTime(officer.lastUpdated),
        dutyHours: officer.dutyHours,
    })), [scopedOfficers]);

    const totalPersonnelCount = scopedOfficers.length;
    const activePersonnelCount = activeRosterCount;

    const openAsStation = async (stationId: string) => {
        await setViewScope({ stationId });
        navigate('/dashboard');
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-4">
                <div>
                    <h2 className="text-2xl font-bold tracking-tight text-foreground">Subdistrict Dashboard: {subdistrict.name}</h2>
                    <p className="text-muted-foreground">Real-time monitoring of personnel health and status</p>
                </div>

                <div className="flex items-center gap-3">
                    <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium ${liveTelemetryCount > 0 ? 'bg-success/10 text-success' : 'bg-muted text-muted-foreground'}`}>
                        <span className="relative flex h-2.5 w-2.5">
                            {liveTelemetryCount > 0 && (
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-success opacity-75" />
                            )}
                            <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${liveTelemetryCount > 0 ? 'bg-success' : 'bg-muted-foreground'}`} />
                        </span>
                        {liveTelemetryCount > 0 ? `${liveTelemetryCount} live telemetry` : 'Telemetry not live'}
                    </div>
                    <span className="text-xs text-muted-foreground">{latestUpdateLabel}</span>
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <DetailedKPICard
                    title="Total Personnel"
                    value={totalPersonnelCount}
                    subtitle={`In ${subdistrict.name}`}
                    icon={Users}
                    status="neutral"
                />
                <DetailedKPICard
                    title="Active Devices"
                    value={activePersonnelCount}
                    subtitle="Connected in scope"
                    icon={Watch}
                    status="normal"
                />
                <DetailedKPICard
                    title="Active Alerts"
                    value={liveAlerts.length}
                    subtitle={liveAlerts.length > 0 ? 'Requires attention' : 'All clear'}
                    icon={AlertTriangle}
                    status={liveAlerts.filter(a => a.severity === 'critical').length > 0 ? 'critical' : liveAlerts.length > 0 ? 'warning' : 'normal'}
                />
                <DetailedKPICard
                    title="Risk Index"
                    value={`${totalPersonnelCount ? Math.round(((healthDistribution.critical + healthDistribution.warning) / totalPersonnelCount) * 100) : 0}%`}
                    subtitle="Personnel at risk"
                    icon={TrendingUp}
                    status={healthDistribution.critical > 0 ? 'critical' : healthDistribution.warning > 0 ? 'warning' : 'normal'}
                />
            </div>

            <DetailedQuickStats healthDistribution={healthDistribution} />

            {subdistrict.stations.length > 0 && (
                <div className="bg-card rounded-xl border border-border p-5">
                    <h3 className="text-sm font-bold text-foreground uppercase tracking-wider mb-4">
                        Police Stations — Click to open station dashboard
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {subdistrict.stations.map((station) => (
                            <button
                                key={station.id}
                                onClick={() => void openAsStation(station.id)}
                                className="p-4 rounded-lg border border-border hover:border-primary/40 hover:shadow-md transition-all text-left group bg-background"
                            >
                                <div className="flex items-center justify-between mb-3">
                                    <h4 className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">{station.name}</h4>
                                    <span className="text-[11px] text-muted-foreground">Open</span>
                                </div>
                                <div className="grid grid-cols-3 gap-2">
                                    <div className="text-center">
                                        <Users className="w-3.5 h-3.5 mx-auto text-muted-foreground mb-1" />
                                        <p className="text-sm font-bold text-foreground">{station.personnel}</p>
                                        <p className="text-[10px] text-muted-foreground">Personnel</p>
                                    </div>
                                    <div className="text-center">
                                        <Watch className="w-3.5 h-3.5 mx-auto text-muted-foreground mb-1" />
                                        <p className="text-sm font-bold text-foreground">{station.devices}</p>
                                        <p className="text-[10px] text-muted-foreground">Devices</p>
                                    </div>
                                    <div className="text-center">
                                        <AlertTriangle className="w-3.5 h-3.5 mx-auto mb-1 text-muted-foreground" />
                                        <p className="text-sm font-bold text-foreground">{station.alerts}</p>
                                        <p className="text-[10px] text-muted-foreground">Alerts</p>
                                    </div>
                                </div>
                            </button>
                        ))}
                    </div>
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 min-h-[500px]">
                <div className="lg:col-span-2">
                    <DetailedActivityChart data={activityData} />
                </div>

                <div>
                    <DetailedAlertsFeed alerts={liveAlerts} />
                </div>
            </div>

            <div className="min-h-[400px]">
                <DetailedOfficerStatusTable officers={officers} />
            </div>
        </div>
    );
};
