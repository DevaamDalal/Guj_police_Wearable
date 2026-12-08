import { useState, useMemo } from "react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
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
  Watch,
  Users,
  Clock,
  Activity,
  Zap,
  Download,
  Search,
  RefreshCw,
  Eye,
  Heart,
  Droplets,
  Thermometer,
  Calendar,
  AlertCircle,
  FileSpreadsheet,
} from "lucide-react";
import {
  api,
  type FleetTelemetryRecord,
  type StatsRecord,
  type StatsWatchSegment,
} from "@/lib/api";
import { useFleetStatsQuery } from "@/lib/query";
import { useToast } from "@/hooks/use-toast";

function formatTimeString(ts: string | null) {
  if (!ts) return "—";
  return new Date(ts).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatChartTime(ts: string) {
  return new Date(ts).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

interface VitalChartProps {
  data: StatsRecord[];
  dataKey: keyof Pick<StatsRecord, "pulse" | "spo2" | "temperature">;
  color: string;
  domain?: [number | "auto", number | "auto"];
  unit?: string;
}

function VitalChart({ data, dataKey, color, domain = ["auto", "auto"], unit }: VitalChartProps) {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.5} />
        <XAxis
          dataKey="timestamp"
          tickFormatter={formatChartTime}
          tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
          tickLine={false}
          axisLine={false}
        />
        <YAxis
          domain={domain}
          tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
          tickLine={false}
          axisLine={false}
          width={36}
        />
        <Tooltip
          labelFormatter={formatChartTime}
          formatter={(v: number) => [`${v}${unit ?? ""}`, ""]}
          contentStyle={{
            background: "hsl(var(--card))",
            border: "1px solid hsl(var(--border))",
            borderRadius: 8,
            fontSize: 12,
          }}
        />
        <Line type="monotone" dataKey={dataKey} stroke={color} strokeWidth={2} dot={false} connectNulls />
      </LineChart>
    </ResponsiveContainer>
  );
}

