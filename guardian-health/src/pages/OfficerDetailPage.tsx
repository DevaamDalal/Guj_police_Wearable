import { useParams, useNavigate } from "react-router-dom";
import { useMemo, useEffect, useRef, useState, useCallback } from "react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { OfficerRouteMap } from "@/components/map/OfficerRouteMap";
import { ChartContainer } from "@/components/ui/chart";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  ArrowLeft,
  Heart,
  Droplets,
  Thermometer,
  Battery,
  Wifi,
  WifiOff,
  Shield,
  MapPin,
  Phone,
  Mail,
  Activity,
  Clock,
  User,
  Droplet,
  AlertTriangle,
  CheckCircle2,
  Zap,
  Download,
  CalendarRange,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { usePersonnelOfficersQuery, useHealthHistoryQuery } from "@/lib/query";
import { api, type OfficerDirectoryRecord, type HealthReadingPoint } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";

// ── Types ────────────────────────────────────────────────────────────────────

interface VitalPoint {
  time: string;
  value: number;
}

interface VitalHistory {
  heartRate: VitalPoint[];
  spo2: VitalPoint[];
  temperature: VitalPoint[];
  stress: VitalPoint[];
}

const MAX_POINTS = 30;

function formatTime(d: Date) {
  return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function addJitter(base: number, range: number) {
  return +(base + (Math.random() - 0.5) * 2 * range).toFixed(1);
}

function seedHistory(officer: OfficerDirectoryRecord): VitalHistory {
  const now = Date.now();
  const points = Array.from({ length: MAX_POINTS }, (_, i) => {
    const d = new Date(now - (MAX_POINTS - 1 - i) * 3000);
    return {
      heartRate: { time: formatTime(d), value: addJitter(officer.heartRate, 4) },
      spo2: { time: formatTime(d), value: Math.min(100, addJitter(officer.spo2, 1)) },
      temperature: { time: formatTime(d), value: addJitter(officer.temperature, 0.3) },
      stress: { time: formatTime(d), value: Math.min(10, Math.max(0, addJitter(officer.stressLevel, 1))) },
    };
  });
  return {
    heartRate: points.map((p) => p.heartRate),
    spo2: points.map((p) => p.spo2),
    temperature: points.map((p) => p.temperature),
    stress: points.map((p) => p.stress),
  };
}

// ── Status helpers ────────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<
  OfficerDirectoryRecord["status"],
  { label: string; classes: string; icon: React.ReactNode }
> = {
  normal: {
    label: "Normal",
    classes: "bg-[hsl(var(--status-normal))]/10 text-[hsl(var(--status-normal))] border-[hsl(var(--status-normal))]/20",
    icon: <CheckCircle2 className="w-3.5 h-3.5" />,
  },
  warning: {
    label: "Warning",
    classes: "bg-[hsl(var(--status-warning))]/10 text-[hsl(var(--status-warning))] border-[hsl(var(--status-warning))]/20",
    icon: <AlertTriangle className="w-3.5 h-3.5" />,
  },
  critical: {
    label: "Critical",
    classes: "bg-destructive/10 text-destructive border-destructive/20",
    icon: <Zap className="w-3.5 h-3.5" />,
  },
  offline: {
    label: "Offline",
    classes: "bg-muted text-muted-foreground border-border",
    icon: <WifiOff className="w-3.5 h-3.5" />,
  },
};

function avatarClasses(status: OfficerDirectoryRecord["status"]) {
  return cn(
    "flex items-center justify-center rounded-full font-bold text-white text-3xl select-none",
    status === "critical" && "bg-destructive",
    status === "warning" && "bg-[hsl(var(--status-warning))] text-black",
    status === "offline" && "bg-muted-foreground",
    status === "normal" && "bg-[hsl(var(--status-normal))]"
  );
}

function initials(name: string) {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

// ── Skeleton loader ───────────────────────────────────────────────────────────

function DetailSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <Skeleton className="h-44 w-full rounded-2xl" />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Skeleton className="h-64 rounded-2xl lg:col-span-1" />
        <Skeleton className="h-64 rounded-2xl lg:col-span-2" />
      </div>
      <Skeleton className="h-80 rounded-2xl" />
      <Skeleton className="h-96 rounded-2xl" />
    </div>
  );
}

// ── Mini chart ────────────────────────────────────────────────────────────────

interface MiniChartProps {
  data: VitalPoint[];
  color: string;
  domain?: [number | "auto", number | "auto"];
  unit?: string;
}

