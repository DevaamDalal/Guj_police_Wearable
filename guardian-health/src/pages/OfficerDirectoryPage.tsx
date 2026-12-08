import { DashboardLayout } from '@/components/layout/DashboardLayout';
import OfficersDirectory from '@/components/officers/OfficersDirectory';

const OfficerDirectoryPage = () => {
    return (
        <DashboardLayout title="Officers Directory">
            <div className="h-[calc(100vh-12rem)]">
                <OfficersDirectory />
            </div>
        </DashboardLayout>
    );
};

export default OfficerDirectoryPage;
