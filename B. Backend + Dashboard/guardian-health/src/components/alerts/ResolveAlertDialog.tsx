import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import type { AlertRecord } from '@/lib/api';

/**
 * Common outcomes, offered as one-tap presets.
 *
 * Requiring a note is what stops "resolve" from degrading into a dismiss
 * button, but a control-room operator clearing a burst of alerts will not type
 * a paragraph each time — so the usual answers are one click, still stored as
 * a real note.
 */
const PRESETS = [
  'Officer contacted — confirmed safe',
  'Medical assistance dispatched',
  'False reading — device fault',
  'Watch replaced / recharged',
  'Officer stood down from duty',
];

interface ResolveAlertDialogProps {
  alert: AlertRecord | null;
  submitting: boolean;
  onCancel: () => void;
  onConfirm: (note: string) => void;
}

export const ResolveAlertDialog = ({
  alert,
  submitting,
  onCancel,
  onConfirm,
}: ResolveAlertDialogProps) => {
  const [note, setNote] = useState('');

  // Reset between alerts so a note never leaks onto the wrong incident.
  useEffect(() => {
    setNote('');
  }, [alert?.id]);

  const trimmed = note.trim();
  const valid = trimmed.length >= 3 && trimmed.length <= 500;

  return (
    <Dialog open={!!alert} onOpenChange={(open) => !open && !submitting && onCancel()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Resolve alert</DialogTitle>
          <DialogDescription>
            {alert?.message}
            <span className="block mt-1 text-xs">
              This is recorded against your account in the activity log.
            </span>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setNote(preset)}
                className="px-2.5 py-1 rounded-md border border-border text-xs text-muted-foreground hover:text-foreground hover:border-foreground/40 transition-colors"
              >
                {preset}
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="resolution-note">What was done?</Label>
            <Textarea
              id="resolution-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Called PC on duty phone, confirmed exertion during pursuit, vitals normalised."
              rows={3}
              maxLength={500}
              autoFocus
            />
            <p className="text-xs text-muted-foreground">
              {trimmed.length < 3
                ? 'A short note is required (minimum 3 characters).'
                : `${trimmed.length}/500`}
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={submitting}>
            Cancel
          </Button>
          <Button onClick={() => onConfirm(trimmed)} disabled={!valid || submitting}>
            {submitting && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
            Resolve alert
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
