import { useMemo } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { SubdistrictLiveDashboard } from '@/components/dashboard/SubdistrictLiveDashboard';
import { useAuth } from '@/contexts/AuthContext';
import { TricolorLoaderInline } from '@/components/ui/tricolor-loader';
import { useDashboardMetaQuery } from '@/lib/query';

const SubdistrictDashboard = () => {
    const { user } = useAuth();
    const dashboardQuery = useDashboardMetaQuery();

    const subdistrict = useMemo(() => {
        const districts = dashboardQuery.data?.districts ?? [];
        const allSubdistricts = districts.flatMap((district) => district.subdistricts);
        return allSubdistricts.find((item) => item.id === user?.subdistrictId) || null;
    }, [dashboardQuery.data?.districts, user?.subdistrictId]);

    const loading = dashboardQuery.isLoading;

    const resolvedSubdistrict = subdistrict as {
        id: string;
        name: string;
        districtId: string;
        personnel: number;
        devices: number;
        alerts: number;
        onlineRate: number;
        stations: Array<{
            id: string;
            name: string;
            subdistrictId: string;
            personnel: number;
            devices: number;
            alerts: number;
            onlineRate: number;
        }>;
    } | null;

    return (
        <DashboardLayout title={user?.station ? `${user.station} Station Live Monitoring` : 'Subdistrict Live Monitoring'}>
            {loading || !subdistrict ? (
                <TricolorLoaderInline message="Loading dashboard data..." />
            ) : (
                <SubdistrictLiveDashboard subdistrict={resolvedSubdistrict} />
            )}
        </DashboardLayout>
    );
};

export default SubdistrictDashboard;
