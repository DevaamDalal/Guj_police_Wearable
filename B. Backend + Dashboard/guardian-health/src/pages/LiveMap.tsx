import { DashboardLayout } from '@/components/layout/DashboardLayout';
import LiveDistrictMap from '@/components/map/LiveDistrictMap';

const LiveMap = () => {
    return (
        <DashboardLayout title="Live District Map">
            <div className="h-[calc(100vh-12rem)]">
                <LiveDistrictMap />
            </div>
        </DashboardLayout>
    );
};

export default LiveMap;
