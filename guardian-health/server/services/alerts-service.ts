/**
 * Alert lifecycle: listing, acknowledgement and resolution.
 *
 * An alert lives in one of two tables. `health_alerts` is the per-officer
 * record — a vitals or device breach raised by the ingest path, and always tied
 * to a user (and usually a watch). `incident_alerts` is the area-level feed —
 * things raised against a district or subdistrict rather than a person. The API
 * presents them as one stream, so every id carries a prefix (`hlth_` / `inc_`)
 * that says which table it came from and lets a write route back to the right
 * row.
 *
 * Scope is enforced on reads *and* writes. A station officer must not be able
 * to resolve a critical alert for an officer in another subdistrict just by
 * guessing an id.
 */

import { and, desc, eq, gte, isNull, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "../lib/db";
import {
    activityLogs,
    devices,
    districts,
    healthAlerts,
    incidentAlerts,
    policeStations,
    subdistricts,
    userPostings,
    users,
} from "../lib/schema";
import { isDivisionHead, isSuperAdmin } from "../lib/roles";
import type { AppUser } from "../types/app";

/**
 * How long a resolved alert stays in the feed. The control room needs to see
 * that something was just dealt with (and by whom) without the list growing
 * without bound — before this, every alert ever raised was returned forever.
 */
const RESOLVED_RETENTION_MS = 6 * 60 * 60 * 1000;

/** Hard cap on feed size, applied after scoping. */
const MAX_FEED = 300;

export type AlertStatus = "ACTIVE" | "ACKNOWLEDGED" | "RESOLVED";

export type AlertSource = "health" | "incident";

export type FeedAlert = {
    id: string;
    source: AlertSource;
    /** UI severity bucket — drives colour and sort order. */
    type: "critical" | "warning" | "info";
    severity: "HIGH" | "MEDIUM" | "LOW";
    status: AlertStatus;
    /** Machine-readable cause, e.g. HIGH_HEART_RATE. Null for incident alerts. */
    alertType: string | null;
    message: string;
    district: string;
    /** Set for health alerts so the UI can deep-link to the officer. */
    officerId: string | null;
    officerName: string | null;
    officerBadge: string | null;
    deviceSerial: string | null;
    createdAt: string;
    acknowledgedAt: string | null;
    acknowledgedByName: string | null;
    resolvedAt: string | null;
    resolvedByName: string | null;
    resolutionNote: string | null;
};

/**
 * A feed alert plus the location it is authorized against. `_scope` is stripped
 * before the payload leaves this module — it is authorization data, not
 * something the client needs.
 */
type ScopedAlert = FeedAlert & {
    _scope: { district: string | null; subdistrict: string | null };
};

export type AlertCounts = {
    active: number;
    acknowledged: number;
    critical: number;
    resolvedRecently: number;
};

/** Severity determines how loudly the UI shouts, so it drives sort order too. */
const SEVERITY_RANK: Record<string, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };

const severityToType = (severity: string): "critical" | "warning" | "info" =>
    severity === "HIGH" ? "critical" : severity === "MEDIUM" ? "warning" : "info";

const typeToSeverity = (type: string): "HIGH" | "MEDIUM" | "LOW" =>
    type === "critical" ? "HIGH" : type === "warning" ? "MEDIUM" : "LOW";

const statusOf = (row: { acknowledgedAt: Date | null; resolvedAt: Date | null }): AlertStatus =>
    row.resolvedAt ? "RESOLVED" : row.acknowledgedAt ? "ACKNOWLEDGED" : "ACTIVE";

/**
 * Human message for a health alert.
 *
 * The ingest path stores the machine cause only, so the wording lives here —
 * one place, rather than being duplicated between ingest and read as it was
 * before.
 */
export const describeHealthAlert = (
    alertType: string,
    officer: { name: string | null; badge: string | null; deviceSerial?: string | null },
) => {
    const who = `PC ${officer.badge ?? "Unknown"} ${officer.name ?? "Unknown Officer"}`;
    switch (alertType) {
        case "HIGH_HEART_RATE":
            return `Abnormal heart rate detected — ${who}`;
        case "LOW_SPO2":
            return `SpO2 below threshold — ${who}`;
        case "TEMP_CRITICAL":
            return `Temperature critical — ${who}`;
        case "LOW_BATTERY":
            return `Device battery critical — Watch ${officer.deviceSerial ?? "Unknown"} (${who})`;
        case "HIGH_STRESS":
            return `High stress index — ${who}`;
        default:
            return `${alertType} alert — ${who}`;
    }
};