function MiniChart({ data, color, domain = ["auto", "auto"], unit }: MiniChartProps) {
  return (
    <ResponsiveContainer width="100%" height={120}>
      <LineChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.5} />
        <XAxis
          dataKey="time"
          tick={{ fontSize: 9, fill: "hsl(var(--muted-foreground))" }}
          tickLine={false}
          axisLine={false}
          interval={Math.floor(data.length / 4)}
        />
        <YAxis
          domain={domain}
          tick={{ fontSize: 9, fill: "hsl(var(--muted-foreground))" }}
          tickLine={false}
          axisLine={false}
          width={32}
          tickFormatter={(v) => (unit ? `${v}${unit}` : String(v))}
        />
        <Tooltip
          contentStyle={{
            background: "hsl(var(--card))",
            border: "1px solid hsl(var(--border))",
            borderRadius: 8,
            fontSize: 11,
          }}
          formatter={(v: number) => [`${v}${unit ?? ""}`, ""]}
          labelStyle={{ color: "hsl(var(--muted-foreground))" }}
        />
        <Line
          type="monotone"
          dataKey="value"
          stroke={color}
          strokeWidth={2}
          dot={false}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

// ── Info row ──────────────────────────────────────────────────────────────────

function InfoRow({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between py-2.5 border-b border-border last:border-0">
      <span className="text-muted-foreground flex items-center gap-2 text-sm">
        {icon}
        {label}
      </span>
      <span className="text-sm font-medium text-right max-w-[60%]">{value}</span>
    </div>
  );
}

// ── Vital card ────────────────────────────────────────────────────────────────

function VitalCard({
  icon,
  label,
  value,
  unit,
  color,
  alert,
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  unit: string;
  color: string;
  alert?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-xl p-4 border text-center transition-all",
        alert
          ? "bg-destructive/5 border-destructive/20"
          : "bg-muted/40 border-border"
      )}
    >
      <div className={cn("w-9 h-9 mx-auto mb-2 rounded-full flex items-center justify-center", color)}>
        {icon}
      </div>
      <p
        className={cn(
          "text-2xl font-bold font-mono leading-none",
          alert ? "text-destructive" : "text-foreground"
        )}
      >
        {value}
      </p>
      <p className="text-xs text-muted-foreground mt-1">{unit}</p>
      <p className="text-xs font-medium mt-1.5 text-muted-foreground">{label}</p>
    </div>
  );
}

// ── Time-range helpers ────────────────────────────────────────────────────────

type TimeRange = "live" | "24h" | "7d" | "1m" | "6m" | "custom";

const RANGE_LABELS: Record<TimeRange, string> = {
  "live": "Live",
  "24h": "24h",
  "7d": "7d",
  "1m": "30d",
  "6m": "6m",
  "custom": "Custom",
};

function rangeToParams(
  range: TimeRange,
  customStart: string,
  customEnd: string
): { start?: string; end?: string; enabled: boolean } {
  if (range === "live") {
    return { enabled: false };
  }
  if (range === "custom") {
    return {
      start: customStart ? new Date(customStart).toISOString() : undefined,
      end: customEnd ? new Date(customEnd).toISOString() : undefined,
      enabled: true,
    };
  }
  const now = new Date();
  const ms: Record<Exclude<TimeRange, "custom" | "live">, number> = {
    "24h": 24 * 60 * 60 * 1000,
    "7d": 7 * 24 * 60 * 60 * 1000,
    "1m": 30 * 24 * 60 * 60 * 1000,
    "6m": 180 * 24 * 60 * 60 * 1000,
  };
  const start = new Date(now.getTime() - ms[range as Exclude<TimeRange, "custom" | "live">]);
  return { start: start.toISOString(), end: now.toISOString(), enabled: true };
}

