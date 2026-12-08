/**
 * Dashboard Overview Component
 * 
 * This is the main dashboard component that displays real-time monitoring data.
 * It uses the useLiveData hook to poll for updates every 3 seconds.
 */

import { 
  Users, 
  Activity, 
  AlertTriangle, 
  Heart, 
  Shield,
  Clock,
  Pause,
  Play,
  RefreshCw,
  Wifi,
  WifiOff
} from "lucide-react";
import KPICard from "./KPICard";
import AlertsFeed from "./AlertsFeed";
import ActivityChart from "./ActivityChart";
import OfficerStatusTable from "./OfficerStatusTable";
import QuickStats from "./QuickStats";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useLiveData } from "@/hooks/useLiveData";
import { cn } from "@/lib/utils";

const DashboardOverview = () => {
  /**
   * Live data hook - polls every 3 seconds for new data
   */
  const { 
    data, 
    isConnected, 
    isLoading, 
    lastUpdated, 
    isPaused,
    currentRowIndex,
    togglePause,
    refresh 
  } = useLiveData();

  // Show loading state on initial load
  if (isLoading && !data) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-center">
          <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-4 text-primary" />
          <p className="text-muted-foreground">Loading dashboard data...</p>
        </div>
      </div>
    );
  }

  // Destructure data for easier access
  const { kpi, healthDistribution, activityData, officers, alerts } = data || {
    kpi: { totalActive: 0, onDuty: 0, offDuty: 0, criticalStatus: 0, activeSOS: 0, avgHeartRate: 0 },
    healthDistribution: { normal: 0, warning: 0, critical: 0, offline: 0 },
    activityData: [],
    officers: [],
    alerts: [],
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Page Header with Live Status */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Dashboard Overview</h2>
          <p className="text-muted-foreground">Real-time monitoring of Gujarat Police personnel health and status</p>
        </div>
        
        {/* Live Data Controls */}
        <div className="flex items-center gap-3">
          <Badge 
            variant="outline" 
            className={cn(
              "flex items-center gap-2",
              isConnected ? "border-success text-success" : "border-destructive text-destructive"
            )}
          >
            {isConnected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
            {isConnected ? "Live" : "Disconnected"}
          </Badge>
          
          {lastUpdated && (
            <span className="text-xs text-muted-foreground">
              Updated: {lastUpdated.toLocaleTimeString()}
            </span>
          )}
          
          <span className="text-xs text-muted-foreground font-mono">
            Row #{currentRowIndex}
          </span>
          
          <div className="flex gap-1">
            <Button 
              variant="outline" 
              size="icon" 
              className="h-8 w-8"
              onClick={togglePause}
              title={isPaused ? "Resume updates" : "Pause updates"}
            >
              {isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            </Button>
            <Button 
              variant="outline" 
              size="icon" 
              className="h-8 w-8"
              onClick={refresh}
              title="Refresh now"
            >
              <RefreshCw className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* KPI Cards Row - Now using live data */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <KPICard
          title="Total Active"
          value={kpi.totalActive}
          subtitle="Officers monitored"
          icon={Users}
          status="neutral"
        />
        <KPICard
          title="On Duty"
          value={kpi.onDuty}
          subtitle="Currently working"
          icon={Shield}
          status="normal"
          trend={{ value: 5, isPositive: true }}
        />
        <KPICard
          title="Off Duty"
          value={kpi.offDuty}
          subtitle="Resting / Leave"
          icon={Clock}
          status="neutral"
        />
        <KPICard
          title="Critical Status"
          value={kpi.criticalStatus}
          subtitle="Immediate attention"
          icon={AlertTriangle}
          status={kpi.criticalStatus > 0 ? "critical" : "normal"}
        />
        <KPICard
          title="Active SOS"
          value={kpi.activeSOS}
          subtitle="Emergency alerts"
          icon={Activity}
          status={kpi.activeSOS > 0 ? "critical" : "normal"}
        />
        <KPICard
          title="Avg Heart Rate"
          value={kpi.avgHeartRate}
          subtitle="BPM across force"
          icon={Heart}
          status={kpi.avgHeartRate > 90 ? "warning" : "normal"}
        />
      </div>

      {/* Quick Stats - Now using live data */}
      <QuickStats healthDistribution={healthDistribution} />

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Activity Chart - 2 columns - Now using live data */}
        <div className="lg:col-span-2">
          <ActivityChart data={activityData} />
        </div>

        {/* Alerts Feed - 1 column - Now using live data */}
        <div className="lg:col-span-1 h-[400px]">
          <AlertsFeed />
        </div>
      </div>

      {/* Officer Status Table - Now using live data */}
      <div className="h-[400px]">
        <OfficerStatusTable officers={officers} />
      </div>
    </div>
  );
};

export default DashboardOverview;