/**
 * Can `user` see/act on an alert sitting in this district + subdistrict?
 *
 * Both reads and writes go through this, so a scoped user cannot reach outside
 * their patch by guessing an alert id. Matching is by name because that is what
 * the alert rows carry once joined; an alert with no location at all is only
 * visible to the super admin.
 */
const canAccess = (
    user: AppUser,
    alert: { district: string | null; subdistrict: string | null },
) => {
    if (isSuperAdmin(user.role)) return true;
    if (isDivisionHead(user.role)) return !!alert.district && alert.district === user.district;
    return !!alert.subdistrict && alert.subdistrict === user.subdistrict;
};

// ── Reading ──────────────────────────────────────────────────────────────────

// Two self-joins on `users`: whoever acknowledged the alert, and whoever
// resolved it. Both are separate from the officer the alert is *about*.
const ackUser = alias(users, "ack_user");
const resUser = alias(users, "res_user");

/**
 * `since` bounds the feed; `onlyId` instead fetches one row regardless of age,
 * which is what an acknowledge/resolve response needs — the alert it just wrote
 * may sort outside the capped feed.
 */
async function loadHealthAlerts(since: Date, onlyId?: number) {
    return db
        .select({
            rawId: healthAlerts.alertId,
            severity: healthAlerts.severity,
            alertType: healthAlerts.alertType,
            officerId: healthAlerts.userId,
            officerName: users.name,
            officerBadge: users.badgeId,
            // The watch that raised it — LOW_BATTERY is meaningless without it.
            deviceSerial: devices.serialNo,
            district: districts.name,
            subdistrict: subdistricts.name,
            createdAt: healthAlerts.createdAt,
            acknowledgedAt: healthAlerts.acknowledgedAt,
            resolvedAt: healthAlerts.resolvedAt,
            resolutionNote: healthAlerts.resolutionNote,
            acknowledgedByName: ackUser.name,
            resolvedByName: resUser.name,
        })
        .from(healthAlerts)
        .innerJoin(users, eq(healthAlerts.userId, users.userId))
        .leftJoin(devices, eq(devices.deviceId, healthAlerts.deviceId))
        .leftJoin(
            userPostings,
            and(eq(userPostings.userId, users.userId), eq(userPostings.isCurrent, true)),
        )
        .leftJoin(policeStations, eq(policeStations.stationId, userPostings.stationId))
        .leftJoin(subdistricts, eq(subdistricts.subdistrictId, policeStations.subdistrictId))
        .leftJoin(districts, eq(districts.districtId, subdistricts.districtId))
        .leftJoin(ackUser, eq(ackUser.userId, healthAlerts.acknowledgedBy))
        .leftJoin(resUser, eq(resUser.userId, healthAlerts.resolvedBy))
        .where(
            onlyId !== undefined
                ? eq(healthAlerts.alertId, onlyId)
                : or(isNull(healthAlerts.resolvedAt), gte(healthAlerts.resolvedAt, since)),
        )
        .orderBy(desc(healthAlerts.createdAt))
        .limit(onlyId !== undefined ? 1 : MAX_FEED * 2);
}

async function loadIncidentAlerts(since: Date, onlyId?: number) {
    return db
        .select({
            rawId: incidentAlerts.incidentAlertId,
            type: incidentAlerts.alertType,
            message: incidentAlerts.message,
            district: districts.name,
            subdistrict: subdistricts.name,
            createdAt: incidentAlerts.createdAt,
            acknowledgedAt: incidentAlerts.acknowledgedAt,
            resolvedAt: incidentAlerts.resolvedAt,
            resolutionNote: incidentAlerts.resolutionNote,
            acknowledgedByName: ackUser.name,
            resolvedByName: resUser.name,
        })
        .from(incidentAlerts)
        .leftJoin(districts, eq(incidentAlerts.districtId, districts.districtId))
        .leftJoin(subdistricts, eq(incidentAlerts.subdistrictId, subdistricts.subdistrictId))
        .leftJoin(ackUser, eq(ackUser.userId, incidentAlerts.acknowledgedBy))
        .leftJoin(resUser, eq(resUser.userId, incidentAlerts.resolvedBy))
        .where(
            onlyId !== undefined
                ? eq(incidentAlerts.incidentAlertId, onlyId)
                : or(isNull(incidentAlerts.resolvedAt), gte(incidentAlerts.resolvedAt, since)),
        )
        .orderBy(desc(incidentAlerts.createdAt))
        .limit(onlyId !== undefined ? 1 : MAX_FEED * 2);
}

