import { useState } from "react";
import { 
  Clock, 
  Users, 
  AlertTriangle, 
  TrendingUp,
  TrendingDown,
  Calendar,
  Timer,
  Activity,
  Shield,
  Coffee,
  Moon,
  Sun,
  Search,
  Filter,
  Download,
  Heart
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import { useOfficersQuery } from "@/lib/query";

const AttendanceDuty = () => {
  const [searchQuery, setSearchQuery] = useState("");
  const [stationFilter, setStationFilter] = useState("all");
  const [shiftFilter, setShiftFilter] = useState("all");

  const officersQuery = useOfficersQuery();
  const realOfficers = officersQuery.data?.officers ?? [];

  // Generate attendance data based on real officers
  const generateAttendanceData = () => {
    return realOfficers.map(officer => {
      // Use duty status if available, otherwise mock it
      const isOnDuty = true; // For simulation, assuming all are on duty
      const dutyHours = 8;
      const stressLevel = officer.stressLevel || 4;
      
      return {
        ...officer,
        isOnDuty,
        dutyHours,
        stressLevel,
        shiftStart: isOnDuty ? new Date(Date.now() - dutyHours * 3600000).toISOString() : null,
        scheduledHours: 8,
        overtimeHours: Math.max(0, dutyHours - 8),
        breaksTaken: Math.floor(Math.random() * 3),
        fatigueScore: Math.min(10, stressLevel + (dutyHours > 8 ? 2 : 0)),
        leaveBalance: 15 + Math.floor(Math.random() * 10),
        lastRestDay: new Date(Date.now() - (1 + Math.floor(Math.random() * 5)) * 86400000).toISOString(),
      };
    });
  };

  const attendanceData = generateAttendanceData();

  // Calculate shift stats
  const shiftStats = {
    morning: { name: 'Morning Shift', time: '06:00 - 14:00', officers: 280, icon: Sun },
    day: { name: 'Day Shift', time: '08:00 - 16:00', officers: 320, icon: Sun },
    evening: { name: 'Evening Shift', time: '14:00 - 22:00', officers: 250, icon: Moon },
    night: { name: 'Night Shift', time: '22:00 - 06:00', officers: 37, icon: Moon },
  };

  const filteredData = attendanceData.filter(officer => {
    const matchesSearch = officer.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      officer.id.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStation = stationFilter === "all" || officer.station === stationFilter;
    return matchesSearch && matchesStation;
  });

  const stats = {
    onDuty: attendanceData.filter(o => o.isOnDuty).length,
    offDuty: attendanceData.filter(o => !o.isOnDuty).length,
    overworked: attendanceData.filter(o => o.dutyHours > 10).length,
    fatigueRisk: attendanceData.filter(o => o.fatigueScore >= 7).length,
    avgDutyHours: attendanceData.length > 0 
      ? (attendanceData.reduce((sum, o) => sum + o.dutyHours, 0) / attendanceData.filter(o => o.isOnDuty).length).toFixed(1)
      : "0.0",
  };

  const formatTime = (isoString: string | null) => {
    if (!isoString) return '--:--';
    return new Date(isoString).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  };

  const formatDate = (isoString: string) => {
    return new Date(isoString).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  };

  const getFatigueColor = (score: number) => {
    if (score >= 8) return 'text-destructive';
    if (score >= 5) return 'text-warning';
    return 'text-success';
  };

  return (
    <div className="h-full flex flex-col gap-4 animate-fade-in overflow-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Clock className="w-6 h-6 text-primary" />
            Attendance & Duty Insights
          </h2>
          <p className="text-muted-foreground">Automated duty tracking, fatigue monitoring, and workload management</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" className="gap-2">
            <Calendar className="w-4 h-4" />
            View Schedule
          </Button>
          <Button variant="outline" className="gap-2">
            <Download className="w-4 h-4" />
            Export Report
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-5 gap-4">
        <Card>
          <CardContent className="py-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Currently On Duty</p>
                <p className="text-2xl font-bold font-mono text-success">{stats.onDuty}</p>
              </div>
              <Shield className="w-8 h-8 text-success opacity-50" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Off Duty / Leave</p>
                <p className="text-2xl font-bold font-mono">{stats.offDuty}</p>
              </div>
              <Coffee className="w-8 h-8 text-muted-foreground opacity-50" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Avg Duty Hours</p>
                <p className="text-2xl font-bold font-mono">{stats.avgDutyHours}h</p>
              </div>
              <Timer className="w-8 h-8 text-primary opacity-50" />
            </div>
          </CardContent>
        </Card>
        <Card className={stats.overworked > 0 ? 'border-warning' : ''}>
          <CardContent className="py-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Overworked (&gt;10h)</p>
                <p className="text-2xl font-bold font-mono text-warning">{stats.overworked}</p>
              </div>
              <AlertTriangle className="w-8 h-8 text-warning opacity-50" />
            </div>
          </CardContent>
        </Card>
        <Card className={stats.fatigueRisk > 0 ? 'border-destructive' : ''}>
          <CardContent className="py-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Fatigue Risk</p>
                <p className="text-2xl font-bold font-mono text-destructive">{stats.fatigueRisk}</p>
              </div>
              <Activity className="w-8 h-8 text-destructive opacity-50" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Shift Overview */}
      <div className="grid grid-cols-4 gap-4">
        {Object.entries(shiftStats).map(([key, shift]) => {
          const Icon = shift.icon;
          return (
            <Card key={key}>
              <CardContent className="py-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                    <Icon className="w-5 h-5 text-primary" />
                  </div>
                  <div className="flex-1">
                    <div className="font-medium">{shift.name}</div>
                    <div className="text-xs text-muted-foreground">{shift.time}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xl font-bold font-mono">{shift.officers}</div>
                    <div className="text-xs text-muted-foreground">officers</div>
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Main Content */}
      <div className="flex-1 grid grid-cols-3 gap-4 min-h-0">
        {/* Duty Table */}
        <Card className="col-span-2 flex flex-col">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Active Duty Status</CardTitle>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    placeholder="Search..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 w-48"
                  />
                </div>
                <Select value={stationFilter} onValueChange={setStationFilter}>
                  <SelectTrigger className="w-40">
                    <SelectValue placeholder="Station" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Stations</SelectItem>
                    {Array.from(new Set(attendanceData.map(o => o.station))).filter(Boolean).map(stationName => (
                      <SelectItem key={stationName} value={stationName}>
                        {stationName.replace(' Police Station', '')}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>
          <CardContent className="flex-1 min-h-0">
            <ScrollArea className="h-full">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Officer</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Shift Start</TableHead>
                    <TableHead>Hours</TableHead>
                    <TableHead>Fatigue</TableHead>
                    <TableHead>Last Rest</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredData.slice(0, 50).map(officer => (
                    <TableRow key={officer.id}>
                      <TableCell>
                        <div>
                          <div className="font-medium">{officer.name}</div>
                          <div className="text-xs text-muted-foreground">{officer.rank}</div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={officer.isOnDuty ? 'default' : 'secondary'}>
                          {officer.isOnDuty ? 'On Duty' : 'Off Duty'}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono text-sm">
                        {formatTime(officer.shiftStart)}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span className={`font-mono ${officer.dutyHours > 10 ? 'text-destructive font-bold' : ''}`}>
                            {officer.dutyHours}h
                          </span>
                          {officer.overtimeHours > 0 && (
                            <Badge variant="outline" className="text-xs text-warning">
                              +{officer.overtimeHours}h OT
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <div className="w-16">
                            <Progress 
                              value={officer.fatigueScore * 10} 
                              className="h-2"
                            />
                          </div>
                          <span className={`font-mono text-sm ${getFatigueColor(officer.fatigueScore)}`}>
                            {officer.fatigueScore}/10
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatDate(officer.lastRestDay)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ScrollArea>
          </CardContent>
        </Card>

        {/* Alerts & Recommendations */}
        <Card className="flex flex-col">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-destructive" />
              Fatigue Alerts
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1 min-h-0">
            <ScrollArea className="h-full">
              <div className="space-y-3">
                {attendanceData
                  .filter(o => o.fatigueScore >= 7 || o.dutyHours > 10)
                  .slice(0, 15)
                  .map(officer => (
                    <div 
                      key={officer.id} 
                      className={`p-3 rounded-lg border ${
                        officer.fatigueScore >= 8 
                          ? 'bg-destructive/10 border-destructive/30' 
                          : 'bg-warning/10 border-warning/30'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-medium">{officer.name}</span>
                        <Badge 
                          variant={officer.fatigueScore >= 8 ? 'destructive' : 'outline'}
                          className="text-xs"
                        >
                          {officer.fatigueScore >= 8 ? 'High Risk' : 'Warning'}
                        </Badge>
                      </div>
                      <div className="text-xs text-muted-foreground space-y-1">
                        <div className="flex items-center gap-2">
                          <Timer className="w-3 h-3" />
                          {officer.dutyHours}h continuous duty
                        </div>
                        <div className="flex items-center gap-2">
                          <Activity className="w-3 h-3" />
                          Fatigue score: {officer.fatigueScore}/10
                        </div>
                        <div className="flex items-center gap-2">
                          <Heart className="w-3 h-3" />
                          Stress level: {officer.stressLevel}/10
                        </div>
                      </div>
                      <Button size="sm" variant="outline" className="w-full mt-2 text-xs">
                        Schedule Relief
                      </Button>
                    </div>
                  ))}
              </div>
            </ScrollArea>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default AttendanceDuty;
