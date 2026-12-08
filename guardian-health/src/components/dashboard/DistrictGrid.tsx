import { useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { MapPin, Users, Watch, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useNavigate } from 'react-router-dom';
import { useDistrictsQuery } from '@/lib/query';
import type { DashboardDistrictMeta } from '@/lib/api';
import { isSuperAdmin, isDivisionHead } from '@/types/auth';

interface DistrictGridProps {
  districts?: DashboardDistrictMeta[];
}

export const DistrictGrid = ({ districts: initialDistricts }: DistrictGridProps) => {
  const navigate = useNavigate();
  const { user, setViewScope } = useAuth();
  const districtsQuery = useDistrictsQuery();

  const districts = useMemo(() => {
    const allDistricts = initialDistricts ?? districtsQuery.data?.districts ?? [];
    return isDivisionHead(user?.role)
      ? allDistricts.filter((district) => district.id === user.districtId)
      : allDistricts;
  }, [districtsQuery.data?.districts, initialDistricts, user?.districtId, user?.role]);

  const openScopedDashboard = async (item: any) => {
    if (isDivisionHead(user?.role)) {
      await setViewScope({ subdistrictId: item.id });
      navigate('/dashboard');
      return;
    }

    if (isSuperAdmin(user?.role) && 'subdistricts' in item) {
      await setViewScope({ districtId: item.id });
      navigate('/dashboard');
    }
  };

  return (
    <div className="bg-card rounded-xl border border-border p-5">
      <h3 className="text-sm font-bold text-foreground uppercase tracking-wider mb-4">
        {isDivisionHead(user?.role) ? 'Subdistrict Overview' : 'District Overview'}
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 gap-3">
        {(isDivisionHead(user?.role)
          ? districts.length > 0 ? districts[0].subdistricts : []
          : districts
        ).map((item) => (
          <div
            key={item.id}
            onClick={() => void openScopedDashboard(item)}
            className="p-4 rounded-lg border border-border hover:border-primary/30 hover:shadow-sm transition-all cursor-pointer group"
          >
            <div className="flex items-center gap-2 mb-3">
              <MapPin className="w-4 h-4 text-primary" />
              <h4 className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">{item.name}</h4>
              {'subdistricts' in item && <span className="text-[10px] text-muted-foreground ml-auto">{item.subdistricts.length} sub</span>}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="text-center">
                <Users className="w-3.5 h-3.5 mx-auto text-muted-foreground mb-1" />
                <p className="text-sm font-bold text-foreground">{item.personnel}</p>
                <p className="text-[10px] text-muted-foreground">Personnel</p>
              </div>
              <div className="text-center">
                <Watch className="w-3.5 h-3.5 mx-auto text-muted-foreground mb-1" />
                <p className="text-sm font-bold text-foreground">{item.devices}</p>
                <p className="text-[10px] text-muted-foreground">Devices</p>
              </div>
              <div className="text-center">
                <AlertTriangle className={cn('w-3.5 h-3.5 mx-auto mb-1', item.alerts > 0 ? 'text-warning' : 'text-success')} />
                <p className={cn('text-sm font-bold', item.alerts > 0 ? 'text-warning' : 'text-success')}>{item.alerts}</p>
                <p className="text-[10px] text-muted-foreground">Alerts</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