type HealthRow = Awaited<ReturnType<typeof loadHealthAlerts>>[number];
type IncidentRow = Awaited<ReturnType<typeof loadIncidentAlerts>>[number];

// Scope travels with each alert only long enough to filter on it — the
// district/subdistrict pair is authorization data, not part of the payload.
const mapHealthRow = (h: HealthRow): ScopedAlert => ({
    id: `hlth_${h.rawId}`,
    source: "health",
    type: severityToType(h.severity),
    severity: h.severity as "HIGH" | "MEDIUM" | "LOW",
    status: statusOf(h),
    alertType: h.alertType,
    message: describeHealthAlert(h.alertType, {
        name: h.officerName,
        badge: h.officerBadge,
        deviceSerial: h.deviceSerial,
    }),
    district: h.subdistrict || h.district || "Unknown",
    officerId: String(h.officerId),
    officerName: h.officerName,
    officerBadge: h.officerBadge,
    deviceSerial: h.deviceSerial ?? null,
    createdAt: h.createdAt.toISOString(),
    acknowledgedAt: h.acknowledgedAt?.toISOString() ?? null,
    acknowledgedByName: h.acknowledgedByName ?? null,
    resolvedAt: h.resolvedAt?.toISOString() ?? null,
    resolvedByName: h.resolvedByName ?? null,
    resolutionNote: h.resolutionNote ?? null,
    _scope: { district: h.district, subdistrict: h.subdistrict },
});

const mapIncidentRow = (i: IncidentRow): ScopedAlert => ({
    id: `inc_${i.rawId}`,
    source: "incident",
    type: i.type as "critical" | "warning" | "info",
    severity: typeToSeverity(i.type),
    status: statusOf(i),
    alertType: null,
    message: i.message,
    district: i.subdistrict || i.district || "Unknown",
    officerId: null,
    officerName: null,
    officerBadge: null,
    deviceSerial: null,
    createdAt: i.createdAt.toISOString(),
    acknowledgedAt: i.acknowledgedAt?.toISOString() ?? null,
    acknowledgedByName: i.acknowledgedByName ?? null,
    resolvedAt: i.resolvedAt?.toISOString() ?? null,
    resolvedByName: i.resolvedByName ?? null,
    resolutionNote: i.resolutionNote ?? null,
    _scope: { district: i.district, subdistrict: i.subdistrict },
});

