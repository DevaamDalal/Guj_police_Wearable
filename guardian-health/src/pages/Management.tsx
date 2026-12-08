import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Check, X, Send, ArrowRight, Clock, Shield, Download } from 'lucide-react';
import { useMemo, useState, useEffect } from 'react';
import { cn } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { api, type TransferRecord as TransferRequest } from '@/lib/api';
import { toast } from '@/hooks/use-toast';
import { TricolorLoaderInline, TricolorLoaderOverlay } from '@/components/ui/tricolor-loader';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys, useDistrictsQuery, useOfficersQuery, useTransfersQuery } from '@/lib/query';
import { CreateUserForm } from '@/components/users/CreateUserForm';
import { isSuperAdmin, isDivisionHead, isStationScoped } from '@/types/auth';

const STATUS_LABELS: Record<string, { label: string; class: string }> = {
  pending_district: { label: 'Pending District Approval', class: 'bg-warning/10 text-warning' },
  pending_rural_admin: { label: 'Pending Rural Admin', class: 'bg-info/10 text-info' },
  approved: { label: 'Approved', class: 'bg-success/10 text-success' },
  denied: { label: 'Denied', class: 'bg-destructive/10 text-destructive' },
};

type SubdistrictOption = {
  id: string;
  name: string;
  districtId: string;
  districtName: string;
};

type StationOption = {
  id: string;
  name: string;
  subdistrictId: string;
};

