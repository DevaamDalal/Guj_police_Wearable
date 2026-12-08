import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { AlertFeed } from '@/components/dashboard/AlertFeed';
import { DistrictGrid } from '@/components/dashboard/DistrictGrid';
import { useAuth } from '@/contexts/AuthContext';
import { Users, Watch, AlertTriangle, TrendingUp } from 'lucide-react';
import DetailedKPICard from '@/components/dashboard/DetailedKPICard';
import DetailedQuickStats from '@/components/dashboard/DetailedQuickStats';
import { TricolorLoaderInline } from '@/components/ui/tricolor-loader';
import { useMemo } from 'react';
import { useDashboardMetaQuery } from '@/lib/query';
import { isSuperAdmin, isDivisionHead, isStationScoped } from '@/types/auth';

const Dashboard = () => {
  const { user } = useAuth();
  const dashboardQuery = useDashboardMetaQuery();

  const visibleDistricts = useMemo(() => {
    return dashboardQuery.data?.districts ?? [];
  }, [dashboardQuery.data?.districts]);

  const subdistrictCount = useMemo(
    () => visibleDistricts.reduce((sum, district) => sum + district.subdistricts.length, 0),
    [visibleDistricts],
  );

  const kpis = useMemo(() => {
    const summary = dashboardQuery.data?.summary;
    return {
      totalPersonnel: summary?.totalPersonnel ?? 0,
      activeDevices: summary?.activeDevices ?? 0,
      activeAlerts: summary?.activeAlerts ?? 0,
      riskIndex: summary?.riskIndex ?? 0,
    };
  }, [dashboardQuery.data?.summary]);

  const loading = dashboardQuery.isLoading;

  const getPersonnelSubtitle = () => {
    if (isSuperAdmin(user?.role) || isDivisionHead(user?.role)) {
      return `Across ${subdistrictCount} subdistricts`;
    }
    return `In ${user?.subdistrict}`;
  };

  return (
    <DashboardLayout title={
      isStationScoped(user?.role) ? `${user?.subdistrict} Live Monitoring` :
        isDivisionHead(user?.role) ? `${user?.district} District Dashboard` :
          'Command Center'
    }>
      {loading ? (
        <TricolorLoaderInline message="Loading dashboard data..." />
      ) : (
        <div className="space-y-6">
          {/* KPI Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <DetailedKPICard
              title="Total Personnel"
              value={kpis.totalPersonnel}
              subtitle={getPersonnelSubtitle()}
              icon={Users}
              status="neutral"
            />
            <DetailedKPICard
              title="Active Devices"
              value={kpis.activeDevices}
              subtitle="Connected in scope"
              icon={Watch}
              status="normal"
            />
            <DetailedKPICard
              title="Active Alerts"
              value={kpis.activeAlerts}
              subtitle={`${kpis.activeAlerts > 0 ? kpis.activeAlerts + ' alerts' : 'All clear'}`}
              icon={AlertTriangle}
              status={kpis.activeAlerts > 0 ? 'critical' : 'normal'}
            />
            <DetailedKPICard
              title="Risk Index"
              value={`${kpis.riskIndex}%`}
              subtitle="Warning + critical share"
              icon={TrendingUp}
              status={kpis.riskIndex > 20 ? 'warning' : 'normal'}
            />
          </div>

          {/* Health Distribution Stats */}
          {(isSuperAdmin(user?.role) || isDivisionHead(user?.role)) && dashboardQuery.data?.healthDistribution && (
            <DetailedQuickStats healthDistribution={dashboardQuery.data?.healthDistribution} />
          )}

          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            <div className="lg:col-span-3">
              <DistrictGrid districts={visibleDistricts} />
            </div>
            <div className="lg:col-span-2">
              <AlertFeed />
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
};

export default Dashboard;
