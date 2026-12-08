import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Eye, Loader2, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from '@/hooks/use-toast';
import { useAcknowledgeAlertMutation, useResolveAlertMutation } from '@/lib/query';
import type { AlertRecord } from '@/lib/api';
import { ResolveAlertDialog } from './ResolveAlertDialog';

/**
 * Acknowledge / resolve / jump-to-officer for a single alert.
 *
 * Shared by the Alert Centre and the dashboard feeds so an operator can act on
 * an alert wherever they happen to see it, instead of the feed being a
 * read-only list that sends them somewhere else to do anything about it.
 */
export const AlertActions = ({
  alert,
  size = 'sm',
  showOfficerLink = true,
}: {
  alert: AlertRecord;
  size?: 'sm' | 'xs';
  showOfficerLink?: boolean;
}) => {
  const navigate = useNavigate();
  const [resolving, setResolving] = useState(false);
  const acknowledgeMutation = useAcknowledgeAlertMutation();
  const resolveMutation = useResolveAlertMutation();

  if (alert.status === 'RESOLVED') return null;

  const busy = acknowledgeMutation.isPending || resolveMutation.isPending;
  const btnClass = size === 'xs' ? 'h-7 text-[11px] px-2' : 'text-xs';

  const fail = (title: string) => (err: unknown) =>
    toast({
      variant: 'destructive',
      title,
      description: err instanceof Error ? err.message : 'Please try again.',
      duration: 6000,
    });

  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        {showOfficerLink && alert.officerId && (
          <Button
            size="sm"
            variant="ghost"
            className={btnClass}
            onClick={() => navigate(`/officer/${alert.officerId}`)}
          >
            <UserRound className="w-3.5 h-3.5 mr-1" /> Officer
          </Button>
        )}

        {alert.status === 'ACTIVE' && (
          <Button
            size="sm"
            variant="outline"
            className={btnClass}
            disabled={busy}
            onClick={() =>
              acknowledgeMutation.mutate(alert.id, {
                onError: fail('Could not acknowledge'),
              })
            }
          >
            {acknowledgeMutation.isPending ? (
              <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />
            ) : (
              <Eye className="w-3.5 h-3.5 mr-1" />
            )}
            Ack
          </Button>
        )}

        <Button size="sm" className={btnClass} disabled={busy} onClick={() => setResolving(true)}>
          <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Resolve
        </Button>
      </div>

      <ResolveAlertDialog
        alert={resolving ? alert : null}
        submitting={resolveMutation.isPending}
        onCancel={() => setResolving(false)}
        onConfirm={(note) =>
          resolveMutation.mutate(
            { id: alert.id, note },
            {
              onSuccess: () => {
                setResolving(false);
                toast({ title: 'Alert resolved', description: alert.message, duration: 5000 });
              },
              onError: fail('Could not resolve'),
            },
          )
        }
      />
    </>
  );
};
