import { useState } from "react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer } from "@/components/ui/chart";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { Heart, Droplets, Thermometer, Search, AlertTriangle, Watch, User } from "lucide-react";
import {
  api,
  type StatsRecord,
  type StatsByUserResponse,
  type StatsByWatchResponse,
} from "@/lib/api";

type Mode = "watch" | "user";
type StatsResponse = StatsByWatchResponse | StatsByUserResponse;

function formatTimestamp(ts: string) {
  return new Date(ts).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function formatRange(from: string | null, to: string | null) {
  if (!from || !to) return "—";
  return `${formatTimestamp(from)} – ${formatTimestamp(to)}`;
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
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 4, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.5} />
        <XAxis
          dataKey="timestamp"
          tickFormatter={formatTimestamp}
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
          labelFormatter={formatTimestamp}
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

function VitalsCharts({ readings }: { readings: StatsRecord[] }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      <div className="space-y-2">
        <p className="text-sm font-semibold flex items-center gap-1.5">
          <Heart className="w-3.5 h-3.5 text-destructive" />
          Pulse
        </p>
        <ChartContainer config={{ pulse: { label: "BPM", color: "#ef4444" } }} className="h-64 w-full">
          <VitalChart data={readings} dataKey="pulse" color="#ef4444" domain={[40, 160]} unit=" BPM" />
        </ChartContainer>
      </div>
      <div className="space-y-2">
        <p className="text-sm font-semibold flex items-center gap-1.5">
          <Droplets className="w-3.5 h-3.5 text-primary" />
          SpO&#8322;
        </p>
        <ChartContainer config={{ spo2: { label: "%", color: "#6f42c1" } }} className="h-64 w-full">
          <VitalChart data={readings} dataKey="spo2" color="#6f42c1" domain={[80, 100]} unit="%" />
        </ChartContainer>
      </div>
      <div className="space-y-2 md:col-span-2">
        <p className="text-sm font-semibold flex items-center gap-1.5">
          <Thermometer className="w-3.5 h-3.5 text-orange-500" />
          Temperature
        </p>
        <ChartContainer config={{ temperature: { label: "°C", color: "#f97316" } }} className="h-64 w-full">
          <VitalChart data={readings} dataKey="temperature" color="#f97316" domain={[34, 41]} unit="°C" />
        </ChartContainer>
      </div>
    </div>
  );
}

