import { DashboardLayout } from '@/components/layout/DashboardLayout';
import AnalyticsReports from '@/components/analytics/AnalyticsReports';

const Analytics = () => {
  return (
    <DashboardLayout title="Analytics Center">
      <AnalyticsReports />
    </DashboardLayout>
  );
};

export default Analytics;