export default function AnalyticsDashboard() {
  const { toast } = useToast();
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [search, setSearch] = useState("");
  const [isExportingFleet, setIsExportingFleet] = useState(false);
  const [exportingDeviceId, setExportingDeviceId] = useState<number | null>(null);

  // Drilldown modal state
  const [drilldownRecord, setDrilldownRecord] = useState<FleetTelemetryRecord | null>(null);
  const [drilldownSegments, setDrilldownSegments] = useState<StatsWatchSegment[] | null>(null);
  const [drilldownLoading, setDrilldownLoading] = useState(false);

  // Fleet Query
  const { data, isLoading, isFetching, refetch } = useFleetStatsQuery(
    { date: selectedDate, search },
    { refetchIntervalMs: 15000 }
  );

  const kpi = data?.kpi;
  const records = data?.records ?? [];

  const handleExportFleet = async () => {
    setIsExportingFleet(true);
    try {
      await api.stats.downloadFleetCsv({ date: selectedDate });
      toast({
        title: "Export Successful",
        description: `Fleet telemetry report for ${selectedDate} downloaded.`,
      });
    } catch (err) {
      console.error("Fleet export failed:", err);
      toast({
        title: "Export Failed",
        description: "Could not export fleet analytics report.",
        variant: "destructive",
      });
    } finally {
      setIsExportingFleet(false);
    }
  };

  const handleExportDevice = async (record: FleetTelemetryRecord) => {
    setExportingDeviceId(record.deviceId);
    try {
      const start = `${selectedDate}T00:00:00.000Z`;
      const end = `${selectedDate}T23:59:59.999Z`;
      const filename = `${record.deviceName || record.macAddress}_${record.badgeId}_${selectedDate}.csv`;
      await api.health.downloadCsv({
        deviceId: String(record.deviceId),
        memberId: String(record.userId),
        start,
        end,
        filename,
      });
      toast({
        title: "Raw Export Complete",
        description: `Exported sensor logs for ${record.deviceName || record.macAddress}.`,
      });
    } catch (err) {
      console.error("Device export failed:", err);
      toast({
        title: "Export Failed",
        description: "Could not download raw watch telemetry.",
        variant: "destructive",
      });
    } finally {
      setExportingDeviceId(null);
    }
  };

  const handleOpenDrilldown = async (record: FleetTelemetryRecord) => {
    setDrilldownRecord(record);
    setDrilldownLoading(true);
    setDrilldownSegments(null);
    try {
      const res = await api.stats.byWatch({
        watchId: record.macAddress || record.deviceName,
        date: selectedDate,
      });
      setDrilldownSegments(res.segments);
    } catch (err) {
      console.error("Failed to load drilldown stats:", err);
      toast({
        title: "Drill-down Failed",
        description: "Could not fetch detailed sensor timelines.",
        variant: "destructive",
      });
    } finally {
      setDrilldownLoading(false);
    }
  };

  // Quick Date Selectors
  const setQuickDate = (daysAgo: number) => {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    setSelectedDate(d.toISOString().slice(0, 10));
  };

  return (
    <DashboardLayout title="Fleet Telemetry & Health Analytics">
      <div className="space-y-6">
        {/* Top Control Bar */}
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 p-4 rounded-xl bg-card border border-border">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-muted-foreground" />
              <Input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="w-40 h-9 text-xs"
              />
            </div>
            <div className="flex items-center gap-1 bg-muted/50 p-1 rounded-lg">
              <Button
                variant={selectedDate === new Date().toISOString().slice(0, 10) ? "default" : "ghost"}
                size="sm"
                className="h-7 text-xs"
                onClick={() => setQuickDate(0)}
              >
                Today
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={() => setQuickDate(1)}
              >
                Yesterday
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={() => setQuickDate(2)}
              >
                2 Days Ago
              </Button>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto justify-end">
            <div className="relative w-full md:w-64">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-3 text-muted-foreground" />
              <Input
                placeholder="Search watch, officer, badge..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 h-9 text-xs"
              />
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
              className="gap-1.5 h-9 text-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>

            <Button
              variant="default"
              size="sm"
              onClick={handleExportFleet}
              disabled={isExportingFleet || records.length === 0}
              className="gap-1.5 h-9 text-xs bg-primary"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              {isExportingFleet ? "Exporting..." : "Export Fleet CSV"}
            </Button>
          </div>
        </div>

        {/* KPI Metrics Grid */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <Card className="shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
              <CardTitle className="text-xs font-medium text-muted-foreground">Active Watches</CardTitle>
              <Watch className="w-4 h-4 text-blue-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{kpi?.activeDevices ?? 0}</div>
              <p className="text-[11px] text-muted-foreground mt-1">Transmitted data on {selectedDate}</p>
            </CardContent>
          </Card>

          <Card className="shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
              <CardTitle className="text-xs font-medium text-muted-foreground">Monitored Officers</CardTitle>
              <Users className="w-4 h-4 text-emerald-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{kpi?.activeOfficers ?? 0}</div>
              <p className="text-[11px] text-muted-foreground mt-1">Wearing devices today</p>
            </CardContent>
          </Card>

          <Card className="shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
              <CardTitle className="text-xs font-medium text-muted-foreground">Fleet Active Hours</CardTitle>
              <Clock className="w-4 h-4 text-amber-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{kpi?.totalFleetHours ?? 0} <span className="text-sm font-normal text-muted-foreground">hrs</span></div>
              <p className="text-[11px] text-muted-foreground mt-1">Cumulative on-duty runtime</p>
            </CardContent>
          </Card>

          <Card className="shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
              <CardTitle className="text-xs font-medium text-muted-foreground">Total Ingested Packets</CardTitle>
              <Activity className="w-4 h-4 text-indigo-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{(kpi?.totalPackets ?? 0).toLocaleString()}</div>
              <p className="text-[11px] text-muted-foreground mt-1">Raw telemetry health logs</p>
            </CardContent>
          </Card>

          <Card className="shadow-sm col-span-2 md:col-span-1">
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
              <CardTitle className="text-xs font-medium text-muted-foreground">Avg Battery Health</CardTitle>
              <Zap className="w-4 h-4 text-yellow-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{kpi?.avgBattery ?? 0}%</div>
              <Progress value={kpi?.avgBattery ?? 0} className="h-1.5 mt-2" />
            </CardContent>
          </Card>
        </div>

        {/* Telemetry Table */}
        <Card className="shadow-sm">
          <CardHeader className="py-4 px-6 border-b border-border flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base font-semibold">Device & Officer Telemetry Breakdown</CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">
                Detailed audit of operating hours, packet transmission counts, and wear sessions.
              </p>
            </div>
            <Badge variant="outline" className="text-xs">
              {records.length} {records.length === 1 ? "Watch record" : "Watch records"}
            </Badge>
          </CardHeader>

          <CardContent className="p-0">
            {isLoading ? (
              <div className="py-16 text-center text-muted-foreground flex flex-col items-center justify-center gap-2">
                <RefreshCw className="w-6 h-6 animate-spin text-primary" />
                <p className="text-sm">Calculating fleet telemetry...</p>
              </div>
            ) : records.length === 0 ? (
              <div className="py-16 text-center text-muted-foreground flex flex-col items-center justify-center gap-2">
                <AlertCircle className="w-8 h-8 text-muted-foreground/60" />
                <p className="text-sm font-medium">No device transmission records found for {selectedDate}</p>
                <p className="text-xs max-w-sm">
                  Select a different date or verify that the BLE gateway or mobile app transmitted health packets.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/40 hover:bg-muted/40">
                      <TableHead className="font-semibold text-xs">Watch / Identity</TableHead>
                      <TableHead className="font-semibold text-xs">Assigned Officer</TableHead>
                      <TableHead className="font-semibold text-xs">Active Hours</TableHead>
                      <TableHead className="font-semibold text-xs">Operating Span</TableHead>
                      <TableHead className="font-semibold text-xs">Packets Ingested</TableHead>
                      <TableHead className="font-semibold text-xs">Battery & Voltage</TableHead>
                      <TableHead className="font-semibold text-xs">Avg Vitals</TableHead>
                      <TableHead className="font-semibold text-xs text-right pr-6">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {records.map((r) => {
                      const estPps = r.activeHours > 0 ? (r.totalPackets / (r.activeHours * 3600)).toFixed(1) : "—";
                      const batteryColor =
                        r.battery > 50
                          ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                          : r.battery > 20
                          ? "bg-amber-500/10 text-amber-600 border-amber-500/20"
                          : "bg-destructive/10 text-destructive border-destructive/20";

                      return (
                        <TableRow key={`${r.deviceId}-${r.userId}`} className="hover:bg-muted/30">
                          {/* Watch / MAC */}
                          <TableCell className="py-3">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center flex-shrink-0">
                                <Watch className="w-4 h-4" />
                              </div>
                              <div>
                                <p className="text-xs font-semibold">{r.deviceName || "SmartWatch"}</p>
                                <p className="text-[11px] font-mono text-muted-foreground">{r.macAddress}</p>
                              </div>
                            </div>
                          </TableCell>

                          {/* Officer */}
                          <TableCell className="py-3">
                            <div>
                              <p className="text-xs font-semibold">{r.officerName}</p>
                              <p className="text-[11px] text-muted-foreground">
                                {r.badgeId} &middot; {r.rank || "Officer"}
                              </p>
                            </div>
                          </TableCell>

                          {/* Active Hours */}
                          <TableCell className="py-3">
                            <div className="space-y-1 w-28">
                              <div className="flex justify-between items-baseline text-xs">
                                <span className="font-bold">{r.activeHours} hrs</span>
                                <span className="text-[10px] text-muted-foreground">
                                  {Math.min(100, Math.round((r.activeHours / 8) * 100))}% shift
                                </span>
                              </div>
                              <Progress
                                value={Math.min(100, (r.activeHours / 8) * 100)}
                                className="h-1.5"
                              />
                            </div>
                          </TableCell>

                          {/* Operating Span */}
                          <TableCell className="py-3 text-xs font-mono">
                            <div className="text-[11px]">
                              {formatTimeString(r.firstReading)} &rarr; {formatTimeString(r.lastReading)}
                            </div>
                            <div className="text-[10px] text-muted-foreground">
                              {r.sessionCount} {r.sessionCount === 1 ? "session" : "sessions"}
                            </div>
                          </TableCell>

                          {/* Packets */}
                          <TableCell className="py-3">
                            <div className="text-xs font-semibold">{r.totalPackets.toLocaleString()}</div>
                            <span className="text-[10px] text-muted-foreground">
                              ~{estPps} pkt/s
                            </span>
                          </TableCell>

                          {/* Battery */}
                          <TableCell className="py-3">
                            <Badge variant="outline" className={`text-xs gap-1 ${batteryColor}`}>
                              <Zap className="w-3 h-3" />
                              {r.battery}% {r.avgBatteryVoltage ? `(${r.avgBatteryVoltage}V)` : ""}
                            </Badge>
                          </TableCell>

                          {/* Vitals */}
                          <TableCell className="py-3">
                            <div className="flex items-center gap-3 text-xs">
                              <span className="flex items-center gap-1 text-rose-500 font-medium" title="Average Pulse">
                                <Heart className="w-3 h-3" />
                                {r.avgPulse ?? "—"}
                              </span>
                              <span className="flex items-center gap-1 text-cyan-500 font-medium" title="Average SpO2">
                                <Droplets className="w-3 h-3" />
                                {r.avgSpo2 ? `${r.avgSpo2}%` : "—"}
                              </span>
                              <span className="flex items-center gap-1 text-amber-500 font-medium" title="Average Temp">
                                <Thermometer className="w-3 h-3" />
                                {r.avgTemperature ? `${r.avgTemperature}°` : "—"}
                              </span>
                            </div>
                          </TableCell>

                          {/* Actions */}
                          <TableCell className="py-3 text-right pr-6">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-7 text-xs gap-1 px-2"
                                onClick={() => handleOpenDrilldown(r)}
                              >
                                <Eye className="w-3 h-3" />
                                Inspect
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-7 text-xs gap-1 px-2"
                                onClick={() => handleExportDevice(r)}
                                disabled={exportingDeviceId === r.deviceId}
                                title="Download complete raw sensor CSV"
                              >
                                <Download className="w-3 h-3" />
                                {exportingDeviceId === r.deviceId ? "..." : "CSV"}
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Drill-down Modal */}
        <Dialog open={!!drilldownRecord} onOpenChange={(open) => !open && setDrilldownRecord(null)}>
          <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
            {drilldownRecord && (
              <>
                <DialogHeader>
                  <div className="flex items-center justify-between pr-4">
                    <div>
                      <DialogTitle className="flex items-center gap-2 text-lg">
                        <Watch className="w-5 h-5 text-primary" />
                        {drilldownRecord.deviceName} ({drilldownRecord.macAddress})
                      </DialogTitle>
                      <DialogDescription className="text-xs mt-1">
                        Timeline and sensor readings for {selectedDate} &middot; Worn by{" "}
                        <span className="font-semibold text-foreground">{drilldownRecord.officerName}</span> (
                        {drilldownRecord.badgeId})
                      </DialogDescription>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5 text-xs"
                      onClick={() => handleExportDevice(drilldownRecord)}
                      disabled={exportingDeviceId === drilldownRecord.deviceId}
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export Sensor CSV
                    </Button>
                  </div>
                </DialogHeader>

                <div className="space-y-6 pt-2">
                  {/* Summary Bar */}
                  <div className="grid grid-cols-4 gap-3 p-3 bg-muted/40 rounded-lg text-center text-xs">
                    <div>
                      <p className="text-muted-foreground">Active Duration</p>
                      <p className="font-bold text-sm mt-0.5">{drilldownRecord.activeHours} hrs</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Total Packets</p>
                      <p className="font-bold text-sm mt-0.5">{drilldownRecord.totalPackets.toLocaleString()}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Operating Window</p>
                      <p className="font-bold text-sm mt-0.5 font-mono">
                        {formatTimeString(drilldownRecord.firstReading)} &ndash; {formatTimeString(drilldownRecord.lastReading)}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Battery Level</p>
                      <p className="font-bold text-sm mt-0.5">{drilldownRecord.battery}%</p>
                    </div>
                  </div>

                  {/* Sessions Breakdown */}
                  {drilldownLoading ? (
                    <div className="py-12 text-center text-muted-foreground flex flex-col items-center gap-2">
                      <RefreshCw className="w-5 h-5 animate-spin text-primary" />
                      <p className="text-xs">Loading telemetry sessions...</p>
                    </div>
                  ) : !drilldownSegments || drilldownSegments.length === 0 ? (
                    <div className="py-8 text-center text-muted-foreground text-xs">
                      No segmented sensor data available for this device on {selectedDate}.
                    </div>
                  ) : (
                    drilldownSegments.map((seg, idx) => (
                      <div key={idx} className="space-y-4 border border-border rounded-lg p-4">
                        <div className="flex items-center justify-between border-b border-border/60 pb-2">
                          <div className="flex items-center gap-2">
                            <Badge variant="secondary" className="text-xs">
                              Session {idx + 1}
                            </Badge>
                            <span className="text-xs font-mono text-muted-foreground">
                              {seg.session_id ? `ID: ${seg.session_id.slice(0, 16)}...` : "Continuous Session"}
                            </span>
                          </div>
                          <span className="text-xs font-medium">
                            {seg.count.toLocaleString()} readings &middot; {formatTimeString(seg.first_reading)} – {formatTimeString(seg.last_reading)}
                          </span>
                        </div>

                        {/* Vital Charts for Session */}
                        {seg.readings && seg.readings.length > 0 && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                            <div className="space-y-1 bg-card p-3 rounded-lg border border-border">
                              <p className="text-xs font-semibold flex items-center gap-1.5 text-rose-500">
                                <Heart className="w-3.5 h-3.5" />
                                Pulse (BPM)
                              </p>
                              <VitalChart data={seg.readings} dataKey="pulse" color="#ef4444" domain={[40, 160]} unit=" BPM" />
                            </div>

                            <div className="space-y-1 bg-card p-3 rounded-lg border border-border">
                              <p className="text-xs font-semibold flex items-center gap-1.5 text-cyan-500">
                                <Droplets className="w-3.5 h-3.5" />
                                Blood Oxygen (SpO2 %)
                              </p>
                              <VitalChart data={seg.readings} dataKey="spo2" color="#06b6d4" domain={[85, 100]} unit="%" />
                            </div>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
}
