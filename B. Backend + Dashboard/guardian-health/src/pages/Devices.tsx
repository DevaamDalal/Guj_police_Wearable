import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Battery, Wifi, WifiOff, Clock, Cpu } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useDevicesQuery } from '@/lib/query';

const Devices = () => {
  const devicesQuery = useDevicesQuery();
  const devices = devicesQuery.data?.devices ?? [];

  return (
    <DashboardLayout title="Device Management">
      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-border bg-muted/50">
                <th className="text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider px-5 py-3">Device ID</th>
                <th className="text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider px-5 py-3">Assigned To</th>
                <th className="text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider px-5 py-3">Status</th>
                <th className="text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider px-5 py-3">Battery</th>
                <th className="text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider px-5 py-3">Firmware</th>
                <th className="text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider px-5 py-3">Last Sync</th>
              </tr>
            </thead>
            <tbody>
              {devices.map((device) => (
                <tr key={device.id} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                  <td className="px-5 py-4 text-sm font-mono font-semibold text-foreground">
                    {device.id}
                    {device.name && (
                      <span className="block font-sans font-normal text-xs text-muted-foreground">{device.name}</span>
                    )}
                  </td>
                  <td className="px-5 py-4 text-sm text-foreground">{device.assignedTo}</td>
                  <td className="px-5 py-4">
                    <span className={cn(
                      'inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full',
                      device.status === 'online' ? 'bg-success/10 text-success' : 'bg-muted text-muted-foreground'
                    )}>
                      {device.status === 'online' ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                      {device.status}
                    </span>
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-2">
                      <Battery className={cn('w-4 h-4', device.battery < 40 ? 'text-warning' : 'text-success')} />
                      <span className="text-sm text-foreground">{device.battery}%</span>
                    </div>
                  </td>
                  <td className="px-5 py-4">
                    <span className="text-xs font-mono text-muted-foreground flex items-center gap-1">
                      <Cpu className="w-3 h-3" /> {device.firmware}
                    </span>
                  </td>
                  <td className="px-5 py-4">
                    <span className="text-xs text-muted-foreground flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {device.lastSync}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default Devices;