export async function listAlertsForUser(user: AppUser): Promise<{
    alerts: FeedAlert[];
    counts: AlertCounts;
}> {
    const since = new Date(Date.now() - RESOLVED_RETENTION_MS);
    const [healthRows, incidentRows] = await Promise.all([
        loadHealthAlerts(since),
        loadIncidentAlerts(since),
    ]);

    const scoped = [...healthRows.map(mapHealthRow), ...incidentRows.map(mapIncidentRow)].filter(
        (a) => canAccess(user, a._scope),
    );

    // Open alerts first, then by severity, then newest. A HIGH alert raised an
    // hour ago matters more than a LOW one raised a minute ago, which the old
    // purely-chronological ordering got backwards.
    scoped.sort((a, b) => {
        const aOpen = a.status === "RESOLVED" ? 1 : 0;
        const bOpen = b.status === "RESOLVED" ? 1 : 0;
        if (aOpen !== bOpen) return aOpen - bOpen;
        const rank = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
        if (rank !== 0) return rank;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    const alerts: FeedAlert[] = scoped
        .slice(0, MAX_FEED)
        .map(({ _scope, ...alert }) => alert);

    const counts: AlertCounts = {
        active: alerts.filter((a) => a.status === "ACTIVE").length,
        acknowledged: alerts.filter((a) => a.status === "ACKNOWLEDGED").length,
        critical: alerts.filter((a) => a.status !== "RESOLVED" && a.type === "critical").length,
        resolvedRecently: alerts.filter((a) => a.status === "RESOLVED").length,
    };

    return { alerts, counts };
}

// ── Writing ──────────────────────────────────────────────────────────────────

export class AlertActionError extends Error {
    constructor(
        readonly status: 400 | 403 | 404 | 409,
        message: string,
    ) {
        super(message);
    }
}

type ParsedId = { source: AlertSource; rawId: number };

const parseAlertId = (id: string): ParsedId => {
    const match = /^(hlth|inc)_(\d+)$/.exec(id.trim());
    if (!match) throw new AlertActionError(400, "Malformed alert id");
    return { source: match[1] === "hlth" ? "health" : "incident", rawId: Number(match[2]) };
};

/** Load just enough of an alert to authorize a write against it. */
async function loadForWrite(parsed: ParsedId) {
    if (parsed.source === "health") {
        const [row] = await db
            .select({
                createdAt: healthAlerts.createdAt,
                acknowledgedAt: healthAlerts.acknowledgedAt,
                resolvedAt: healthAlerts.resolvedAt,
                alertType: healthAlerts.alertType,
                officerName: users.name,
                officerBadge: users.badgeId,
                district: districts.name,
                subdistrict: subdistricts.name,
            })
            .from(healthAlerts)
            .innerJoin(users, eq(healthAlerts.userId, users.userId))
            .leftJoin(
                userPostings,
                and(eq(userPostings.userId, users.userId), eq(userPostings.isCurrent, true)),
            )
            .leftJoin(policeStations, eq(policeStations.stationId, userPostings.stationId))
            .leftJoin(subdistricts, eq(subdistricts.subdistrictId, policeStations.subdistrictId))
            .leftJoin(districts, eq(districts.districtId, subdistricts.districtId))
            .where(eq(healthAlerts.alertId, parsed.rawId))
            .limit(1);
        if (!row) throw new AlertActionError(404, "Alert not found");
        return {
            ...row,
            label: describeHealthAlert(row.alertType, {
                name: row.officerName,
                badge: row.officerBadge,
            }),
        };
    }

    const [row] = await db
        .select({
            createdAt: incidentAlerts.createdAt,
            acknowledgedAt: incidentAlerts.acknowledgedAt,
            resolvedAt: incidentAlerts.resolvedAt,
            message: incidentAlerts.message,
            district: districts.name,
            subdistrict: subdistricts.name,
        })
        .from(incidentAlerts)
        .leftJoin(districts, eq(incidentAlerts.districtId, districts.districtId))
        .leftJoin(subdistricts, eq(incidentAlerts.subdistrictId, subdistricts.subdistrictId))
        .where(eq(incidentAlerts.incidentAlertId, parsed.rawId))
        .limit(1);
    if (!row) throw new AlertActionError(404, "Alert not found");
    return { ...row, label: row.message };
}

/**
 * Activity log entry for an alert action.
 *
 * `activity_logs.user_id` is the actor, and the description carries what they
 * did to which alert. This is the record that answers "who closed the critical
 * heart-rate alert on PC 4471 and why", which nothing captured before.
 */
async function logAlertAction(
    actorId: number,
    actionType: "ALERT_ACKNOWLEDGED" | "ALERT_RESOLVED",
    description: string,
    ipAddress?: string | null,
) {
    try {
        await db.insert(activityLogs).values({
            userId: actorId,
            actionType,
            description,
            ipAddress: ipAddress ?? null,
        });
    } catch (err) {
        // An audit write must never block the operator from clearing an alert.
        console.error("[ALERTS] activity log write failed", err);
    }
}

export async function acknowledgeAlert(
    user: AppUser,
    id: string,
    ipAddress?: string | null,
): Promise<FeedAlert> {
    const parsed = parseAlertId(id);
    const existing = await loadForWrite(parsed);

    if (!canAccess(user, existing)) {
        throw new AlertActionError(403, "Alert is outside your scope");
    }
    if (existing.resolvedAt) {
        throw new AlertActionError(409, "Alert is already resolved");
    }
    const actorId = Number(user.id);

    // Acknowledging twice is a no-op rather than an error: two operators can hit
    // the button at the same moment and neither should see a failure. The first
    // acknowledgement is the one that stands.
    if (!existing.acknowledgedAt) {
        const now = new Date();
        if (parsed.source === "health") {
            await db
                .update(healthAlerts)
                .set({ acknowledgedAt: now, acknowledgedBy: actorId })
                .where(and(eq(healthAlerts.alertId, parsed.rawId), isNull(healthAlerts.acknowledgedAt)));
        } else {
            await db
                .update(incidentAlerts)
                .set({ acknowledgedAt: now, acknowledgedBy: actorId })
                .where(
                    and(
                        eq(incidentAlerts.incidentAlertId, parsed.rawId),
                        isNull(incidentAlerts.acknowledgedAt),
                    ),
                );
        }
        await logAlertAction(
            actorId,
            "ALERT_ACKNOWLEDGED",
            `Acknowledged alert ${id}: ${existing.label}`,
            ipAddress,
        );
    }

    return findAlertForUser(user, id);
}

export async function resolveAlert(
    user: AppUser,
    id: string,
    note: string,
    ipAddress?: string | null,
): Promise<FeedAlert> {
    const parsed = parseAlertId(id);
    const trimmed = (note ?? "").trim();

    // A resolution without a reason is how an alert system quietly turns into a
    // dismiss button, so the note is mandatory.
    if (trimmed.length < 3) {
        throw new AlertActionError(400, "A resolution note of at least 3 characters is required");
    }
    if (trimmed.length > 500) {
        throw new AlertActionError(400, "Resolution note must be 500 characters or fewer");
    }

    const existing = await loadForWrite(parsed);
    if (!canAccess(user, existing)) {
        throw new AlertActionError(403, "Alert is outside your scope");
    }
    if (existing.resolvedAt) {
        throw new AlertActionError(409, "Alert is already resolved");
    }

    const actorId = Number(user.id);
    const now = new Date();

    // Resolving implies acknowledgement, so an alert closed straight from ACTIVE
    // still records who first took it on.
    if (parsed.source === "health") {
        const updated = await db
            .update(healthAlerts)
            .set({
                resolvedAt: now,
                resolvedBy: actorId,
                resolutionNote: trimmed,
                acknowledgedAt: existing.acknowledgedAt ?? now,
                acknowledgedBy: existing.acknowledgedAt ? undefined : actorId,
            })
            .where(and(eq(healthAlerts.alertId, parsed.rawId), isNull(healthAlerts.resolvedAt)))
            .returning({ alertId: healthAlerts.alertId });
        if (updated.length === 0) throw new AlertActionError(409, "Alert is already resolved");
    } else {
        const updated = await db
            .update(incidentAlerts)
            .set({
                resolvedAt: now,
                resolvedBy: actorId,
                resolutionNote: trimmed,
                acknowledgedAt: existing.acknowledgedAt ?? now,
                acknowledgedBy: existing.acknowledgedAt ? undefined : actorId,
            })
            .where(
                and(
                    eq(incidentAlerts.incidentAlertId, parsed.rawId),
                    isNull(incidentAlerts.resolvedAt),
                ),
            )
            .returning({ alertId: incidentAlerts.incidentAlertId });
        if (updated.length === 0) throw new AlertActionError(409, "Alert is already resolved");
    }

    await logAlertAction(
        actorId,
        "ALERT_RESOLVED",
        `Resolved alert ${id}: ${existing.label} — ${trimmed}`,
        ipAddress,
    );

    return findAlertForUser(user, id);
}

/**
 * Re-read a single alert through the same mapping the feed uses, so an action
 * response and the feed can never disagree about an alert's state.
 *
 * This fetches the row by id rather than scanning the feed: a just-resolved
 * alert sorts to the bottom, and on a busy district it could fall outside the
 * feed's cap — which would report a 404 for a write that actually succeeded.
 */
async function findAlertForUser(user: AppUser, id: string): Promise<FeedAlert> {
    const parsed = parseAlertId(id);
    const since = new Date(0);

    const scoped =
        parsed.source === "health"
            ? (await loadHealthAlerts(since, parsed.rawId)).map(mapHealthRow)
            : (await loadIncidentAlerts(since, parsed.rawId)).map(mapIncidentRow);

    const found = scoped[0];
    if (!found) throw new AlertActionError(404, "Alert not found after update");
    if (!canAccess(user, found._scope)) throw new AlertActionError(403, "Alert is outside your scope");

    const { _scope, ...alert } = found;
    return alert;
}
