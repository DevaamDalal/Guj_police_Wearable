/**
 * The audible / out-of-tab half of the alert system.
 *
 * A control-room display is watched from across the room, or not at all while
 * an operator works in another tab. A card that quietly appends itself to a
 * list is not an alert, so a new critical alert also has to make a noise, raise
 * an OS notification and change the tab title.
 *
 * Tones are synthesised with the Web Audio API rather than shipped as an asset:
 * no binary in the repo, no network fetch at the moment an alert fires, and the
 * urgency can be encoded in the pattern.
 */

const MUTE_KEY = "spandan_alerts_muted";

let audioContext: AudioContext | null = null;

/** Browsers refuse to start audio before a user gesture; this stays null until one happens. */
function getAudioContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    // Safari still only exposes the prefixed constructor.
    const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!audioContext) {
        try {
            audioContext = new Ctor();
        } catch {
            return null;
        }
    }
    if (audioContext.state === "suspended") void audioContext.resume();
    return audioContext;
}

export function isAlertSoundMuted(): boolean {
    try {
        return window.localStorage.getItem(MUTE_KEY) === "1";
    } catch {
        return false;
    }
}

export function setAlertSoundMuted(muted: boolean) {
    try {
        window.localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
    } catch {
        /* private mode — fall back to unmuted for this session */
    }
}

type Tone = { freq: number; start: number; duration: number; gain: number };

/**
 * Critical gets a three-pulse rising two-tone that reads as urgent even at low
 * volume; warning gets a single soft blip so routine alerts do not train people
 * to mute the tab.
 */
const PATTERNS: Record<"critical" | "warning", Tone[]> = {
    critical: [
        { freq: 880, start: 0, duration: 0.16, gain: 0.32 },
        { freq: 1170, start: 0.18, duration: 0.16, gain: 0.32 },
        { freq: 880, start: 0.38, duration: 0.16, gain: 0.32 },
        { freq: 1170, start: 0.56, duration: 0.16, gain: 0.32 },
        { freq: 880, start: 0.76, duration: 0.16, gain: 0.32 },
        { freq: 1170, start: 0.94, duration: 0.22, gain: 0.32 },
    ],
    warning: [{ freq: 660, start: 0, duration: 0.18, gain: 0.18 }],
};

export function playAlertSound(severity: "critical" | "warning") {
    if (isAlertSoundMuted()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    for (const tone of PATTERNS[severity]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = tone.freq;

        const at = ctx.currentTime + tone.start;
        // Ramp in and out — a square-edged gate clicks.
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(tone.gain, at + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + tone.duration);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(at);
        osc.stop(at + tone.duration + 0.02);
    }
}

/**
 * Unlock audio on the first user gesture.
 *
 * Autoplay policy blocks an AudioContext created outside a gesture, so the
 * first alert of a session would otherwise be silent. Creating (and resuming)
 * the context on any early click means the siren works when it matters.
 */
const UNLOCK_EVENTS = ["pointerdown", "keydown", "click", "touchstart"] as const;

export function primeAlertAudio() {
    if (typeof window === "undefined") return () => {};

    // Each gesture retries until the context actually reports "running" — a
    // single {once: true} listener that fires on a gesture whose resume()
    // doesn't land in time (e.g. a click that also opens a dialog) would
    // otherwise burn the one chance to unlock and leave the siren dead for
    // the rest of the session.
    const unlock = () => {
        const ctx = getAudioContext();
        if (ctx && ctx.state === "running") {
            for (const evt of UNLOCK_EVENTS) window.removeEventListener(evt, unlock);
        }
    };
    for (const evt of UNLOCK_EVENTS) window.addEventListener(evt, unlock);
    return () => {
        for (const evt of UNLOCK_EVENTS) window.removeEventListener(evt, unlock);
    };
}

// ── OS notifications ─────────────────────────────────────────────────────────

export function notificationPermission(): NotificationPermission | "unsupported" {
    if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
    return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationPermission | "unsupported"> {
    if (notificationPermission() === "unsupported") return "unsupported";
    try {
        return await Notification.requestPermission();
    } catch {
        return Notification.permission;
    }
}

/**
 * Raise an OS notification for an alert. `tag` collapses repeats of the same
 * alert into one notification rather than stacking duplicates.
 */
export function showDesktopNotification(opts: {
    title: string;
    body: string;
    tag: string;
    critical: boolean;
    onClick?: () => void;
}) {
    if (notificationPermission() !== "granted") return;
    try {
        const n = new Notification(opts.title, {
            body: opts.body,
            tag: opts.tag,
            // A critical alert should stay on screen until it is dealt with.
            requireInteraction: opts.critical,
            icon: "/favicon.ico",
        });
        n.onclick = () => {
            window.focus();
            opts.onClick?.();
            n.close();
        };
    } catch {
        /* notification construction can throw on some mobile browsers */
    }
}

// ── Tab title ────────────────────────────────────────────────────────────────

let titleInterval: number | null = null;
let baseTitle: string | null = null;

/**
 * Flash the tab title while alerts are open, so a backgrounded tab still shows
 * the count in the browser's tab strip.
 */
export function setTitleAlertCount(count: number) {
    if (typeof document === "undefined") return;
    if (baseTitle === null) baseTitle = document.title;

    if (titleInterval !== null) {
        window.clearInterval(titleInterval);
        titleInterval = null;
    }

    if (count <= 0) {
        document.title = baseTitle;
        return;
    }

    let on = true;
    const tick = () => {
        document.title = on ? `(${count}) 🔴 ALERT — ${baseTitle}` : `(${count}) ${baseTitle}`;
        on = !on;
    };
    tick();
    titleInterval = window.setInterval(tick, 1200);
}
