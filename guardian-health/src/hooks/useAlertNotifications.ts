import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useAlertsQuery } from "@/lib/query";
import { toast } from "@/hooks/use-toast";
import type { AlertRecord } from "@/lib/api";
import {
    playAlertSound,
    primeAlertAudio,
    setTitleAlertCount,
    showDesktopNotification,
} from "@/lib/alert-siren";

/**
 * Alert ids already announced, kept for the browser session.
 *
 * Without this a reload would re-announce every open alert, and a bank of
 * sirens on every F5 is how an operator learns to ignore the sound. sessionStorage
 * (not localStorage) is deliberate: a genuinely new shift in a new tab should
 * hear what is currently open.
 */
const SEEN_KEY = "spandan_alerts_announced";

function loadSeen(): Set<string> {
    try {
        const raw = window.sessionStorage.getItem(SEEN_KEY);
        return new Set<string>(raw ? (JSON.parse(raw) as string[]) : []);
    } catch {
        return new Set<string>();
    }
}

function saveSeen(seen: Set<string>) {
    try {
        // Cap the record so a long shift cannot grow it without bound.
        const trimmed = Array.from(seen).slice(-500);
        window.sessionStorage.setItem(SEEN_KEY, JSON.stringify(trimmed));
    } catch {
        /* private mode — announcements just repeat across reloads */
    }
}

const isOpen = (a: AlertRecord) => a.status !== "RESOLVED";

/**
 * Watches the polled alert feed and makes noise about anything new.
 *
 * Mounted once, high in the tree, so an alert raised while the operator is on
 * the Personnel page or in another tab still reaches them. Returns the live
 * counts so the chrome (sidebar badge, header bell) can render from the same
 * source rather than fetching again.
 */
export function useAlertNotifications() {
    const navigate = useNavigate();
    const { data } = useAlertsQuery();
    const seenRef = useRef<Set<string> | null>(null);
    const primedRef = useRef(false);

    useEffect(() => primeAlertAudio(), []);

    useEffect(() => {
        if (!data) return;
        const alerts = data.alerts;

        if (seenRef.current === null) {
            seenRef.current = loadSeen();
        }
        const seen = seenRef.current;

        // On the very first payload of a fresh session, treat everything already
        // open as "known" and announce nothing. The operator is looking at the
        // list; what they need alarms for is what arrives next.
        if (!primedRef.current) {
            primedRef.current = true;
            let seeded = false;
            for (const a of alerts) {
                if (!seen.has(a.id)) {
                    seen.add(a.id);
                    seeded = true;
                }
            }
            if (seeded) saveSeen(seen);
            setTitleAlertCount(alerts.filter(isOpen).length);
            return;
        }

        const fresh = alerts.filter((a) => isOpen(a) && !seen.has(a.id));

        if (fresh.length > 0) {
            for (const a of fresh) seen.add(a.id);
            saveSeen(seen);

            // One siren per batch, pitched to the worst alert in it — five
            // simultaneous tones would just be noise.
            const worst = fresh.some((a) => a.type === "critical") ? "critical" : "warning";
            playAlertSound(worst);

            // Toasts are capped so a burst cannot bury the screen.
            for (const a of fresh.slice(0, 3)) {
                const critical = a.type === "critical";
                toast({
                    variant: critical ? "destructive" : "default",
                    title: critical ? "🚨 CRITICAL ALERT" : "⚠️ Alert",
                    description: `${a.message} — ${a.district}`,
                    // Critical alerts stay up longer, but still close on their own.
                    duration: critical ? 15000 : 8000,
                });
            }
            if (fresh.length > 3) {
                toast({
                    variant: "destructive",
                    title: `+${fresh.length - 3} more alerts`,
                    description: "Open the Alert Centre to review all of them.",
                    duration: 8000,
                });
            }

            for (const a of fresh.slice(0, 3)) {
                showDesktopNotification({
                    title: a.type === "critical" ? "Critical alert" : "Alert",
                    body: `${a.message} — ${a.district}`,
                    tag: a.id,
                    critical: a.type === "critical",
                    onClick: () => navigate("/alerts"),
                });
            }
        }

        setTitleAlertCount(alerts.filter(isOpen).length);
    }, [data, navigate]);

    useEffect(() => () => setTitleAlertCount(0), []);

    return (
        data?.counts ?? { active: 0, acknowledged: 0, critical: 0, resolvedRecently: 0 }
    );
}
