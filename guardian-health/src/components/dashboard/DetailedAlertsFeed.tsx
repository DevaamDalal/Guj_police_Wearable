import { AlertTriangle, AlertCircle, MapPin, Clock, Heart, Activity, Thermometer } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type AlertSeverity = "critical" | "warning";

export interface LiveOfficerAlert {
    officerId: string;
    name: string;
    badgeId: string;
    station: string;
    severity: AlertSeverity;
    /** Human-readable reason derived from the vital that breached threshold */
    reason: string;
    heartRate: number;
    spo2: number;
    temperature: number;
    lastUpdated: string;
}

interface DetailedAlertsFeedProps {
    alerts?: LiveOfficerAlert[];
}

const severityConfig = {
    critical: {
        icon: AlertTriangle,
        badge: "bg-destructive/20 text-destructive border-destructive/30",
        row: "bg-destructive/5 border-destructive/20",
        label: "Critical",
        dot: "bg-destructive",
    },
    warning: {
        icon: AlertCircle,
        badge: "bg-warning/20 text-warning border-warning/30",
        row: "bg-warning/5 border-warning/20",
        label: "Warning",
        dot: "bg-warning",
    },
} as const;

function formatRelativeTime(iso: string): string {
    const ms = Date.now() - new Date(iso).getTime();
    const mins = Math.max(1, Math.round(ms / 60_000));
    return mins < 2 ? "Just now" : `${mins} min ago`;
}

const DetailedAlertsFeed = ({ alerts = [] }: DetailedAlertsFeedProps) => {
    const criticalCount = alerts.filter((a) => a.severity === "critical").length;

    return (
        <div className="bg-card rounded-lg border border-border overflow-hidden flex flex-col h-full">
            <div className="p-4 border-b border-border flex items-center justify-between">
                <div>
                    <h3 className="font-semibold text-foreground">Live Alerts Feed</h3>
                    <p className="text-sm text-muted-foreground">Derived from real-time health ingest</p>
                </div>
                {alerts.length > 0 ? (
                    <Badge className="bg-destructive text-destructive-foreground shrink-0">
                        {criticalCount > 0 ? `${criticalCount} Critical` : `${alerts.length} Warning`}
                    </Badge>
                ) : (
                    <Badge variant="outline" className="border-success text-success shrink-0">
                        All Clear
                    </Badge>
                )}
            </div>

            <div className="flex-1 overflow-auto space-y-2 p-4">
                {alerts.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 gap-2 text-muted-foreground">
                        <Activity className="w-8 h-8 opacity-30" />
                        <p className="text-sm">No active alerts — all personnel within normal thresholds</p>
                    </div>
                ) : (
                    alerts.map((alert) => {
                        const config = severityConfig[alert.severity];
                        const Icon = config.icon;

                        return (
                            <div
                                key={alert.officerId}
                                className={cn(
                                    "p-3 rounded-lg border transition-all",
                                    config.row
                                )}
                            >
                                <div className="flex items-start gap-3">
                                    <div className="flex-shrink-0 mt-0.5">
                                        <Icon
                                            className={cn(
                                                "w-4 h-4",
                                                alert.severity === "critical"
                                                    ? "text-destructive"
                                                    : "text-warning"
                                            )}
                                        />
                                    </div>

                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-start justify-between gap-2 mb-1">
                                            <div className="min-w-0">
                                                <p className="text-sm font-medium text-foreground truncate">
                                                    {alert.name}
                                                </p>
                                                <p className="text-xs text-muted-foreground font-mono">
                                                    {alert.badgeId}
                                                </p>
                                            </div>
                                            <Badge
                                                variant="outline"
                                                className={cn("border shrink-0 text-xs", config.badge)}
                                            >
                                                {config.label}
                                            </Badge>
                                        </div>

                                        {/* Reason */}
                                        <p className="text-sm text-foreground mb-2">{alert.reason}</p>

                                        {/* Live vitals */}
                                        <div className="flex items-center gap-3 text-xs text-muted-foreground mb-2">
                                            <span className="flex items-center gap-1">
                                                <Heart className="w-3 h-3" />
                                                {alert.heartRate > 0 ? `${alert.heartRate} BPM` : "—"}
                                            </span>
                                            <span className="flex items-center gap-1">
                                                <Activity className="w-3 h-3" />
                                                {alert.spo2 > 0 ? `SpO₂ ${alert.spo2}%` : "—"}
                                            </span>
                                            {alert.temperature > 0 && (
                                                <span className="flex items-center gap-1">
                                                    <Thermometer className="w-3 h-3" />
                                                    {alert.temperature}°C
                                                </span>
                                            )}
                                        </div>

                                        {/* Location + time */}
                                        <div className="flex items-center gap-3 text-xs text-muted-foreground">
                                            <span className="flex items-center gap-1">
                                                <MapPin className="w-3 h-3" />
                                                {alert.station}
                                            </span>
                                            <span className="flex items-center gap-1">
                                                <Clock className="w-3 h-3" />
                                                {formatRelativeTime(alert.lastUpdated)}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );
};

export default DetailedAlertsFeed;