const Management = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [showInitiate, setShowInitiate] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [creatingUser, setCreatingUser] = useState(false);
  const districtsQuery = useDistrictsQuery();
  const transfersQuery = useTransfersQuery();

  const [selectedSource, setSelectedSource] = useState('');
  const [selectedPerson, setSelectedPerson] = useState('');
  const [selectedDest, setSelectedDest] = useState('');
  const [reason, setReason] = useState('');

  const transfers = (transfersQuery.data?.transfers ?? []) as TransferRequest[];

  const subdistricts = useMemo<SubdistrictOption[]>(
    () =>
      (districtsQuery.data?.districts ?? []).flatMap((district) =>
        district.subdistricts.map((subdistrict) => ({
          id: subdistrict.id,
          name: subdistrict.name,
          districtId: district.id,
          districtName: district.name,
        })),
      ),
    [districtsQuery.data?.districts],
  );

  const stations = useMemo<StationOption[]>(
    () =>
      (districtsQuery.data?.districts ?? []).flatMap((district) =>
        district.subdistricts.flatMap((subdistrict) =>
          subdistrict.stations.map((station) => ({
            id: station.id,
            name: station.name,
            subdistrictId: subdistrict.id,
          })),
        ),
      ),
    [districtsQuery.data?.districts],
  );

  const sourceSubdistricts = useMemo(() => {
    if (!user) return [];
    if (isSuperAdmin(user.role)) return subdistricts;
    if (isDivisionHead(user.role)) {
      return subdistricts.filter((subdistrict) => subdistrict.districtId === user.districtId);
    }
    if (isStationScoped(user.role)) {
      return subdistricts.filter((subdistrict) => subdistrict.id === user.subdistrictId);
    }
    return [];
  }, [subdistricts, user]);

  const destSubdistricts = useMemo(
    () => subdistricts.filter((subdistrict) => subdistrict.id !== selectedSource),
    [subdistricts, selectedSource],
  );

  const sourceStationIds = useMemo(
    () => stations.filter((station) => station.subdistrictId === selectedSource).map((station) => station.id),
    [selectedSource, stations],
  );

  const sourceOfficersQuery = useOfficersQuery(sourceStationIds, sourceStationIds.length > 0);

  const personnelInSource = selectedSource ? sourceOfficersQuery.data?.officers ?? [] : [];

  const pendingForMe = transfers.filter((transfer) => {
    if (isSuperAdmin(user?.role)) return transfer.ruralAdminApproval === 'pending';
    if (isDivisionHead(user?.role)) {
      return transfer.districtApproval === 'pending' && transfer.fromDistrict === user.district;
    }
    return false;
  });

  const allVisible =
    isSuperAdmin(user?.role)
      ? transfers
      : transfers.filter(
        (transfer) =>
          transfer.fromDistrict === user?.district || transfer.toDistrict === user?.district,
      );

  const initiateTransferMutation = useMutation({
    mutationFn: (input: { personnelId: string; toSubdistrictId: string; reason?: string }) =>
      api.transfers.initiate(input),
  });

  const approveTransferMutation = useMutation({
    mutationFn: (transferId: string) => api.transfers.approve(transferId),
  });

  const denyTransferMutation = useMutation({
    mutationFn: (transferId: string) => api.transfers.deny(transferId),
  });

  const loading = districtsQuery.isLoading || transfersQuery.isLoading;

  const handleInitiate = async () => {
    if (!user || !selectedPerson || !selectedDest) return;

    setUpdating(true);
    try {
      const result = await initiateTransferMutation.mutateAsync({
        personnelId: selectedPerson,
        toSubdistrictId: selectedDest,
        reason,
      });

      if (result.status === 'approved') {
        toast({ title: 'Transfer Executed', description: 'Personnel transfer completed' });
      } else {
        toast({
          title: 'Transfer Request Submitted',
          description: `Awaiting ${result.status === 'pending_district' ? 'district manager' : 'rural admin'} approval`,
        });
      }

      setShowInitiate(false);
      setSelectedSource('');
      setSelectedPerson('');
      setSelectedDest('');
      setReason('');
      await queryClient.invalidateQueries({ queryKey: queryKeys.transfers.list });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to initiate transfer';
      toast({ title: 'Error', description: message, variant: 'destructive' });
    } finally {
      setUpdating(false);
    }
  };

  const handleApprove = async (transferId: string) => {
    setUpdating(true);
    try {
      if (isDivisionHead(user?.role) || isSuperAdmin(user?.role)) {
        await approveTransferMutation.mutateAsync(transferId);
      }

      if (isDivisionHead(user?.role)) {
        toast({ title: 'Transfer Approved', description: 'Transfer approved at district level' });
      } else if (isSuperAdmin(user?.role)) {
        toast({ title: 'Transfer Approved', description: 'Transfer fully approved and executed' });
      }
      await queryClient.invalidateQueries({ queryKey: queryKeys.transfers.list });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Approval failed';
      toast({ title: 'Error', description: message, variant: 'destructive' });
    } finally {
      setUpdating(false);
    }
  };

  const handleDeny = async (transferId: string) => {
    if (!user) return;

    setUpdating(true);
    try {
      await denyTransferMutation.mutateAsync(transferId);
      toast({ title: 'Transfer Denied' });
      await queryClient.invalidateQueries({ queryKey: queryKeys.transfers.list });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Deny failed';
      toast({ title: 'Error', description: message, variant: 'destructive' });
    } finally {
      setUpdating(false);
    }
  };

  const handleExportCSV = async () => {
    const csv = await api.transfers.exportCsv();
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'transfers.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const getPermissionInfo = () => {
    if (!user) return '';
    if (isSuperAdmin(user.role)) {
      return 'As Rural Admin, you can execute any transfer directly.';
    }
    if (isDivisionHead(user.role)) {
      return 'You can transfer within your division directly. Cross-division transfers require Rural Admin approval.';
    }
    if (isStationScoped(user.role)) {
      return 'All transfers require Division Head approval. Cross-division transfers also require Rural Admin approval.';
    }
    return '';
  };

  return (
    <DashboardLayout title={`Transfer Management${isDivisionHead(user?.role) ? ` — ${user?.district}` : ''}`}>
      {(updating || creatingUser) && (
        <TricolorLoaderOverlay message={creatingUser ? 'Creating user account...' : 'Processing transfer...'} />
      )}
      {loading ? (
        <TricolorLoaderInline message="Loading transfer data..." />
      ) : (
        <div className="space-y-6">
          <div className="flex items-start gap-3 p-4 bg-info/5 border border-info/20 rounded-xl">
            <Shield className="w-5 h-5 text-info mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-medium text-foreground">Transfer Permission Hierarchy</p>
              <p className="text-xs text-muted-foreground mt-1">{getPermissionInfo()}</p>
              <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
                <span className="px-2 py-0.5 rounded bg-muted text-muted-foreground">Subdistrict → District Manager → Rural Admin</span>
                <span className="px-2 py-0.5 rounded bg-muted text-muted-foreground">District Manager (same district) → Direct</span>
                <span className="px-2 py-0.5 rounded bg-muted text-muted-foreground">Rural Admin → Always Direct</span>
              </div>
            </div>
          </div>

          <CreateUserForm onSubmittingChange={setCreatingUser} />

          <div className="flex items-center gap-3">
            <Button size="sm" onClick={() => setShowInitiate(!showInitiate)} className="gap-2">
              <Send className="w-4 h-4" />
              {showInitiate ? 'Cancel' : 'Initiate Transfer'}
            </Button>
            <Button size="sm" variant="ghost" onClick={handleExportCSV} className="gap-2">
              <Download className="w-4 h-4" />
              Export CSV
            </Button>
          </div>

          {showInitiate && (
            <div className="bg-card border border-border rounded-xl p-5 space-y-4 animate-fade-in">
              <h3 className="font-semibold text-foreground">Initiate Personnel Transfer</h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-sm text-muted-foreground block mb-2">From Subdistrict</label>
                  <select
                    value={selectedSource}
                    onChange={e => { setSelectedSource(e.target.value); setSelectedPerson(''); }}
                    className="w-full px-3 py-2 rounded-md border border-border bg-background text-foreground text-sm"
                  >
                    <option value="">Select source...</option>
                    {sourceSubdistricts.map(subdistrict => (
                      <option key={subdistrict.id} value={subdistrict.id}>{subdistrict.name} ({subdistrict.districtName})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-sm text-muted-foreground block mb-2">To Subdistrict</label>
                  <select
                    value={selectedDest}
                    onChange={e => setSelectedDest(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-border bg-background text-foreground text-sm"
                  >
                    <option value="">Select destination...</option>
                    {destSubdistricts.map(subdistrict => (
                      <option key={subdistrict.id} value={subdistrict.id}>{subdistrict.name} ({subdistrict.districtName})</option>
                    ))}
                  </select>
                </div>
              </div>

              {selectedSource && (
                <div>
                  <label className="text-sm text-muted-foreground block mb-2">Select Personnel</label>
                  <select
                    value={selectedPerson}
                    onChange={e => setSelectedPerson(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-border bg-background text-foreground text-sm"
                  >
                    <option value="">Select personnel...</option>
                    {personnelInSource.map(person => (
                      <option key={person.id} value={person.id}>{person.name} (Karmyogi {person.badgeId})</option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="text-sm text-muted-foreground block mb-2">Reason</label>
                <Input placeholder="Reason for transfer..." value={reason} onChange={e => setReason(e.target.value)} />
              </div>

              <div className="flex gap-2">
                <Button size="sm" onClick={handleInitiate} disabled={!selectedPerson || !selectedDest} className="gap-2">
                  <ArrowRight className="w-4 h-4" />
                  Submit Transfer
                </Button>
                <Button size="sm" variant="outline" onClick={() => setShowInitiate(false)}>Cancel</Button>
              </div>
            </div>
          )}

          {pendingForMe.length > 0 && (
            <div className="bg-card border border-warning/30 rounded-xl p-5">
              <h3 className="text-lg font-semibold text-foreground mb-4 flex items-center gap-2">
                <Clock className="w-5 h-5 text-warning" />
                Pending Your Approval ({pendingForMe.length})
              </h3>
              <div className="space-y-3">
                {pendingForMe.map(transfer => (
                  <div key={transfer.id} className="border border-border rounded-lg p-4 hover:shadow-sm transition-all">
                    <div className="flex items-start justify-between mb-2">
                      <div>
                        <h4 className="font-semibold text-foreground">{transfer.personnelName}</h4>
                        <p className="text-xs text-muted-foreground">Karmyogi {transfer.badge} • Requested by: {transfer.requestedByRole}</p>
                      </div>
                      <span className={cn('text-xs px-2 py-1 rounded-full font-medium', STATUS_LABELS[transfer.status]?.class)}>
                        {STATUS_LABELS[transfer.status]?.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-sm text-foreground mb-2">
                      <span className="px-2 py-0.5 bg-muted rounded">{transfer.fromSubdistrict}</span>
                      <ArrowRight className="w-4 h-4 text-muted-foreground" />
                      <span className="px-2 py-0.5 bg-muted rounded">{transfer.toSubdistrict}</span>
                    </div>
                    {transfer.reason && <p className="text-sm text-muted-foreground mb-3">{transfer.reason}</p>}
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => handleApprove(transfer.id)} className="gap-1">
                        <Check className="w-3.5 h-3.5" /> Approve
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => handleDeny(transfer.id)} className="gap-1 text-destructive">
                        <X className="w-3.5 h-3.5" /> Deny
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-card border border-border rounded-xl p-5">
            <h3 className="text-lg font-semibold text-foreground mb-4">Transfer History</h3>
            {allVisible.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">No transfers yet</p>
            ) : (
              <div className="space-y-3">
                {allVisible.map(transfer => (
                  <div key={transfer.id} className="border border-border rounded-lg p-4">
                    <div className="flex items-start justify-between mb-2">
                      <div>
                        <h4 className="font-semibold text-sm text-foreground">{transfer.personnelName} <span className="text-muted-foreground font-normal">#{transfer.badge}</span></h4>
                      </div>
                      <span className={cn('text-xs px-2 py-1 rounded-full font-medium', STATUS_LABELS[transfer.status]?.class)}>
                        {STATUS_LABELS[transfer.status]?.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span>{transfer.fromSubdistrict} ({transfer.fromDistrict})</span>
                      <ArrowRight className="w-3 h-3" />
                      <span>{transfer.toSubdistrict} ({transfer.toDistrict})</span>
                    </div>
                    <div className="flex items-center gap-3 mt-2 text-[11px] text-muted-foreground">
                      <span>District: {transfer.districtApproval}</span>
                      <span>•</span>
                      <span>Rural Admin: {transfer.ruralAdminApproval}</span>
                      <span>•</span>
                      <span>{transfer.createdAt ? new Date(transfer.createdAt).toLocaleDateString() : 'N/A'}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
};

export default Management;
