import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  AlertCircle,
  Info,
  CheckCircle2,
  Eye,
  BellOff,
  Bell,
  UserRound,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { TricolorLoaderInline } from '@/components/ui/tricolor-loader';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import {
  useAcknowledgeAlertMutation,
  useAlertsQuery,
  useResolveAlertMutation,
} from '@/lib/query';
import { toast } from '@/hooks/use-toast';
import type { AlertRecord } from '@/lib/api';
import {
  isAlertSoundMuted,
  notificationPermission,
  requestNotificationPermission,
  setAlertSoundMuted,
} from '@/lib/alert-siren';
import { ResolveAlertDialog } from '@/components/alerts/ResolveAlertDialog';
import { RelativeTime } from '@/components/alerts/RelativeTime';

const alertConfig = {
  critical: {
    icon: AlertTriangle,
    bg: 'bg-destructive/10',
    border: 'border-destructive/40',
    text: 'text-destructive',
    badge: 'bg-destructive text-destructive-foreground',
  },
  warning: {
    icon: AlertCircle,
    bg: 'bg-warning/10',
    border: 'border-warning/40',
    text: 'text-warning',
    badge: 'bg-warning text-warning-foreground',
  },
  info: {
    icon: Info,
    bg: 'bg-info/10',
    border: 'border-info/30',
    text: 'text-info',
    badge: 'bg-info text-info-foreground',
  },
} as const;

type StatusFilter = 'open' | 'active' | 'acknowledged' | 'resolved' | 'all';

const STATUS_FILTERS: { key: StatusFilter; label: string }[] = [
  { key: 'open', label: 'Needs action' },
  { key: 'active', label: 'Unacknowledged' },
  { key: 'acknowledged', label: 'Acknowledged' },
  { key: 'resolved', label: 'Resolved' },
  { key: 'all', label: 'All' },
];

const matchesStatus = (alert: AlertRecord, filter: StatusFilter) => {
  switch (filter) {
    case 'open':
      return alert.status !== 'RESOLVED';
    case 'active':
      return alert.status === 'ACTIVE';
    case 'acknowledged':
      return alert.status === 'ACKNOWLEDGED';
    case 'resolved':
      return alert.status === 'RESOLVED';
    default:
      return true;
  }
};

