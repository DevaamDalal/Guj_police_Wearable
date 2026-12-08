import { useState } from "react";
import { 
  BarChart3, 
  TrendingUp, 
  TrendingDown,
  Download, 
  Calendar,
  Filter,
  Heart,
  Activity,
  Users,
  AlertTriangle,
  MapPin,
  Clock
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  Legend
} from "recharts";
import { useOfficersQuery } from "@/lib/query";

const AnalyticsReports = () => {
  const [timeRange, setTimeRange] = useState("week");
  const [activeTab, setActiveTab] = useState("overview");

  const officersQuery = useOfficersQuery();
  const officers = officersQuery.data?.officers ?? [];

  // Generate analytics data dynamically based on real officers
  const generateWeeklyData = () => {
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    return days.map(day => ({
      day,
      avgHeartRate: 72 + Math.floor(Math.random() * 12),
      avgStress: 3 + Math.floor(Math.random() * 3),
      alerts: Math.floor(Math.random() * 8) + 2,
      activeOfficers: Math.max(0, officers.length - Math.floor(Math.random() * (officers.length * 0.2))),
    }));
  };

  const generateHourlyData = () => {
    return Array.from({ length: 24 }, (_, i) => ({
      hour: `${String(i).padStart(2, '0')}:00`,
      activeOfficers: i >= 6 && i <= 22 ? Math.floor(officers.length * 0.8) : Math.floor(officers.length * 0.3),
      alerts: i >= 8 && i <= 20 ? Math.floor(Math.random() * 5) : Math.floor(Math.random() * 2),
      avgHeartRate: 70 + Math.floor(Math.random() * 15),
    }));
  };

  const generateStationData = () => {
    // Get unique stations from real officers
    const stationsMap = new Map();
    officers.forEach(o => {
      const count = stationsMap.get(o.station) || 0;
      stationsMap.set(o.station, count + 1);
    });

    return Array.from(stationsMap.entries()).map(([stationName, count]) => ({
      name: stationName.replace(' Police Station', ''),
      officers: count,
      avgHeartRate: 70 + Math.floor(Math.random() * 15),
      alertsThisWeek: Math.floor(Math.random() * 10),
      compliance: 85 + Math.floor(Math.random() * 15),
    }));
  };

  const weeklyData = generateWeeklyData();
  const hourlyData = generateHourlyData();
  const stationData = generateStationData();

  const statusDistribution = [
    { name: 'Normal', value: officers.filter(o => o.status === 'normal').length, color: '#16A34A' },
    { name: 'Warning', value: officers.filter(o => o.status === 'warning').length, color: '#FACC15' },
    { name: 'Critical', value: officers.filter(o => o.status === 'critical').length, color: '#DC2626' },
    { name: 'Offline', value: officers.filter(o => o.status === 'offline').length, color: '#6B7280' },
  ];

  const shiftData = [
    { shift: 'Morning (6-14)', avgStress: 4.2, avgHR: 76, fatigue: 3.1 },
    { shift: 'Day (8-16)', avgStress: 5.1, avgHR: 82, fatigue: 4.2 },
    { shift: 'Evening (14-22)', avgStress: 4.8, avgHR: 79, fatigue: 3.8 },
    { shift: 'Night (22-6)', avgStress: 3.9, avgHR: 71, fatigue: 5.2 },
  ];

  const stats = {
    avgHeartRate: 78,
    avgStress: 4.2,
    totalAlerts: 127,
    avgDutyHours: 8.4,
    complianceRate: 94,
    fatigueRiskOfficers: 23,
  };

  return (
    <div className="h-full flex flex-col gap-4 animate-fade-in overflow-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-primary" />
            Analytics & Reports
          </h2>
          <p className="text-muted-foreground">Strategic insights for workforce health management and operational planning</p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={timeRange} onValueChange={setTimeRange}>
            <SelectTrigger className="w-36">
              <Calendar className="w-4 h-4 mr-2" />
              <SelectValue placeholder="Time Range" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="today">Today</SelectItem>
              <SelectItem value="week">This Week</SelectItem>
              <SelectItem value="month">This Month</SelectItem>
              <SelectItem value="quarter">This Quarter</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" className="gap-2">
            <Download className="w-4 h-4" />
            Export PDF
          </Button>
          <Button variant="outline" className="gap-2">
            <Download className="w-4 h-4" />
            Export CSV
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-6 gap-4">
        <Card>
          <CardContent className="py-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Avg Heart Rate</p>
                <p className="text-2xl font-bold font-mono">{stats.avgHeartRate}</p>
                <div className="flex items-center text-xs text-success">
                  <TrendingDown className="w-3 h-3 mr-1" />
                  -2% from last week
                </div>
              </div>
              <Heart className="w-8 h-8 text-destructive opacity-50" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Avg Stress Level</p>
                <p className="text-2xl font-bold font-mono">{stats.avgStress}/10</p>
                <div className="flex items-center text-xs text-warning">
                  <TrendingUp className="w-3 h-3 mr-1" />
                  +0.3 from last week
                </div>
              </div>
              <Activity className="w-8 h-8 text-warning opacity-50" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Total Alerts</p>
                <p className="text-2xl font-bold font-mono">{stats.totalAlerts}</p>
                <div className="flex items-center text-xs text-success">
                  <TrendingDown className="w-3 h-3 mr-1" />
                  -15% from last week
                </div>
              </div>
              <AlertTriangle className="w-8 h-8 text-destructive opacity-50" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Avg Duty Hours</p>
                <p className="text-2xl font-bold font-mono">{stats.avgDutyHours}h</p>
                <div className="flex items-center text-xs text-muted-foreground">
                  No change
                </div>
              </div>
              <Clock className="w-8 h-8 text-primary opacity-50" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Compliance Rate</p>
                <p className="text-2xl font-bold font-mono">{stats.complianceRate}%</p>
                <div className="flex items-center text-xs text-success">
                  <TrendingUp className="w-3 h-3 mr-1" />
                  +2% from last week
                </div>
              </div>
              <Users className="w-8 h-8 text-success opacity-50" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Fatigue Risk</p>
                <p className="text-2xl font-bold font-mono text-destructive">{stats.fatigueRiskOfficers}</p>
                <div className="flex items-center text-xs text-muted-foreground">
                  Officers at risk
                </div>
              </div>
              <Activity className="w-8 h-8 text-destructive opacity-50" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="health">Health Trends</TabsTrigger>
          <TabsTrigger value="stations">Station Comparison</TabsTrigger>
          <TabsTrigger value="shifts">Shift Analysis</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4 mt-4">
          <div className="grid grid-cols-2 gap-4">
            {/* Weekly Trends */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Weekly Activity Trends</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-[300px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={weeklyData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis dataKey="day" stroke="hsl(var(--muted-foreground))" />
                      <YAxis stroke="hsl(var(--muted-foreground))" />
                      <Tooltip 
                        contentStyle={{ 
                          backgroundColor: 'hsl(var(--card))', 
                          border: '1px solid hsl(var(--border))',
                          borderRadius: '8px'
                        }} 
                      />
                      <Area 
                        type="monotone" 
                        dataKey="activeOfficers" 
                        stroke="hsl(var(--primary))" 
                        fill="hsl(var(--primary) / 0.2)" 
                        name="Active Officers"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            {/* Status Distribution */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Current Status Distribution</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-[300px] flex items-center">
                  <ResponsiveContainer width="60%" height="100%">
                    <PieChart>
                      <Pie
                        data={statusDistribution}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={100}
                        paddingAngle={2}
                        dataKey="value"
                      >
                        {statusDistribution.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="flex-1 space-y-3">
                    {statusDistribution.map(item => (
                      <div key={item.name} className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="w-3 h-3 rounded-full" style={{ backgroundColor: item.color }} />
                          <span className="text-sm">{item.name}</span>
                        </div>
                        <span className="font-mono font-bold">{item.value}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Hourly Pattern */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">24-Hour Activity Pattern</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-[250px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={hourlyData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="hour" stroke="hsl(var(--muted-foreground))" />
                    <YAxis stroke="hsl(var(--muted-foreground))" />
                    <Tooltip 
                      contentStyle={{ 
                        backgroundColor: 'hsl(var(--card))', 
                        border: '1px solid hsl(var(--border))',
                        borderRadius: '8px'
                      }} 
                    />
                    <Legend />
                    <Line 
                      type="monotone" 
                      dataKey="activeOfficers" 
                      stroke="hsl(var(--primary))" 
                      name="Active Officers"
                      strokeWidth={2}
                    />
                    <Line 
                      type="monotone" 
                      dataKey="avgHeartRate" 
                      stroke="#DC2626" 
                      name="Avg Heart Rate"
                      strokeWidth={2}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="health" className="space-y-4 mt-4">
          <div className="grid grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Heart Rate Distribution</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-[300px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={weeklyData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis dataKey="day" stroke="hsl(var(--muted-foreground))" />
                      <YAxis stroke="hsl(var(--muted-foreground))" domain={[60, 100]} />
                      <Tooltip 
                        contentStyle={{ 
                          backgroundColor: 'hsl(var(--card))', 
                          border: '1px solid hsl(var(--border))',
                          borderRadius: '8px'
                        }} 
                      />
                      <Bar dataKey="avgHeartRate" fill="#DC2626" name="Avg Heart Rate" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Stress Level Trends</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-[300px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={weeklyData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis dataKey="day" stroke="hsl(var(--muted-foreground))" />
                      <YAxis stroke="hsl(var(--muted-foreground))" domain={[0, 10]} />
                      <Tooltip 
                        contentStyle={{ 
                          backgroundColor: 'hsl(var(--card))', 
                          border: '1px solid hsl(var(--border))',
                          borderRadius: '8px'
                        }} 
                      />
                      <Area 
                        type="monotone" 
                        dataKey="avgStress" 
                        stroke="#FACC15" 
                        fill="#FACC15" 
                        fillOpacity={0.3}
                        name="Avg Stress"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="stations" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Station-wise Performance</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-[400px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stationData} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis type="number" stroke="hsl(var(--muted-foreground))" />
                    <YAxis dataKey="name" type="category" stroke="hsl(var(--muted-foreground))" width={100} />
                    <Tooltip 
                      contentStyle={{ 
                        backgroundColor: 'hsl(var(--card))', 
                        border: '1px solid hsl(var(--border))',
                        borderRadius: '8px'
                      }} 
                    />
                    <Legend />
                    <Bar dataKey="officers" fill="hsl(var(--primary))" name="Officers" radius={[0, 4, 4, 0]} />
                    <Bar dataKey="alertsThisWeek" fill="#DC2626" name="Alerts" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="shifts" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Shift Comparison Analysis</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-[350px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={shiftData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="shift" stroke="hsl(var(--muted-foreground))" />
                    <YAxis stroke="hsl(var(--muted-foreground))" />
                    <Tooltip 
                      contentStyle={{ 
                        backgroundColor: 'hsl(var(--card))', 
                        border: '1px solid hsl(var(--border))',
                        borderRadius: '8px'
                      }} 
                    />
                    <Legend />
                    <Bar dataKey="avgStress" fill="#FACC15" name="Avg Stress" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="fatigue" fill="#DC2626" name="Fatigue Score" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default AnalyticsReports;