function ReadingsTable({ readings }: { readings: StatsRecord[] }) {
  return (
    <div className="max-h-[420px] overflow-auto rounded-lg border border-border">
      <Table>
        <TableHeader className="sticky top-0 bg-card">
          <TableRow>
            <TableHead>Timestamp</TableHead>
            <TableHead>Pulse (BPM)</TableHead>
            <TableHead>SpO&#8322; (%)</TableHead>
            <TableHead>Temperature (&deg;C)</TableHead>
            <TableHead>Location</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {readings.map((row, i) => (
            <TableRow key={i}>
              <TableCell className="font-mono text-xs">
                {new Date(row.timestamp).toLocaleString("en-IN")}
              </TableCell>
              <TableCell>{row.pulse ?? "—"}</TableCell>
              <TableCell>{row.spo2 ?? "—"}</TableCell>
              <TableCell>{row.temperature != null ? row.temperature.toFixed(1) : "—"}</TableCell>
              <TableCell className="font-mono text-xs">
                {row.latitude != null && row.longitude != null
                  ? `${row.latitude.toFixed(5)}, ${row.longitude.toFixed(5)}`
                  : "—"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export default function StatsDashboard() {
  const [mode, setMode] = useState<Mode>("watch");
  const [date, setDate] = useState("");
  const [lookup, setLookup] = useState("");
  const [result, setResult] = useState<StatsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchData = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    setResult(null);
    try {
      const response =
        mode === "watch"
          ? await api.stats.byWatch({ watchId: lookup, date })
          : await api.stats.byUser({ userId: lookup, date });
      setResult(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch health data");
    } finally {
      setIsLoading(false);
    }
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setResult(null);
    setError(null);
    setLookup("");
  };

  return (
    <DashboardLayout title="Raw Health Data Lookup">
      <div className="max-w-5xl mx-auto space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Query</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant={mode === "watch" ? "default" : "outline"}
                className="gap-2"
                onClick={() => switchMode("watch")}
              >
                <Watch className="w-4 h-4" />
                By watch
              </Button>
              <Button
                type="button"
                size="sm"
                variant={mode === "user" ? "default" : "outline"}
                className="gap-2"
                onClick={() => switchMode("user")}
              >
                <User className="w-4 h-4" />
                By officer
              </Button>
            </div>

            <form onSubmit={fetchData} className="flex flex-wrap gap-4 items-end">
              <div className="space-y-1.5">
                <Label htmlFor="stats-date">Date</Label>
                <Input
                  id="stats-date"
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="stats-lookup">
                  {mode === "watch" ? "Watch serial / name" : "Officer user ID"}
                </Label>
                <Input
                  id="stats-lookup"
                  required
                  placeholder={mode === "watch" ? "e.g. AA:BB:CC:DD:EE:56 or SVNIT_CRL_01" : "e.g. 75"}
                  value={lookup}
                  onChange={(e) => setLookup(e.target.value)}
                />
              </div>
              <Button type="submit" disabled={isLoading} className="gap-2">
                <Search className="w-4 h-4" />
                {isLoading ? "Fetching…" : "Fetch"}
              </Button>
            </form>
            <p className="text-xs text-muted-foreground">
              {mode === "watch"
                ? "Readings are split per officer, so a watch reassigned during the day never mixes two officers' vitals."
                : "Readings are split per watch, so an officer who swapped devices shows one block per watch."}
            </p>
          </CardContent>
        </Card>

        {error && (
          <div className="flex items-center gap-2 p-4 rounded-lg border border-destructive/20 bg-destructive/5 text-destructive text-sm">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}

        {result && result.segments.length === 0 && !error && (
          <div className="flex flex-col items-center justify-center py-16 text-center text-muted-foreground">
            <Search className="w-10 h-10 mb-3 opacity-40" />
            <p className="font-medium">No readings found</p>
            <p className="text-sm mt-1">
              {mode === "watch"
                ? "Check the watch serial and date, then try again."
                : "Check the officer ID and date, then try again."}
            </p>
          </div>
        )}

        {result && result.segments.length > 0 && (
          <>
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  {result.scope === "watch" ? (
                    <>
                      <Watch className="w-4 h-4" />
                      {result.watch.name || result.watch.serial_no}
                    </>
                  ) : (
                    <>
                      <User className="w-4 h-4" />
                      {result.user.name || `User ${result.user.user_id}`}
                    </>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground space-y-1">
                {result.scope === "watch" ? (
                  <p className="font-mono text-xs">{result.watch.serial_no}</p>
                ) : (
                  <p className="font-mono text-xs">
                    {result.user.badge_id ?? "—"}
                    {result.user.karmyogi_id ? ` · Karmyogi ${result.user.karmyogi_id}` : ""}
                  </p>
                )}
                <p>
                  {result.count} readings on {result.date} across {result.segments.length}{" "}
                  {result.scope === "watch" ? "officer" : "watch"}
                  {result.segments.length === 1 ? "" : "s"}
                  {result.truncated ? " (truncated)" : ""}
                </p>
              </CardContent>
            </Card>

            {result.scope === "watch"
              ? result.segments.map((segment, i) => (
                  <Card key={`${segment.user.user_id}-${segment.session_id}-${i}`}>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-base flex flex-wrap items-center gap-2">
                        <User className="w-4 h-4" />
                        {segment.user.name || `User ${segment.user.user_id}`}
                        {segment.user.badge_id && (
                          <Badge variant="outline" className="font-mono text-xs">
                            {segment.user.badge_id}
                          </Badge>
                        )}
                        <span className="text-xs font-normal text-muted-foreground">
                          {formatRange(segment.first_reading, segment.last_reading)} · {segment.count} readings
                        </span>
                      </CardTitle>
                      {segment.session_id && (
                        <p className="font-mono text-xs text-muted-foreground">
                          session {segment.session_id}
                        </p>
                      )}
                    </CardHeader>
                    <CardContent className="space-y-6">
                      <VitalsCharts readings={segment.readings} />
                      <ReadingsTable readings={segment.readings} />
                    </CardContent>
                  </Card>
                ))
              : result.segments.map((segment, i) => (
                  <Card key={`${segment.watch.device_id}-${segment.session_id}-${i}`}>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-base flex flex-wrap items-center gap-2">
                        <Watch className="w-4 h-4" />
                        {segment.watch.name || segment.watch.serial_no || "Unidentified watch"}
                        {segment.watch.serial_no && (
                          <Badge variant="outline" className="font-mono text-xs">
                            {segment.watch.serial_no}
                          </Badge>
                        )}
                        <span className="text-xs font-normal text-muted-foreground">
                          {formatRange(segment.first_reading, segment.last_reading)} · {segment.count} readings
                        </span>
                      </CardTitle>
                      {segment.session_id && (
                        <p className="font-mono text-xs text-muted-foreground">
                          session {segment.session_id}
                        </p>
                      )}
                    </CardHeader>
                    <CardContent className="space-y-6">
                      <VitalsCharts readings={segment.readings} />
                      <ReadingsTable readings={segment.readings} />
                    </CardContent>
                  </Card>
                ))}
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