const Alerts = () => {
  const navigate = useNavigate();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('open');
  const [severityFilter, setSeverityFilter] = useState<'all' | 'critical' | 'warning' | 'info'>('all');
  const [muted, setMuted] = useState(() => isAlertSoundMuted());
  const [notifPermission, setNotifPermission] = useState(() => notificationPermission());
  const [resolving, setResolving] = useState<AlertRecord | null>(null);

  const alertsQuery = useAlertsQuery();
  const acknowledgeMutation = useAcknowledgeAlertMutation();
  const resolveMutation = useResolveAlertMutation();

  const counts = alertsQuery.data?.counts;

  const filtered = useMemo(
    () =>
      (alertsQuery.data?.alerts ?? []).filter(
        (a) =>
          matchesStatus(a, statusFilter) &&
          (severityFilter === 'all' || a.type === severityFilter),
      ),
    [alertsQuery.data, statusFilter, severityFilter],
  );

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setAlertSoundMuted(next);
    toast({
      title: next ? 'Alert sound muted' : 'Alert sound on',
      description: next
        ? 'Alerts will still appear on screen and as notifications.'
        : 'New critical alerts will sound an audible tone.',
      duration: 4000,
    });
  };

  const enableNotifications = async () => {
    const result = await requestNotificationPermission();
    setNotifPermission(result);
    if (result === 'granted') {
      toast({
        title: 'Desktop notifications enabled',
        description: 'New alerts will reach you even when this tab is in the background.',
        duration: 5000,
      });
    } else if (result === 'denied') {
      toast({
        variant: 'destructive',
        title: 'Notifications blocked',
        description: 'Re-enable them in your browser site settings to get background alerts.',
        duration: 6000,
      });
    }
  };

  const handleAcknowledge = (alert: AlertRecord) => {
    acknowledgeMutation.mutate(alert.id, {
      onError: (err: unknown) =>
        toast({
          variant: 'destructive',
          title: 'Could not acknowledge',
          description: err instanceof Error ? err.message : 'Please try again.',
          duration: 6000,
        }),
    });
  };

  const handleResolve = (note: string) => {
    if (!resolving) return;
    const target = resolving;
    resolveMutation.mutate(
      { id: target.id, note },
      {
        onSuccess: () => {
          setResolving(null);
          toast({
            title: 'Alert resolved',
            description: target.message,
            duration: 5000,
          });
        },
        onError: (err: unknown) =>
          toast({
            variant: 'destructive',
            title: 'Could not resolve',
            description: err instanceof Error ? err.message : 'Please try again.',
            duration: 6000,
          }),
      },
    );
  };

  return (
    <DashboardLayout title="Alert Centre">
      {alertsQuery.isLoading ? (
        <TricolorLoaderInline message="Loading alerts..." />
      ) : (
        <div className="space-y-4">
          {/* Summary + controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant={counts && counts.critical > 0 ? 'destructive' : 'outline'}
                className={cn('text-xs', counts && counts.critical > 0 && 'pulse-alert')}
              >
                {counts?.critical ?? 0} critical open
              </Badge>
              <Badge variant="outline" className="text-xs">
                {counts?.active ?? 0} unacknowledged
              </Badge>
              <Badge variant="outline" className="text-xs">
                {counts?.acknowledged ?? 0} in progress
              </Badge>
              {alertsQuery.isFetching && (
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                  <Loader2 className="w-3 h-3 animate-spin" /> refreshing
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {notifPermission !== 'granted' && notifPermission !== 'unsupported' && (
                <Button size="sm" variant="outline" onClick={enableNotifications} className="text-xs">
                  <Bell className="w-3.5 h-3.5 mr-1" /> Enable desktop alerts
                </Button>
              )}
              <Button size="sm" variant="outline" onClick={toggleMute} className="text-xs">
                {muted ? (
                  <>
                    <BellOff className="w-3.5 h-3.5 mr-1" /> Sound off
                  </>
                ) : (
                  <>
                    <Bell className="w-3.5 h-3.5 mr-1" /> Sound on
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-1.5">
              {STATUS_FILTERS.map((f) => (
                <button
                  key={f.key}
                  onClick={() => setStatusFilter(f.key)}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-sm font-medium transition-all',
                    statusFilter === f.key
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-muted-foreground hover:text-foreground',
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              {(['all', 'critical', 'warning', 'info'] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setSeverityFilter(f)}
                  className={cn(
                    'px-2.5 py-1 rounded-md text-xs font-medium transition-all capitalize border',
                    severityFilter === f
                      ? 'bg-foreground text-background border-foreground'
                      : 'bg-transparent text-muted-foreground border-border hover:text-foreground',
                  )}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          {/* Feed */}
          <div className="space-y-3">
            {filtered.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 gap-2 text-muted-foreground border border-dashed border-border rounded-xl">
                <ShieldCheck className="w-8 h-8 opacity-40" />
                <p className="text-sm">
                  {statusFilter === 'open'
                    ? 'No alerts need action — all personnel within normal thresholds'
                    : 'No alerts match this filter'}
                </p>
              </div>
            ) : (
              filtered.map((alert) => {
                const config = alertConfig[alert.type];
                const Icon = config.icon;
                const isResolved = alert.status === 'RESOLVED';
                const isAcked = alert.status === 'ACKNOWLEDGED';
                const busy =
                  (acknowledgeMutation.isPending && acknowledgeMutation.variables === alert.id) ||
                  (resolveMutation.isPending && resolveMutation.variables?.id === alert.id);

                return (
                  <div
                    key={alert.id}
                    className={cn(
                      'flex flex-col sm:flex-row sm:items-start gap-4 p-4 rounded-xl border transition-all',
                      isResolved
                        ? 'bg-muted/40 border-border opacity-70'
                        : cn(config.bg, config.border),
                      // Only an unacknowledged critical alert pulses. Once
                      // someone has taken it on, it stops demanding attention.
                      alert.status === 'ACTIVE' && alert.type === 'critical' && 'pulse-alert',
                    )}
                  >
                    <Icon className={cn('w-5 h-5 mt-0.5 flex-shrink-0', config.text)} />

                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span
                          className={cn(
                            'text-[10px] font-bold uppercase px-2 py-0.5 rounded-full',
                            config.badge,
                          )}
                        >
                          {alert.type}
                        </span>
                        {isResolved ? (
                          <Badge variant="outline" className="text-[10px] uppercase">
                            Resolved
                          </Badge>
                        ) : isAcked ? (
                          <Badge variant="outline" className="text-[10px] uppercase border-info text-info">
                            Acknowledged
                          </Badge>
                        ) : (
                          <Badge variant="destructive" className="text-[10px] uppercase">
                            Needs action
                          </Badge>
                        )}
                        <span className="text-xs text-muted-foreground">{alert.district}</span>
                        <span className="text-xs text-muted-foreground">•</span>
                        <RelativeTime iso={alert.createdAt} className="text-xs text-muted-foreground" />
                      </div>

                      <p className="text-sm text-foreground">{alert.message}</p>

                      {/* Audit trail */}
                      {(alert.acknowledgedAt || alert.resolvedAt) && (
                        <div className="mt-2 space-y-0.5 text-xs text-muted-foreground">
                          {alert.acknowledgedAt && (
                            <p>
                              Acknowledged by {alert.acknowledgedByName ?? 'unknown'}{' '}
                              <RelativeTime iso={alert.acknowledgedAt} />
                            </p>
                          )}
                          {alert.resolvedAt && (
                            <p>
                              Resolved by {alert.resolvedByName ?? 'unknown'}{' '}
                              <RelativeTime iso={alert.resolvedAt} />
                              {alert.resolutionNote && (
                                <span className="block italic mt-0.5">“{alert.resolutionNote}”</span>
                              )}
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap items-center gap-2 sm:flex-shrink-0">
                      {alert.officerId && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => navigate(`/officer/${alert.officerId}`)}
                          className="text-xs"
                        >
                          <UserRound className="w-3.5 h-3.5 mr-1" /> View officer
                        </Button>
                      )}
                      {!isResolved && !isAcked && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => handleAcknowledge(alert)}
                          className="text-xs"
                        >
                          {busy ? (
                            <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />
                          ) : (
                            <Eye className="w-3.5 h-3.5 mr-1" />
                          )}
                          Acknowledge
                        </Button>
                      )}
                      {!isResolved && (
                        <Button
                          size="sm"
                          disabled={busy}
                          onClick={() => setResolving(alert)}
                          className="text-xs"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Resolve
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      <ResolveAlertDialog
        alert={resolving}
        submitting={resolveMutation.isPending}
        onCancel={() => setResolving(null)}
        onConfirm={handleResolve}
      />
    </DashboardLayout>
  );
};

export default Alerts;
