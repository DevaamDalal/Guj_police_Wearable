import { AlertTriangle, Heart, MapPin, Info, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useAlertsQuery } from "@/lib/query";
import { AlertActions } from "@/components/alerts/AlertActions";
import { RelativeTime } from "@/components/alerts/RelativeTime";

const severityIcons = {
    critical: AlertTriangle,
    warning: Heart,
    info: Info,
};

const AlertsFeedLive = () => {
    const alertsQuery = useAlertsQuery();
    const counts = alertsQuery.data?.counts;

    // Open alerts only — resolved history belongs in the Alert Centre.
    const alerts = (alertsQuery.data?.alerts ?? []).filter((a) => a.status !== "RESOLVED");
    const activeCount = counts?.active ?? 0;
    const criticalCount = counts?.critical ?? 0;

    return (
        <div className="panel h-full flex flex-col">
            <div className="p-4 border-b border-border flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <h3 className="font-semibold">Live Alerts</h3>
                    <Badge
                        variant={criticalCount > 0 ? "destructive" : activeCount > 0 ? "secondary" : "outline"}
                        className={cn(
                            "text-xs transition-all duration-300",
                            criticalCount > 0 && "pulse-alert"
                        )}
                    >
                        {activeCount} need action
                    </Badge>
                </div>
                <Link to="/alerts" className="text-xs text-muted-foreground hover:text-foreground">
                    Alert Centre
                </Link>
            </div>

            <div className="flex-1 overflow-auto">
                <div className="divide-y divide-border">
                    {alertsQuery.isLoading ? (
                        <div className="p-8 text-center text-sm text-muted-foreground">
                            Loading alerts…
                        </div>
                    ) : alerts.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-12 gap-2 text-muted-foreground">
                            <ShieldCheck className="w-8 h-8 opacity-30" />
                            <p className="text-sm">No open alerts in the current scope</p>
                        </div>
                    ) : (
                        alerts.map((alert) => {
                            const severity = alert.type;
                            const Icon = severityIcons[severity] ?? Info;
                            const isAcked = alert.status === "ACKNOWLEDGED";

                            return (
                                <div
                                    key={alert.id}
                                    className={cn(
                                        "p-4 transition-all duration-300",
                                        severity === "critical" && "alert-critical",
                                        severity === "warning" && "alert-warning",
                                        severity === "info" && "alert-info",
                                        isAcked && "opacity-75"
                                    )}
                                >
                                    <div className="flex items-start gap-3">
                                        <div
                                            className={cn(
                                                "w-8 h-8 rounded-full flex items-center justify-center shrink-0",
                                                severity === "critical" && "bg-destructive/20",
                                                severity === "warning" && "bg-[hsl(var(--status-warning))]/20",
                                                severity === "info" && "bg-primary/20"
                                            )}
                                        >
                                            <Icon
                                                className={cn(
                                                    "w-4 h-4",
                                                    severity === "critical" && "text-destructive",
                                                    severity === "warning" && "text-[hsl(var(--status-warning))]",
                                                    severity === "info" && "text-primary"
                                                )}
                                            />
                                        </div>

                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2 mb-1">
                                                <Badge
                                                    variant="outline"
                                                    className={cn(
                                                        "text-xs uppercase font-semibold",
                                                        severity === "critical" && "border-destructive text-destructive",
                                                        severity === "warning" && "border-[hsl(var(--status-warning))] text-[hsl(var(--status-warning))]"
                                                    )}
                                                >
                                                    {severity}
                                                </Badge>
                                                {isAcked && (
                                                    <span className="text-xs text-info">
                                                        acknowledged by {alert.acknowledgedByName ?? "operator"}
                                                    </span>
                                                )}
                                            </div>

                                            <p className="text-sm text-foreground mb-2">{alert.message}</p>

                                            <div className="flex items-center gap-4 text-xs text-muted-foreground">
                                                <span className="flex items-center gap-1">
                                                    <MapPin className="w-3 h-3" />
                                                    {alert.district}
                                                </span>
                                                <RelativeTime iso={alert.createdAt} />
                                            </div>

                                            <div className="mt-2">
                                                <AlertActions alert={alert} size="xs" />
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>
            </div>
        </div>
    );
};

export default AlertsFeedLive;
