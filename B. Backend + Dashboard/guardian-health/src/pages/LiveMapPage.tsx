import LiveDistrictMap from "@/components/map/LiveDistrictMap";
import { DashboardLayout } from "@/components/layout/DashboardLayout";

const LiveMapPage = () => {
  return (
    <DashboardLayout title="Live Map">
      <div className="h-[calc(100vh-10rem)] w-full">
        <LiveDistrictMap />
      </div>
    </DashboardLayout>
  );
};
export default LiveMapPage;
