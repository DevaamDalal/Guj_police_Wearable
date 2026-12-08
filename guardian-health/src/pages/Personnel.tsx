import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { useAuth } from '@/contexts/AuthContext';
import { Heart, Droplets, Battery, Thermometer, Wifi, WifiOff, Search, Plus, Download, MapPin } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { toast } from '@/hooks/use-toast';
import { TricolorLoaderInline, TricolorLoaderOverlay } from '@/components/ui/tricolor-loader';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query';
import { useLivePersonnel } from '@/hooks/useLivePersonnel';
import { Link } from 'react-router-dom';
import { OfficerRouteDialog } from '@/components/map/OfficerRouteDialog';
import { isDivisionHead, isStationScoped, ROLE_LABELS, creatableRoles, type UserRole } from '@/types/auth';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

// Recently-active vs. stale is a distinction within the "offline" status bucket:
// the backend only reports lastSeenSeconds once data is already past its staleness
// window, so anything under this cutoff still reads as recently active rather than stale.
const RECENTLY_ACTIVE_CUTOFF_SECONDS = 15 * 60;

/** Live Data > Recently Active > Stale Data > No Data, lowest rank sorts first. */
const activityTier = (person: { status: string; lastSeenSeconds?: number | null }): number => {
  if (person.status !== 'offline') return 0; // Live Data
  if (person.lastSeenSeconds === null || person.lastSeenSeconds === undefined) return 3; // No Data
  return person.lastSeenSeconds <= RECENTLY_ACTIVE_CUTOFF_SECONDS ? 1 : 2; // Recently Active / Stale Data
};

