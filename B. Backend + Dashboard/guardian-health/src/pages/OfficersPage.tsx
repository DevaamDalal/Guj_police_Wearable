import OfficersDirectory from "@/components/officers/OfficersDirectory";
import { DashboardLayout } from "@/components/layout/DashboardLayout";

const OfficersPage = () => {
  return (
    <DashboardLayout title="Officers Directory">
      <OfficersDirectory />
    </DashboardLayout>
  );
};
export default OfficersPage;
