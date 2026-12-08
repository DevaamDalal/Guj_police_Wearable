import { useState, useEffect, useMemo } from 'react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { useAuth } from '@/contexts/AuthContext';
import KPICard from '@/components/dashboard/KPICard';
import { AlertFeed } from '@/components/dashboard/AlertFeed';
import { MapPin, Users, Watch, AlertTriangle, ChevronRight, ArrowLeft } from 'lucide-react';
import { cn } from '@/lib/utils';
import { TricolorLoaderInline } from '@/components/ui/tricolor-loader';
import { useNavigate } from 'react-router-dom';
import { useDistrictsQuery } from '@/lib/query';
import { isSuperAdmin, isDivisionHead } from '@/types/auth';

type Subdistrict = {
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
};

type District = {
  id: string;
  name: string;
  personnel: number;
  devices: number;
  alerts: number;
  onlineRate: number;
  subdistricts: Subdistrict[];
};

const DistrictOverview = () => {
  const navigate = useNavigate();
  const { user, setViewScope } = useAuth();
  const [selectedDistrict, setSelectedDistrict] = useState<District | null>(null);
  const districtsQuery = useDistrictsQuery();

  const districts = useMemo(() => {
    const allDistricts = (districtsQuery.data?.districts ?? []) as District[];
    return isDivisionHead(user?.role)
      ? allDistricts.filter((district) => district.id === user.districtId)
      : allDistricts;
  }, [districtsQuery.data?.districts, user?.districtId, user?.role]);

  const loading = districtsQuery.isLoading;

  useEffect(() => {
    if (isDivisionHead(user?.role) && districts.length > 0) {
      setSelectedDistrict(districts[0]);
    }
  }, [districts, user?.role]);

  const isDistrictManager = isDivisionHead(user?.role);
  const isAdmin = isSuperAdmin(user?.role);

  const handleBack = () => {
    if (selectedDistrict && isAdmin) {
      setSelectedDistrict(null);
    }
  };

  const openAsSubdistrict = async (subdistrictId: string) => {
    await setViewScope({ subdistrictId });
    navigate('/dashboard');
  };

  if (selectedDistrict) {
    return (
      <DashboardLayout title={`${selectedDistrict.name} District`}>
        {isAdmin && (
          <button onClick={handleBack} className="flex items-center gap-2 text-sm text-primary hover:underline mb-4">
            <ArrowLeft className="w-4 h-4" /> Back to All Districts
          </button>
        )}
        {loading ? (
          <TricolorLoaderInline message="Loading district data..." />
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <KPICard title="Personnel" value={selectedDistrict.personnel} icon={Users} subtitle={`${selectedDistrict.subdistricts.length} subdistricts`} />
              <KPICard title="Active Devices" value={selectedDistrict.devices} icon={Watch} variant="success" subtitle="Connected in scope" />
              <KPICard title="Active Alerts" value={selectedDistrict.alerts} icon={AlertTriangle} variant="destructive" />
            </div>

            <div className="bg-card rounded-xl border border-border p-5">
              <h3 className="text-sm font-bold text-foreground uppercase tracking-wider mb-4">
                Subdistricts — Click to view live dashboard
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {selectedDistrict.subdistricts.map((subdistrict) => (
                  <button
                    key={subdistrict.id}
                    onClick={() => void openAsSubdistrict(subdistrict.id)}
                    className="p-4 rounded-lg border border-border hover:border-primary/40 hover:shadow-md transition-all text-left group bg-background"
                  >
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-primary" />
                        <h4 className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">{subdistrict.name}</h4>
                      </div>
                      <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div className="text-center">
                        <Users className="w-3.5 h-3.5 mx-auto text-muted-foreground mb-1" />
                        <p className="text-sm font-bold text-foreground">{subdistrict.personnel}</p>
                        <p className="text-[10px] text-muted-foreground">Personnel</p>
                      </div>
                      <div className="text-center">
                        <Watch className="w-3.5 h-3.5 mx-auto text-muted-foreground mb-1" />
                        <p className="text-sm font-bold text-foreground">{subdistrict.devices}</p>
                        <p className="text-[10px] text-muted-foreground">Devices</p>
                      </div>
                      <div className="text-center">
                        <AlertTriangle className={cn('w-3.5 h-3.5 mx-auto mb-1', subdistrict.alerts > 0 ? 'text-warning' : 'text-success')} />
                        <p className={cn('text-sm font-bold', subdistrict.alerts > 0 ? 'text-warning' : 'text-success')}>{subdistrict.alerts}</p>
                        <p className="text-[10px] text-muted-foreground">Alerts</p>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-2">
              <AlertFeed />
            </div>
          </div>
        )}
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout title="District Overview">
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <KPICard title="Total Personnel" value={districts.reduce((sum, district) => sum + district.personnel, 0)} icon={Users} subtitle="Across districts" />
          <KPICard title="Active Devices" value={districts.reduce((sum, district) => sum + district.devices, 0)} icon={Watch} variant="success" />
          <KPICard title="Active Alerts" value={districts.reduce((sum, district) => sum + district.alerts, 0)} icon={AlertTriangle} variant="destructive" />
        </div>

        <div className="bg-card rounded-xl border border-border p-5">
          <h3 className="text-sm font-bold text-foreground uppercase tracking-wider mb-4">
            Surat Rural District — Select a district
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {districts.map((district) => (
              <button
                key={district.id}
                onClick={() => setSelectedDistrict(district)}
                className="p-5 rounded-xl border border-border hover:border-primary/40 hover:shadow-lg transition-all text-left group bg-background"
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-primary/10">
                      <MapPin className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <h4 className="text-base font-bold text-foreground group-hover:text-primary transition-colors">{district.name}</h4>
                      <p className="text-xs text-muted-foreground">{district.subdistricts.length} subdistricts</p>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-muted-foreground group-hover:text-primary transition-colors" />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div className="text-center">
                    <p className="text-lg font-bold text-foreground">{district.personnel}</p>
                    <p className="text-[10px] text-muted-foreground">Personnel</p>
                  </div>
                  <div className="text-center">
                    <p className="text-lg font-bold text-foreground">{district.devices}</p>
                    <p className="text-[10px] text-muted-foreground">Devices</p>
                  </div>
                  <div className="text-center">
                    <p className={cn('text-lg font-bold', district.alerts > 0 ? 'text-warning' : 'text-success')}>{district.alerts}</p>
                    <p className="text-[10px] text-muted-foreground">Alerts</p>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default DistrictOverview;