const Personnel = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [updating, setUpdating] = useState(false);
  const officersQuery = useLivePersonnel({ transport: 'polling', pollingIntervalMs: 3000 });
  const [selectedMapOfficer, setSelectedMapOfficer] = useState<any | null>(null);

  // New officer invite — an admin only assigns an email address
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('SUBDISTRICT_OFFICER');

  const createOfficerMutation = useMutation({
    mutationFn: api.users.create,
  });

  const personnel = useMemo(() => officersQuery.data?.officers ?? [], [officersQuery.data?.officers]);
  const loading = officersQuery.isLoading;

  const filtered = useMemo(() => {
    const base = !search
      ? personnel
      : personnel.filter((person) => {
          const searchValue = search.toLowerCase();
          return (
            person.name.toLowerCase().includes(searchValue) ||
            person.badgeId.toLowerCase().includes(searchValue) ||
            person.subdistrict.toLowerCase().includes(searchValue) ||
            person.station.toLowerCase().includes(searchValue)
          );
        });
    return [...base].sort((a, b) => {
      const tierDiff = activityTier(a) - activityTier(b);
      if (tierDiff !== 0) return tierDiff;
      return (a.lastSeenSeconds ?? Infinity) - (b.lastSeenSeconds ?? Infinity);
    });
  }, [personnel, search]);

  const handleAddOfficer = async () => {
    const email = newEmail.trim();
    if (!email || !user?.stationId) return;

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      toast({ title: 'Invalid email', description: 'Enter a valid email address.', variant: 'destructive' });
      return;
    }

    setUpdating(true);
    try {
      const result = await createOfficerMutation.mutateAsync({
        email,
        role: newRole,
        stationId: user.stationId,
      });

      toast({
        title: result.inviteEmailSent ? 'Invite sent' : 'Officer account created',
        description: result.inviteEmailSent
          ? `${email} has been emailed a setup link for ${user.subdistrict}.`
          : `Account created, but the invite email could not be sent${result.inviteEmailError ? `: ${result.inviteEmailError}` : ''}.`,
        variant: result.inviteEmailSent ? undefined : 'destructive',
      });

      setNewEmail('');
      setShowAddForm(false);
      await queryClient.invalidateQueries({ queryKey: queryKeys.personnel.officers });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to add officer';
      toast({ title: 'Error', description: message, variant: 'destructive' });
    } finally {
      setUpdating(false);
    }
  };

  const handleExportCSV = async () => {
    const header = ['Name', 'Karmyogi ID', 'District', 'Subdistrict', 'Station', 'Status', 'HeartRate', 'SpO2', 'Temperature', 'Battery', 'DeviceId'];
    const rows = filtered.map((person) => [
      person.name,
      person.badgeId,
      person.district,
      person.subdistrict,
      person.station,
      person.status,
      String(person.heartRate),
      String(person.spo2),
      String(person.temperature),
      String(person.batteryLevel),
      person.deviceId,
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((value) => {
        const text = value ?? '';
        if (text.includes(',') || text.includes('"') || text.includes('\n')) {
          return `"${text.replace(/"/g, '""')}"`;
        }
        return text;
      }).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'personnel.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const isSubdistrictManager = isStationScoped(user?.role);

  return (
    <DashboardLayout title={`Personnel${isSubdistrictManager ? ` — ${user?.subdistrict}` : isDivisionHead(user?.role) ? ` — ${user?.district} District` : ''}`}>
      {updating && <TricolorLoaderOverlay message="Updating personnel data..." />}
      {loading ? (
        <TricolorLoaderInline message="Loading personnel data..." />
      ) : (
        <div className="space-y-4">
          {/* Search & Actions Bar */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search by name, badge, subdistrict, or station..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <span className="text-sm text-muted-foreground">{filtered.length} personnel</span>

            {isSubdistrictManager && (
              <Button size="sm" variant="outline" onClick={() => setShowAddForm(!showAddForm)} className="gap-2">
                <Plus className="w-4 h-4" />
                Invite Officer
              </Button>
            )}

            <Button size="sm" variant="ghost" onClick={handleExportCSV} className="gap-2">
              <Download className="w-4 h-4" />
              Export CSV
            </Button>
          </div>

          {/* Add Officer Form — Subdistrict Manager Only */}
          {showAddForm && isSubdistrictManager && (
            <div className="bg-card border border-border rounded-xl p-5 space-y-4 animate-fade-in">
              <h3 className="font-semibold text-foreground">Invite New Officer to {user?.subdistrict}</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="text-sm text-muted-foreground mb-1 block">Email Address *</label>
                  <Input
                    type="email"
                    placeholder="officer@suratpolice.gov.in"
                    value={newEmail}
                    onChange={e => setNewEmail(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-sm text-muted-foreground mb-1 block">Role *</label>
                  <Select value={newRole} onValueChange={value => setNewRole(value as UserRole)}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select role" />
                    </SelectTrigger>
                    <SelectContent>
                      {creatableRoles(user?.role).map(role => (
                        <SelectItem key={role} value={role}>{ROLE_LABELS[role]}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                District: {user?.district} • Subdistrict: {user?.subdistrict}. The officer receives an
                email invite and fills in their own name, Karmyogi ID and password.
              </p>
              <div className="flex gap-2">
                <Button size="sm" onClick={handleAddOfficer} disabled={!newEmail.trim() || updating}>
                  {updating ? 'Sending...' : 'Send Invite'}
                </Button>
                <Button size="sm" variant="outline" onClick={() => setShowAddForm(false)}>Cancel</Button>
              </div>
            </div>
          )}

          {/* Personnel Grid */}
          {filtered.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-muted-foreground">No personnel found{search ? ` for "${search}"` : ' in your scope'}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filtered.map((person) => (
                <Link to={`/officer/${person.userId ?? person.id}`} key={person.userId ?? person.id} className="bg-card border border-border rounded-xl p-5 hover:shadow-md transition-all animate-fade-in group block">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="text-sm font-bold text-foreground">{person.name}</h3>
                      <p className="text-xs text-muted-foreground">Karmyogi {person.badgeId} • {person.subdistrict}</p>
                      {person.lastSeenSeconds !== null && person.lastSeenSeconds !== undefined ? (
                        <p className="text-[11px] text-muted-foreground mt-0.5">Last seen {person.lastSeenSeconds}s ago</p>
                      ) : person.status !== 'offline' ? (
                        <p className="text-[11px] text-success mt-0.5">Live</p>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-muted-foreground hover:text-primary rounded-full"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setSelectedMapOfficer({
                            id: person.userId ?? person.id,
                            name: person.name,
                            badgeId: person.badgeId,
                            station: person.station,
                            status: person.status,
                          });
                        }}
                        title="View Location History"
                      >
                        <MapPin className="w-4 h-4 text-primary" />
                      </Button>
                      <div className={cn(
                        'flex items-center gap-1.5 px-2 py-1 rounded-full text-xs font-medium',
                        person.status === 'offline' ? 'bg-muted text-muted-foreground' : 'bg-success/10 text-success'
                      )}>
                        {person.status === 'offline' ? <WifiOff className="w-3 h-3" /> : <Wifi className="w-3 h-3" />}
                        {person.lastSeenSeconds !== null && person.lastSeenSeconds !== undefined ? 'stale' : person.status}
                      </div>
                    </div>
                  </div>

                  {person.status !== 'offline' || (person.lastSeenSeconds !== null && person.lastSeenSeconds !== undefined) ? (
                    <div className="grid grid-cols-3 gap-3">
                      <div className="text-center p-2 rounded-lg bg-muted/50">
                        <Heart className={cn('w-4 h-4 mx-auto mb-1', person.heartRate > 100 ? 'text-destructive' : 'text-success')} />
                        <p className={cn('text-sm font-bold', person.heartRate > 100 ? 'text-destructive' : 'text-foreground')}>{person.heartRate}</p>
                        <p className="text-[10px] text-muted-foreground">BPM</p>
                      </div>
                      <div className="text-center p-2 rounded-lg bg-muted/50">
                        <Droplets className={cn('w-4 h-4 mx-auto mb-1', person.spo2 < 95 ? 'text-warning' : 'text-success')} />
                        <p className={cn('text-sm font-bold', person.spo2 < 95 ? 'text-warning' : 'text-foreground')}>{person.spo2}%</p>
                        <p className="text-[10px] text-muted-foreground">SpO2</p>
                      </div>
                      <div className="text-center p-2 rounded-lg bg-muted/50">
                        <Thermometer className={cn('w-4 h-4 mx-auto mb-1', person.temperature > 38.5 ? 'text-destructive' : person.temperature < 36 ? 'text-warning' : 'text-success')} />
                        <p className={cn('text-sm font-bold', person.temperature > 38.5 ? 'text-destructive' : person.temperature < 36 ? 'text-warning' : 'text-foreground')}>{person.temperature.toFixed(1)}°C</p>
                        <p className="text-[10px] text-muted-foreground">Temp</p>
                      </div>
                    </div>
                  ) : (
                    <div className="text-center py-4 text-sm text-muted-foreground">Device offline</div>
                  )}

                  <div className="flex justify-between items-center mt-3">
                    <p className="text-[11px] text-muted-foreground">Device: {person.deviceId} • Station: {person.station}</p>
                    <div className="text-right">
                      <p className="text-xs font-bold text-foreground">{person.batteryLevel}%</p>
                      <p className="text-[10px] text-muted-foreground">Battery</p>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Officer Route Dialog */}
      <OfficerRouteDialog
        officer={selectedMapOfficer}
        open={!!selectedMapOfficer}
        onOpenChange={(open) => !open && setSelectedMapOfficer(null)}
      />
    </DashboardLayout>
  );
};

export default Personnel;
