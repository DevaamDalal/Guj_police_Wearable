import { AlertTriangle, AlertCircle, Info, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { useAlertsQuery } from '@/lib/query';
import { RelativeTime } from '@/components/alerts/RelativeTime';

const alertConfig = {
  critical: { icon: AlertTriangle, bg: 'bg-destructive/10', border: 'border-destructive/30', text: 'text-destructive' },
  warning: { icon: AlertCircle, bg: 'bg-warning/10', border: 'border-warning/30', text: 'text-warning' },
  info: { icon: Info, bg: 'bg-info/10', border: 'border-info/30', text: 'text-info' },
};

/** Compact dashboard feed: open alerts only, worst first, with a way through to act. */
export const AlertFeed = () => {
  const alertsQuery = useAlertsQuery();
  const counts = alertsQuery.data?.counts;

  // Resolved alerts stay in the API response so the Alert Centre can show what
  // was just dealt with; the dashboard summary only cares about what is open.
  const open = (alertsQuery.data?.alerts ?? []).filter((a) => a.status !== 'RESOLVED');
  const criticalCount = counts?.critical ?? 0;
  const unacknowledged = counts?.active ?? 0;

  return (
    <div className="bg-card rounded-xl border border-border p-5">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-bold text-foreground uppercase tracking-wider">Live Alerts</h3>
        <span className={cn(
          'text-xs px-2.5 py-1 rounded-full font-semibold',
          criticalCount > 0 ? 'bg-destructive/10 text-destructive' : 'bg-success/10 text-success'
        )}>
          {criticalCount > 0 ? `${criticalCount} Critical` : 'All Clear'}
        </span>
      </div>
      <div className="space-y-2.5">
        {open.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-sm text-muted-foreground">No open alerts in your scope</p>
          </div>
        ) : (
          open.slice(0, 6).map((alert) => {
            const config = alertConfig[alert.type];
            const Icon = config.icon;
            return (
              <Link
                to="/alerts"
                key={alert.id}
                className={cn(
                  'flex items-start gap-3 p-3 rounded-lg border transition-all animate-fade-in hover:brightness-105',
                  config.bg, config.border,
                  // Only an unacknowledged critical keeps flashing — once an
                  // operator has it, the dashboard stops shouting.
                  alert.status === 'ACTIVE' && alert.type === 'critical' && 'pulse-alert'
                )}
              >
                <Icon className={cn('w-4 h-4 mt-0.5 flex-shrink-0', config.text)} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-foreground leading-snug">{alert.message}</p>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-[11px] text-muted-foreground">{alert.district}</span>
                    <span className="text-[11px] text-muted-foreground">•</span>
                    <RelativeTime iso={alert.createdAt} className="text-[11px] text-muted-foreground" />
                    {alert.status === 'ACKNOWLEDGED' && (
                      <>
                        <span className="text-[11px] text-muted-foreground">•</span>
                        <span className="text-[11px] text-info">acknowledged</span>
                      </>
                    )}
                  </div>
                </div>
              </Link>
            );
          })
        )}

        {open.length > 0 && (
          <Link
            to="/alerts"
            className="flex items-center justify-center gap-1.5 pt-1 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            {unacknowledged > 0 ? `${unacknowledged} need action` : 'Open Alert Centre'}
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        )}
      </div>
    </div>
  );
};
