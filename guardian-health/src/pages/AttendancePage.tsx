import AttendanceDuty from "@/components/attendance/AttendanceDuty";
import { DashboardLayout } from "@/components/layout/DashboardLayout";

const AttendancePage = () => {
  return (
    <DashboardLayout title="Attendance & Duty">
      <AttendanceDuty />
    </DashboardLayout>
  );
};
export default AttendancePage;
