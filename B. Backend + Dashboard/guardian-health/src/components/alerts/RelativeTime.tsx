import { useEffect, useState } from 'react';

function format(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(ms)) return 'unknown';
  const secs = Math.round(ms / 1000);
  if (secs < 10) return 'just now';
  if (secs < 60) return `${secs}s ago`;
  const mins = Math.round(secs / 60);
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

/**
 * A timestamp that keeps counting.
 *
 * The API used to hand the UI a pre-rendered "3 min ago" string, frozen at the
 * moment of the fetch — so an alert raised seconds ago could sit there reading
 * "1 min ago" indefinitely. Age is the main signal of how badly an alert is
 * being ignored, so it has to tick on its own.
 */
export const RelativeTime = ({ iso, className }: { iso: string; className?: string }) => {
  const [label, setLabel] = useState(() => format(iso));

  useEffect(() => {
    setLabel(format(iso));
    const id = window.setInterval(() => setLabel(format(iso)), 10_000);
    return () => window.clearInterval(id);
  }, [iso]);

  return (
    <span className={className} title={new Date(iso).toLocaleString()}>
      {label}
    </span>
  );
};