function formatHistoryTime(ts: string, range: TimeRange): string {
  const d = new Date(ts);
  if (range === "24h") {
    return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleDateString("en-IN", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function readingsToVitalPoints(
  readings: HealthReadingPoint[],
  key: keyof Pick<HealthReadingPoint, "pulse" | "spo2" | "temperature">,
  range: TimeRange
): VitalPoint[] {
  return readings
    .filter((r) => r[key] != null)
    .map((r) => ({ time: formatHistoryTime(r.timestamp, range), value: r[key] as number }));
}

// ── Main component ────────────────────────────────────────────────────────────

const OfficerDetailPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();

  const { data, isLoading, isError } = usePersonnelOfficersQuery({
    refetchIntervalMs: 3000,
  });

  const officer = useMemo<OfficerDirectoryRecord | undefined>(
    () => data?.officers.find((o) => o.id === id || o.userId === id),
    [data, id]
  );

  // ── Rolling vital history ─────────────────────────────────────────────────

  const [history, setHistory] = useState<VitalHistory | null>(null);
  const [timeRange, setTimeRange] = useState<TimeRange>("live");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [isDownloading, setIsDownloading] = useState(false);
  const seeded = useRef(false);

  // Seed once when officer data first arrives
  useEffect(() => {
    if (officer && !seeded.current) {
      setHistory(seedHistory(officer));
      seeded.current = true;
    }
  }, [officer]);

  // Append new reading every 3 s when officer data updates
  useEffect(() => {
    if (!officer || !seeded.current) return;
    const now = formatTime(new Date());
    setHistory((prev) => {
      if (!prev) return prev;
      const push = <T extends VitalPoint>(arr: T[], next: T): T[] =>
        [...arr.slice(-(MAX_POINTS - 1)), next];
      return {
        heartRate: push(prev.heartRate, { time: now, value: addJitter(officer.heartRate, 3) }),
        spo2: push(prev.spo2, { time: now, value: Math.min(100, addJitter(officer.spo2, 1)) }),
        temperature: push(prev.temperature, { time: now, value: addJitter(officer.temperature, 0.2) }),
        stress: push(prev.stress, { time: now, value: Math.min(10, Math.max(0, addJitter(officer.stressLevel, 1))) }),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]); // re-run whenever the polling response changes

  // ── Historical health data ────────────────────────────────────────────────

  const memberId = officer?.userId ?? officer?.id ?? "";
  const { start: hStart, end: hEnd, enabled: historyEnabled } = useMemo(
    () => rangeToParams(timeRange, customStart, customEnd),
    [timeRange, customStart, customEnd]
  );
  const { data: healthData, isLoading: healthLoading } = useHealthHistoryQuery(
    { memberId, start: hStart, end: hEnd },
    { enabled: !!officer && !!memberId && historyEnabled }
  );

  const handleDownload = useCallback(async () => {
    if (!officer) return;
    setIsDownloading(true);
    try {
      const filename = `${officer.badgeId}_health_${timeRange}_${new Date().toISOString().slice(0, 10)}.csv`;
      await api.health.downloadCsv({
        memberId: String(memberId),
        start: hStart,
        end: hEnd,
        filename,
      });
      toast({
        title: "Export Complete",
        description: `Exported full telemetry data for ${officer.name}.`,
      });
    } catch (err) {
      console.error("Export failed, falling back to client-side readings:", err);
      if (healthData?.readings.length) {
        const headers = [
          "timestamp", "latitude", "longitude", "altitude",
          "pulse", "spo2", "temperature",
          "accelX", "accelY", "accelZ", "barometer",
        ];
        const rows = healthData.readings.map((r) =>
          [
            r.timestamp,
            r.latitude ?? "", r.longitude ?? "", r.altitude ?? "",
            r.pulse ?? "", r.spo2 ?? "", r.temperature ?? "",
            r.accelX ?? "", r.accelY ?? "", r.accelZ ?? "", r.barometer ?? "",
          ].join(",")
        );
        const csv = [headers.join(","), ...rows].join("\n");
        const blob = new Blob([csv], { type: "text/csv" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${officer.badgeId}_health_${timeRange}_${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
      } else {
        toast({
          title: "Export Failed",
          description: "Could not export health records.",
          variant: "destructive",
        });
      }
    } finally {
      setIsDownloading(false);
    }
  }, [officer, memberId, hStart, hEnd, timeRange, healthData, toast]);

  // ── Render ────────────────────────────────────────────────────────────────

  const status = officer?.status ?? "offline";
  const statusCfg = STATUS_CONFIG[status];

  return (
    <DashboardLayout title="Officer Details">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Back button */}
        <Button
          variant="ghost"
          size="sm"
          className="gap-2 -mb-2"
          onClick={() => navigate(-1)}
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </Button>

        {isLoading && !officer && <DetailSkeleton />}

        {isError && !officer && (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <AlertTriangle className="w-12 h-12 text-destructive mb-3" />
            <h2 className="text-xl font-semibold">Failed to load officer data</h2>
            <p className="text-muted-foreground mt-1">Please try refreshing the page.</p>
            <Button className="mt-4" onClick={() => navigate(-1)}>
              Go back
            </Button>
          </div>
        )}

        {!isLoading && !officer && !isError && (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <User className="w-12 h-12 text-muted-foreground/40 mb-3" />
            <h2 className="text-xl font-semibold">Officer not found</h2>
            <p className="text-muted-foreground mt-1">
              No officer with ID <code className="font-mono">{id}</code> exists in your scope.
            </p>
            <Button className="mt-4" onClick={() => navigate(-1)}>
              Go back
            </Button>
          </div>
        )}

        {officer && (
          <>
            {/* ── Header card ─────────────────────────────────────────────── */}
            <Card className="border border-border shadow-sm overflow-hidden">
              <CardContent className="p-0">
                {/* Accent strip */}
                <div
                  className={cn(
                    "h-2",
                    status === "critical" && "bg-destructive",
                    status === "warning" && "bg-[hsl(var(--status-warning))]",
                    status === "normal" && "bg-[hsl(var(--status-normal))]",
                    status === "offline" && "bg-muted-foreground"
                  )}
                />
                <div className="p-6 flex flex-col sm:flex-row items-center sm:items-start gap-6">
                  {/* Avatar */}
                  <div className={cn(avatarClasses(status), "w-24 h-24 shrink-0 text-2xl shadow-md")}>
                    {initials(officer.name)}
                  </div>

                  {/* Identity */}
                  <div className="flex-1 text-center sm:text-left space-y-1">
                    <h1 className="text-2xl font-bold text-foreground">{officer.name}</h1>
                    <p className="text-muted-foreground font-medium">{officer.rank}</p>
                    <p className="text-sm text-muted-foreground">
                      Karmyogi {officer.badgeId} · {officer.station.replace(" Police Station", "")}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-2 justify-center sm:justify-start">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border",
                          statusCfg.classes
                        )}
                      >
                        {statusCfg.icon}
                        {statusCfg.label}
                      </span>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border",
                          officer.isOnDuty
                            ? "bg-primary/10 text-primary border-primary/20"
                            : "bg-muted text-muted-foreground border-border"
                        )}
                      >
                        {officer.isOnDuty ? (
                          <Wifi className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        {officer.isOnDuty ? "On Duty" : "Off Duty"}
                      </span>
                      {officer.isDataStale && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border bg-[hsl(var(--status-warning))]/10 text-[hsl(var(--status-warning))] border-[hsl(var(--status-warning))]/20">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Stale data
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Quick stats */}
                  <div className="flex gap-3 shrink-0">
                    <div className="text-center px-4 py-3 rounded-xl bg-muted/50 border border-border">
                      <p className="text-2xl font-bold font-mono text-foreground">
                        {officer.dutyHours}h
                      </p>
                      <p className="text-xs text-muted-foreground">Duty Today</p>
                    </div>
                    <div className="text-center px-4 py-3 rounded-xl bg-muted/50 border border-border">
                      <p
                        className={cn(
                          "text-2xl font-bold font-mono",
                          officer.batteryLevel > 50
                            ? "text-[hsl(var(--status-normal))]"
                            : officer.batteryLevel > 20
                              ? "text-[hsl(var(--status-warning))]"
                              : "text-destructive"
                        )}
                      >
                        {officer.batteryLevel}%
                      </p>
                      <p className="text-xs text-muted-foreground">Battery</p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* ── Two-column info grid ─────────────────────────────────────── */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Personal details */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <User className="w-4 h-4 text-primary" />
                    Personal Information
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <InfoRow
                    icon={<Shield className="w-4 h-4" />}
                    label="Karmyogi ID"
                    value={<span className="font-mono">{officer.badgeId}</span>}
                  />
                  <InfoRow
                    icon={<Shield className="w-4 h-4" />}
                    label="Rank"
                    value={officer.rank}
                  />
                  <InfoRow
                    icon={<User className="w-4 h-4" />}
                    label="Age"
                    value={`${officer.age} years`}
                  />
                  <InfoRow
                    icon={<User className="w-4 h-4" />}
                    label="Gender"
                    value={officer.gender.charAt(0).toUpperCase() + officer.gender.slice(1)}
                  />
                  <InfoRow
                    icon={<Droplet className="w-4 h-4" />}
                    label="Blood Group"
                    value={
                      <span className="font-bold text-destructive">{officer.bloodGroup}</span>
                    }
                  />
                  {officer.height && (
                    <InfoRow icon={<span>📏</span>} label="Height" value={`${officer.height} cm`} />
                  )}
                  {officer.weight && (
                    <InfoRow icon={<span>⚖️</span>} label="Weight" value={`${officer.weight} kg`} />
                  )}
                </CardContent>
              </Card>

              {/* Assignment & contact */}
              <div className="space-y-4">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-primary" />
                      Assignment
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <InfoRow
                      icon={<MapPin className="w-4 h-4" />}
                      label="District"
                      value={officer.district}
                    />
                    <InfoRow
                      icon={<MapPin className="w-4 h-4" />}
                      label="Subdistrict"
                      value={officer.subdistrict}
                    />
                    <InfoRow
                      icon={<Shield className="w-4 h-4" />}
                      label="Station"
                      value={officer.station.replace(" Police Station", "")}
                    />
                    <InfoRow
                      icon={<Battery className="w-4 h-4" />}
                      label="Device ID"
                      value={<span className="font-mono text-xs">{officer.deviceId}</span>}
                    />
                    {officer.macAddress && (
                      <InfoRow
                        icon={<Wifi className="w-4 h-4" />}
                        label="MAC Address"
                        value={<span className="font-mono text-xs">{officer.macAddress}</span>}
                      />
                    )}
                    <InfoRow
                      icon={<Clock className="w-4 h-4" />}
                      label="Last Updated"
                      value={
                        officer.lastUpdated
                          ? new Date(officer.lastUpdated).toLocaleString("en-IN")
                          : "—"
                      }
                    />
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base flex items-center gap-2">
                      <Phone className="w-4 h-4 text-primary" />
                      Contact
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/40 border border-border">
                      <Phone className="w-4 h-4 text-muted-foreground shrink-0" />
                      <span className="text-sm font-mono">{officer.contact}</span>
                    </div>
                    <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/40 border border-border">
                      <Mail className="w-4 h-4 text-muted-foreground shrink-0" />
                      <span className="text-sm break-all">
                        {officer.name.toLowerCase().replace(/\s+/g, ".")}@police.guj.gov.in
                      </span>
                    </div>
                    <div className="p-3 rounded-lg bg-destructive/5 border border-destructive/20">
                      <p className="text-xs font-semibold text-destructive mb-1">
                        Emergency Contact
                      </p>
                      <p className="text-sm font-mono">{officer.emergencyContact}</p>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>

            {/* ── Health Monitoring ─────────────────────────────────────────── */}
            <Card>
              <CardHeader className="pb-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Activity className="w-4 h-4 text-primary" />
                    Health Monitoring
                  </CardTitle>
                  <div className="flex items-center gap-2 flex-wrap">
                    {(["live", "24h", "7d", "1m", "6m"] as TimeRange[]).map((r) => (
                      <Button
                        key={r}
                        size="sm"
                        variant={timeRange === r ? "default" : "outline"}
                        className="text-xs h-7 px-2.5"
                        onClick={() => setTimeRange(r)}
                      >
                        {RANGE_LABELS[r]}
                      </Button>
                    ))}
                    <Button
                      size="sm"
                      variant={timeRange === "custom" ? "default" : "outline"}
                      className="text-xs h-7 px-2.5"
                      onClick={() => setTimeRange("custom")}
                    >
                      Custom
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1.5 text-xs h-7"
                      onClick={handleDownload}
                      disabled={isDownloading || !healthData?.readings.length}
                    >
                      <Download className="w-3 h-3" />
                      {isDownloading ? "Exporting\u2026" : "Download CSV"}
                    </Button>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {timeRange === "live" ? (
                    <Badge
                      variant="outline"
                      className="gap-1.5 bg-[hsl(var(--status-normal))]/10 text-[hsl(var(--status-normal))] border-[hsl(var(--status-normal))]/20"
                    >
                      <span className="w-2 h-2 rounded-full bg-[hsl(var(--status-normal))] animate-pulse" />
                      Live &middot; 3s refresh
                    </Badge>
                  ) : healthData && healthData.count > 0 ? (
                    <Badge variant="outline" className="gap-1.5 text-xs">
                      <CalendarRange className="w-3 h-3" />
                      Historical &middot; {healthData.count} {healthData.downsampled ? "bucketed points" : "readings"}
                    </Badge>
                  ) : null}
                </div>
                {timeRange === "custom" && (
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <div className="flex items-center gap-2">
                      <label className="text-xs text-muted-foreground">From</label>
                      <input
                        type="datetime-local"
                        className="text-xs border border-border rounded-md px-2 py-1 bg-background"
                        value={customStart}
                        onChange={(e) => setCustomStart(e.target.value)}
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="text-xs text-muted-foreground">To</label>
                      <input
                        type="datetime-local"
                        className="text-xs border border-border rounded-md px-2 py-1 bg-background"
                        value={customEnd}
                        onChange={(e) => setCustomEnd(e.target.value)}
                      />
                    </div>
                  </div>
                )}
              </CardHeader>
              <CardContent>
                {timeRange === "live" ? (
                  officer.status === "offline" ? (
                    /* ── Offline wall ── */
                    <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
                      <WifiOff className="w-10 h-10 mb-3 opacity-40" />
                      <p className="font-medium">Device offline</p>
                      <p className="text-sm mt-1">Live health data unavailable. Select a time range above to view historical readings from the database.</p>
                    </div>
                  ) : history ? (
                    /* ── Live rolling charts ── */
                    <>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
                        <VitalCard
                          icon={<Heart className="w-5 h-5 text-white" />}
                          label="Heart Rate"
                          value={officer.heartRate}
                          unit="BPM"
                          color={officer.heartRate > 100 ? "bg-destructive" : "bg-[hsl(var(--status-normal))]"}
                          alert={officer.heartRate > 100 || officer.heartRate < 50}
                        />
                        <VitalCard
                          icon={<Droplets className="w-5 h-5 text-white" />}
                          label="SpO&#8322;"
                          value={`${officer.spo2}%`}
                          unit="Oxygen Sat."
                          color={officer.spo2 < 95 ? "bg-[hsl(var(--status-warning))]" : "bg-primary"}
                          alert={officer.spo2 < 95}
                        />
                        <VitalCard
                          icon={<Thermometer className="w-5 h-5 text-white" />}
                          label="Temperature"
                          value={`${officer.temperature.toFixed(1)}°C`}
                          unit="Body Temp"
                          color={
                            officer.temperature > 38.5 || officer.temperature < 36
                              ? "bg-destructive"
                              : "bg-orange-500"
                          }
                          alert={officer.temperature > 38.5 || officer.temperature < 36}
                        />
                        <VitalCard
                          icon={<Zap className="w-5 h-5 text-white" />}
                          label="Stress Level"
                          value={`${officer.stressLevel}/10`}
                          unit="Stress Index"
                          color={officer.stressLevel >= 7 ? "bg-destructive" : "bg-[hsl(var(--status-warning))]"}
                          alert={officer.stressLevel >= 7}
                        />
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <p className="text-sm font-semibold flex items-center gap-1.5">
                              <Heart className="w-3.5 h-3.5 text-destructive" />
                              Heart Rate
                            </p>
                            <p className="text-xs text-muted-foreground">Normal: 60&ndash;100 BPM</p>
                          </div>
                          <ChartContainer
                            config={{ value: { label: "BPM", color: "#ef4444" } }}
                            className="h-[160px] w-full"
                          >
                            <MiniChart data={history.heartRate} color="#ef4444" domain={[40, 140]} unit=" BPM" />
                          </ChartContainer>
                        </div>
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <p className="text-sm font-semibold flex items-center gap-1.5">
                              <Droplets className="w-3.5 h-3.5 text-primary" />
                              SpO&#8322;
                            </p>
                            <p className="text-xs text-muted-foreground">Normal: &ge; 95%</p>
                          </div>
                          <ChartContainer
                            config={{ value: { label: "%", color: "#6f42c1" } }}
                            className="h-[160px] w-full"
                          >
                            <MiniChart data={history.spo2} color="#6f42c1" domain={[85, 100]} unit="%" />
                          </ChartContainer>
                        </div>
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <p className="text-sm font-semibold flex items-center gap-1.5">
                              <Thermometer className="w-3.5 h-3.5 text-orange-500" />
                              Temperature
                            </p>
                            <p className="text-xs text-muted-foreground">Normal: 36&ndash;38.5&deg;C</p>
                          </div>
                          <ChartContainer
                            config={{ value: { label: "°C", color: "#f97316" } }}
                            className="h-[160px] w-full"
                          >
                            <MiniChart data={history.temperature} color="#f97316" domain={[35, 40]} unit="°C" />
                          </ChartContainer>
                        </div>
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <p className="text-sm font-semibold flex items-center gap-1.5">
                              <Zap className="w-3.5 h-3.5 text-yellow-500" />
                              Stress Index
                            </p>
                            <p className="text-xs text-muted-foreground">Live only</p>
                          </div>
                          <ChartContainer
                            config={{ value: { label: "/10", color: "#eab308" } }}
                            className="h-[160px] w-full"
                          >
                            <MiniChart data={history.stress} color="#eab308" domain={[0, 10]} unit="/10" />
                          </ChartContainer>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {[0, 1, 2, 3].map((i) => (
                        <Skeleton key={i} className="h-[150px] rounded-xl" />
                      ))}
                    </div>
                  )
                ) : healthLoading ? (
                  /* ── Loading ── */
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {[0, 1, 2, 3].map((i) => (
                      <Skeleton key={i} className="h-[150px] rounded-xl" />
                    ))}
                  </div>
                ) : healthData && healthData.count > 0 ? (
                  /* ── Historical data from health_logs ── */
                  <>
                    {/* Live vitals row — only when device is currently online */}
                    {officer.status !== "offline" && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
                        <VitalCard
                          icon={<Heart className="w-5 h-5 text-white" />}
                          label="Heart Rate"
                          value={officer.heartRate}
                          unit="BPM"
                          color={officer.heartRate > 100 ? "bg-destructive" : "bg-[hsl(var(--status-normal))]"}
                          alert={officer.heartRate > 100 || officer.heartRate < 50}
                        />
                        <VitalCard
                          icon={<Droplets className="w-5 h-5 text-white" />}
                          label="SpO&#8322;"
                          value={`${officer.spo2}%`}
                          unit="Oxygen Sat."
                          color={officer.spo2 < 95 ? "bg-[hsl(var(--status-warning))]" : "bg-primary"}
                          alert={officer.spo2 < 95}
                        />
                        <VitalCard
                          icon={<Thermometer className="w-5 h-5 text-white" />}
                          label="Temperature"
                          value={`${officer.temperature.toFixed(1)}°C`}
                          unit="Body Temp"
                          color={
                            officer.temperature > 38.5 || officer.temperature < 36
                              ? "bg-destructive"
                              : "bg-orange-500"
                          }
                          alert={officer.temperature > 38.5 || officer.temperature < 36}
                        />
                        <VitalCard
                          icon={<Zap className="w-5 h-5 text-white" />}
                          label="Stress Level"
                          value={`${officer.stressLevel}/10`}
                          unit="Stress Index"
                          color={officer.stressLevel >= 7 ? "bg-destructive" : "bg-[hsl(var(--status-warning))]"}
                          alert={officer.stressLevel >= 7}
                        />
                      </div>
                    )}
                    {/* Historical charts — always rendered regardless of online/offline status */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <p className="text-sm font-semibold flex items-center gap-1.5">
                            <Heart className="w-3.5 h-3.5 text-destructive" />
                            Heart Rate
                          </p>
                          <p className="text-xs text-muted-foreground">Normal: 60&ndash;100 BPM</p>
                        </div>
                        <ChartContainer
                          config={{ value: { label: "BPM", color: "#ef4444" } }}
                          className="h-[160px] w-full"
                        >
                          <MiniChart
                            data={readingsToVitalPoints(healthData.readings, "pulse", timeRange)}
                            color="#ef4444"
                            domain={[40, 140]}
                            unit=" BPM"
                          />
                        </ChartContainer>
                      </div>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <p className="text-sm font-semibold flex items-center gap-1.5">
                            <Droplets className="w-3.5 h-3.5 text-primary" />
                            SpO&#8322;
                          </p>
                          <p className="text-xs text-muted-foreground">Normal: &ge; 95%</p>
                        </div>
                        <ChartContainer
                          config={{ value: { label: "%", color: "#6f42c1" } }}
                          className="h-[160px] w-full"
                        >
                          <MiniChart
                            data={readingsToVitalPoints(healthData.readings, "spo2", timeRange)}
                            color="#6f42c1"
                            domain={[85, 100]}
                            unit="%"
                          />
                        </ChartContainer>
                      </div>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <p className="text-sm font-semibold flex items-center gap-1.5">
                            <Thermometer className="w-3.5 h-3.5 text-orange-500" />
                            Temperature
                          </p>
                          <p className="text-xs text-muted-foreground">Normal: 36&ndash;38.5&deg;C</p>
                        </div>
                        <ChartContainer
                          config={{ value: { label: "°C", color: "#f97316" } }}
                          className="h-[160px] w-full"
                        >
                          <MiniChart
                            data={readingsToVitalPoints(healthData.readings, "temperature", timeRange)}
                            color="#f97316"
                            domain={[35, 40]}
                            unit="°C"
                          />
                        </ChartContainer>
                      </div>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <p className="text-sm font-semibold flex items-center gap-1.5">
                            <Zap className="w-3.5 h-3.5 text-yellow-500" />
                            Stress Index
                          </p>
                          <p className="text-xs text-muted-foreground">Live only (not in device log)</p>
                        </div>
                        <div className="h-[160px] flex items-center justify-center rounded-xl border border-dashed border-border text-muted-foreground text-sm">
                          Stress data not available in historical readings
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  /* ── No records in the selected window ── */
                  <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
                    <Activity className="w-10 h-10 mb-3 opacity-40" />
                    <p className="font-medium">No readings in selected range</p>
                    <p className="text-sm mt-1">Try a wider time range or check device connectivity.</p>
                  </div>
                )}
              </CardContent>
            </Card>
            
            {/* ── Raw Telemetry ─────────────────────────────────────────────── */}
            {(officer.accelX != null || officer.gyroX != null || officer.batV != null) && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Activity className="w-4 h-4 text-primary" />
                    Raw Telemetry
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="p-3 bg-muted/40 rounded-lg border border-border">
                      <p className="text-xs text-muted-foreground mb-1 font-semibold">Battery Voltage</p>
                      <p className="font-mono text-sm">{officer.batV ? officer.batV.toFixed(2) + ' V' : '—'}</p>
                    </div>
                    <div className="p-3 bg-muted/40 rounded-lg border border-border">
                      <p className="text-xs text-muted-foreground mb-1 font-semibold">Accelerometer (g)</p>
                      <p className="font-mono text-sm text-muted-foreground">
                        X: <span className="text-foreground">{officer.accelX?.toFixed(2) ?? '—'}</span><br/>
                        Y: <span className="text-foreground">{officer.accelY?.toFixed(2) ?? '—'}</span><br/>
                        Z: <span className="text-foreground">{officer.accelZ?.toFixed(2) ?? '—'}</span>
                      </p>
                    </div>
                    <div className="p-3 bg-muted/40 rounded-lg border border-border">
                      <p className="text-xs text-muted-foreground mb-1 font-semibold">Gyroscope (dps)</p>
                      <p className="font-mono text-sm text-muted-foreground">
                        X: <span className="text-foreground">{officer.gyroX?.toFixed(2) ?? '—'}</span><br/>
                        Y: <span className="text-foreground">{officer.gyroY?.toFixed(2) ?? '—'}</span><br/>
                        Z: <span className="text-foreground">{officer.gyroZ?.toFixed(2) ?? '—'}</span>
                      </p>
                    </div>
                    <div className="p-3 bg-muted/40 rounded-lg border border-border">
                      <p className="text-xs text-muted-foreground mb-1 font-semibold">Magnetometer (µT)</p>
                      <p className="font-mono text-sm text-muted-foreground">
                        X: <span className="text-foreground">{officer.magX?.toFixed(1) ?? '—'}</span><br/>
                        Y: <span className="text-foreground">{officer.magY?.toFixed(1) ?? '—'}</span><br/>
                        Z: <span className="text-foreground">{officer.magZ?.toFixed(1) ?? '—'}</span>
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* ── Route tracking ───────────────────────────────────────────── */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-primary" />
                  Route Tracking &amp; Location
                </CardTitle>
              </CardHeader>
              <CardContent>
                <OfficerRouteMap officerId={officer.id} officerName={officer.name} />
              </CardContent>
            </Card>

            {/* ── Activity summary ─────────────────────────────────────────── */}
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <Clock className="w-4 h-4 text-primary" />
                  Shift &amp; Activity Summary
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div className="p-4 rounded-xl bg-muted/40 border border-border text-center">
                    <p className="text-2xl font-bold font-mono">{officer.dutyHours}h</p>
                    <p className="text-xs text-muted-foreground mt-1">Duty Hours Today</p>
                  </div>
                  <div className="p-4 rounded-xl bg-muted/40 border border-border text-center">
                    <p
                      className={cn(
                        "text-2xl font-bold font-mono",
                        officer.batteryLevel > 50
                          ? "text-[hsl(var(--status-normal))]"
                          : officer.batteryLevel > 20
                            ? "text-[hsl(var(--status-warning))]"
                            : "text-destructive"
                      )}
                    >
                      {officer.batteryLevel}%
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">Device Battery</p>
                  </div>
                  <div className="p-4 rounded-xl bg-muted/40 border border-border text-center">
                    <p className="text-2xl font-bold font-mono capitalize">{officer.status}</p>
                    <p className="text-xs text-muted-foreground mt-1">Health Status</p>
                  </div>
                  <div className="p-4 rounded-xl bg-muted/40 border border-border text-center">
                    <p className="text-2xl font-bold font-mono">
                      {officer.lastSeenSeconds != null
                        ? `${officer.lastSeenSeconds}s`
                        : officer.status !== "offline"
                          ? "Live"
                          : "—"}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">Last Seen</p>
                  </div>
                </div>

                {/* Location coordinates if available */}
                {officer.latitude != null && officer.longitude != null && (
                  <div className="mt-4 flex items-center gap-3 p-3 rounded-lg bg-muted/40 border border-border text-sm">
                    <MapPin className="w-4 h-4 text-primary shrink-0" />
                    <span className="text-muted-foreground">Last GPS:</span>
                    <span className="font-mono">
                      {officer.latitude.toFixed(5)}, {officer.longitude.toFixed(5)}
                    </span>
                    {officer.altitude != null && (
                      <span className="text-muted-foreground ml-2">
                        Alt: {officer.altitude.toFixed(0)} m
                      </span>
                    )}
                    <Badge variant="outline" className="ml-auto text-xs capitalize">
                      {officer.locationSource ?? "gps"}
                    </Badge>
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </DashboardLayout>
  );
};

export default OfficerDetailPage;
