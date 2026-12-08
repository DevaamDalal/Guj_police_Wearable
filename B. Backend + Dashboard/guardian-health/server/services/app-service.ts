import { and, asc, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { db } from "../lib/db";
import {
    authSessions,
    devices,
    districts,
    healthAlerts,
    healthLatest,
    incidentAlerts,
    passwordResetTokens,
    personnel,
    policeStations,
    roles,
    subdistricts,
    transferRequests,
    userDevices,
    userPostings,
    userRoles,
    users,
} from "../lib/schema";
import type { AppRole, AppUser, ViewScope } from "../types/app";
import { listAlertsForUser } from "./alerts-service";
import { generateKarmyogiId } from "../lib/utils";
import { validatePasswordStrength } from "../lib/password";
import {
    inviteExpiryHours,
    sendControlRoomContactEmail,
    sendOfficerInviteEmail,
} from "./email-service";
import {
    FIELD_OFFICER_ROLES,
    isDivisionHead,
    isFieldOfficerRole,
    isStationScoped,
    isSuperAdmin,
    creatableRoles,
    ROLE_LABELS,
} from "../lib/roles";
import { hashPassword, verifyPassword } from "../lib/password";

export const parseCookies = (cookieHeader: string | null) => {
    const result: Record<string, string> = {};
    if (!cookieHeader) return result;
    for (const part of cookieHeader.split(";")) {
        const [key, ...valueParts] = part.trim().split("=");
        if (!key) continue;
        result[key] = decodeURIComponent(valueParts.join("="));
    }
    return result;
};

export const randomSessionId = () => randomUUID().replaceAll("-", "");

/** One-time token for an account-setup link. */
export const randomInviteToken = () =>
    `${randomUUID().replaceAll("-", "")}${randomUUID().replaceAll("-", "")}`;

const toTransferUiStatus = (workflowStatus: string) => workflowStatus;

type OfficerHealthStatus = "normal" | "warning" | "critical" | "offline";

type OfficerSnapshotRow = {
    userId: number;
    districtId: number;
    districtName: string;
    subdistrictId: number;
    subdistrictName: string;
    stationId: number;
    stationName: string;
    livePulse: number | null;
    liveSpo2: number | null;
    liveTemperature: number | null;
    liveUpdatedAt: Date | null;
    liveIr: number | null;
    liveRed: number | null;
    deviceSerial: string | null;
    deviceConnectionStatus: string | null;
};

type HealthDistribution = {
    normal: number;
    warning: number;
    critical: number;
    offline: number;
};

function toOfficerHealthStatus(
    row: OfficerSnapshotRow,
    staleAfterMs: number,
    activeAlertMap?: Map<number, "critical" | "warning">
): OfficerHealthStatus {
    const liveUpdatedAt = row.liveUpdatedAt ? new Date(row.liveUpdatedAt) : null;
    const hasLiveTimestamp = !!liveUpdatedAt && Number.isFinite(liveUpdatedAt.getTime());
    const timeSinceUpdateMs = hasLiveTimestamp ? Date.now() - liveUpdatedAt.getTime() : null;

    if (timeSinceUpdateMs === null || timeSinceUpdateMs > staleAfterMs) {
        return "offline";
    }

    if (activeAlertMap) {
        const severity = activeAlertMap.get(row.userId);
        if (severity) return severity;
    }

    return "normal";
}

function emptyHealthDistribution(): HealthDistribution {
    return {
        normal: 0,
        warning: 0,
        critical: 0,
        offline: 0,
    };
}

function toHealthDistribution(
    rows: OfficerSnapshotRow[],
    staleAfterMs: number,
    activeAlertMap?: Map<number, "critical" | "warning">
): HealthDistribution {
    const distribution = emptyHealthDistribution();
    for (const row of rows) {
        const status = toOfficerHealthStatus(row, staleAfterMs, activeAlertMap);
        distribution[status] += 1;
    }
    return distribution;
}

function toOnlineRate(
    rows: OfficerSnapshotRow[],
    staleAfterMs: number,
    activeAlertMap?: Map<number, "critical" | "warning">
) {
    if (!rows.length) return 0;
    const onlineCount = rows.filter((row) => toOfficerHealthStatus(row, staleAfterMs, activeAlertMap) !== "offline").length;
    return Math.round((onlineCount / rows.length) * 100);
}

function scopeOfficerRowsForDashboard(user: AppUser, rows: OfficerSnapshotRow[]) {
    if (isSuperAdmin(user.role)) {
        return rows;
    }

    if (isDivisionHead(user.role)) {
        return rows.filter((row) => String(row.districtId) === String(user.districtId));
    }

    return rows.filter((row) => String(row.stationId) === String(user.stationId));
}

export async function getUserRole(userId: number): Promise<AppRole | null> {
    const roleRow = await db
        .select({ roleName: roles.roleName })
        .from(userRoles)
        .innerJoin(roles, eq(userRoles.roleId, roles.roleId))
        .where(eq(userRoles.userId, userId))
        .limit(1);

    if (!roleRow.length) return null;
    return roleRow[0].roleName as AppRole;
}

export async function getUserScope(userId: number) {
    const posting = await db
        .select({
            districtId: districts.districtId,
            districtName: districts.name,
            subdistrictId: subdistricts.subdistrictId,
            subdistrictName: subdistricts.name,
            stationId: policeStations.stationId,
            stationName: policeStations.name,
        })
        .from(userPostings)
        .innerJoin(policeStations, eq(userPostings.stationId, policeStations.stationId))
        .innerJoin(subdistricts, eq(policeStations.subdistrictId, subdistricts.subdistrictId))
        .innerJoin(districts, eq(subdistricts.districtId, districts.districtId))
        .where(and(eq(userPostings.userId, userId), eq(userPostings.isCurrent, true)))
        .limit(1);

    return posting[0] || null;
}

export async function toAppUser(userId: number): Promise<AppUser | null> {
    const user = await db.query.users.findFirst({ where: eq(users.userId, userId) });
    if (!user) return null;

    const role = await getUserRole(user.userId);
    if (!role) return null;

    const scope = await getUserScope(user.userId);

    return {
        id: String(user.userId),
        name: user.name || "",
        email: user.email || "",
        role,
        district: isSuperAdmin(role) ? "Surat Rural" : scope?.districtName,
        districtId: scope ? String(scope.districtId) : undefined,
        subdistrict: scope?.subdistrictName,
        subdistrictId: scope ? String(scope.subdistrictId) : undefined,
        station: scope?.stationName,
        stationId: scope ? String(scope.stationId) : undefined,
        isScopedView: false,
    };
}

export async function getSessionUser(req: Request): Promise<AppUser | null> {
    const cookies = parseCookies(req.headers.get("cookie"));
    const sessionId = cookies.session_id;
    if (!sessionId) return null;

    const session = await db.query.authSessions.findFirst({
        where: and(eq(authSessions.sessionId, sessionId)),
    });

    if (!session) return null;
    if (session.expiresAt.getTime() < Date.now()) {
        await db.delete(authSessions).where(eq(authSessions.sessionId, sessionId));
        return null;
    }

    return toAppUser(session.userId);
}

function parseViewScope(raw: string): ViewScope | null {
    if (!raw) return null;
    try {
        const parsed = JSON.parse(raw) as ViewScope;
        if (!parsed || typeof parsed !== "object") return null;
        return {
            districtId: parsed.districtId,
            subdistrictId: parsed.subdistrictId,
            stationId: parsed.stationId,
        };
    } catch {
        return null;
    }
}

function withScopedView(user: AppUser, patch: Partial<AppUser>): AppUser {
    const next: AppUser = {
        ...user,
        ...patch,
    };

    const isChanged =
        next.role !== user.role ||
        next.districtId !== user.districtId ||
        next.subdistrictId !== user.subdistrictId ||
        next.stationId !== user.stationId;

    return {
        ...next,
        isScopedView: isChanged,
    };
}

export async function resolveScopedUser(sessionUser: AppUser, rawViewScope: string): Promise<AppUser> {
    const viewScope = parseViewScope(rawViewScope);
    if (!viewScope) {
        return {
            ...sessionUser,
            isScopedView: false,
        };
    }

    if (viewScope.stationId) {
        const stationId = Number(viewScope.stationId);
        if (!stationId) return { ...sessionUser, isScopedView: false };

        const scopedStation = await db
            .select({
                stationId: policeStations.stationId,
                stationName: policeStations.name,
                subdistrictId: subdistricts.subdistrictId,
                subdistrictName: subdistricts.name,
                districtId: districts.districtId,
                districtName: districts.name,
            })
            .from(policeStations)
            .innerJoin(subdistricts, eq(policeStations.subdistrictId, subdistricts.subdistrictId))
            .innerJoin(districts, eq(subdistricts.districtId, districts.districtId))
            .where(eq(policeStations.stationId, stationId))
            .limit(1);

        if (!scopedStation.length) return { ...sessionUser, isScopedView: false };
        const station = scopedStation[0];

        const allowed =
            isSuperAdmin(sessionUser.role) ||
            (isDivisionHead(sessionUser.role) && sessionUser.districtId === String(station.districtId)) ||
            (isStationScoped(sessionUser.role) && sessionUser.subdistrictId === String(station.subdistrictId));

        if (!allowed) return { ...sessionUser, isScopedView: false };

        return withScopedView(sessionUser, {
            role: "SUBDISTRICT_OFFICER",
            district: station.districtName,
            districtId: String(station.districtId),
            subdistrict: station.subdistrictName,
            subdistrictId: String(station.subdistrictId),
            station: station.stationName,
            stationId: String(station.stationId),
        });
    }

    if (viewScope.subdistrictId) {
        const subdistrictId = Number(viewScope.subdistrictId);
        if (!subdistrictId) return { ...sessionUser, isScopedView: false };

        const scopedSubdistrict = await db
            .select({
                subdistrictId: subdistricts.subdistrictId,
                subdistrictName: subdistricts.name,
                districtId: districts.districtId,
                districtName: districts.name,
            })
            .from(subdistricts)
            .innerJoin(districts, eq(subdistricts.districtId, districts.districtId))
            .where(eq(subdistricts.subdistrictId, subdistrictId))
            .limit(1);

        if (!scopedSubdistrict.length) return { ...sessionUser, isScopedView: false };
        const subdistrict = scopedSubdistrict[0];

        const allowed =
            isSuperAdmin(sessionUser.role) ||
            (isDivisionHead(sessionUser.role) && sessionUser.districtId === String(subdistrict.districtId)) ||
            (isStationScoped(sessionUser.role) && sessionUser.subdistrictId === String(subdistrict.subdistrictId));

        if (!allowed) return { ...sessionUser, isScopedView: false };

        return withScopedView(sessionUser, {
            role: "SUBDISTRICT_OFFICER",
            district: subdistrict.districtName,
            districtId: String(subdistrict.districtId),
            subdistrict: subdistrict.subdistrictName,
            subdistrictId: String(subdistrict.subdistrictId),
            station: undefined,
            stationId: undefined,
        });
    }

    if (viewScope.districtId) {
        const districtId = Number(viewScope.districtId);
        if (!districtId) return { ...sessionUser, isScopedView: false };

        const scopedDistrict = await db.query.districts.findFirst({
            where: eq(districts.districtId, districtId),
        });

        if (!scopedDistrict) return { ...sessionUser, isScopedView: false };

        const allowed =
            isSuperAdmin(sessionUser.role) ||
            (isDivisionHead(sessionUser.role) && sessionUser.districtId === String(scopedDistrict.districtId));

        if (!allowed) return { ...sessionUser, isScopedView: false };

        return withScopedView(sessionUser, {
            role: "DIVISION_HEAD",
            district: scopedDistrict.name,
            districtId: String(scopedDistrict.districtId),
            subdistrict: undefined,
            subdistrictId: undefined,
            station: undefined,
            stationId: undefined,
        });
    }

    return {
        ...sessionUser,
        isScopedView: false,
    };
}

export function scopedWhere(user: AppUser) {
    if (isSuperAdmin(user.role)) return undefined;
    if (user.stationId) {
        return eq(personnel.subdistrictId, Number(user.subdistrictId));
    }
    if (isDivisionHead(user.role)) {
        return eq(personnel.districtId, Number(user.districtId));
    }
    return eq(personnel.subdistrictId, Number(user.subdistrictId));
}

export function toCsv(rows: Record<string, unknown>[]) {
    if (!rows.length) return "";
    const headers = Object.keys(rows[0]);
    const escaped = (value: unknown) => {
        const str = String(value ?? "");
        if (str.includes(",") || str.includes("\"") || str.includes("\n")) {
            return `"${str.replaceAll("\"", "\"\"")}"`;
        }
        return str;
    };
    const body = rows.map((row) => headers.map((key) => escaped(row[key])).join(","));
    return [headers.join(","), ...body].join("\n");
}

export async function getDistrictSubdistrictMaps() {
    const districtRowsRaw = await db.query.districts.findMany();
    const subdistrictRowsRaw = await db.query.subdistricts.findMany();

    const districtRows = districtRowsRaw.map((district) => {
        const districtRecord = district as Record<string, unknown>;
        return {
            districtId: Number(districtRecord.districtId),
            name: String(districtRecord.name ?? ""),
        };
    });

    const subdistrictRows = subdistrictRowsRaw.map((subdistrict) => {
        const subdistrictRecord = subdistrict as Record<string, unknown>;
        return {
            subdistrictId: Number(subdistrictRecord.subdistrictId),
            districtId: Number(subdistrictRecord.districtId),
            name: String(subdistrictRecord.name ?? ""),
        };
    });

    const districtById = new Map<number, string>();
    const subdistrictById = new Map<number, { name: string; districtId: number }>();

    for (const district of districtRows) {
        districtById.set(district.districtId, district.name);
    }
    for (const subdistrict of subdistrictRows) {
        subdistrictById.set(subdistrict.subdistrictId, {
            name: subdistrict.name,
            districtId: subdistrict.districtId,
        });
    }

    return { districtRows, subdistrictRows, districtById, subdistrictById };
}

export async function getPersonnelRowsForUser(user: AppUser, search?: string) {
    const whereScope = scopedWhere(user);
    const whereSearch = search
        ? or(
            ilike(personnel.name, `%${search}%`),
            ilike(personnel.badge, `%${search}%`),
            ilike(subdistricts.name, `%${search}%`),
        )
        : undefined;

    const where = whereScope && whereSearch ? and(whereScope, whereSearch) : whereScope || whereSearch;

    const rows = await db
        .select({
            id: personnel.personnelId,
            name: personnel.name,
            badge: personnel.badge,
            district: districts.name,
            subdistrict: subdistricts.name,
            status: personnel.status,
            heartRate: personnel.heartRate,
            spO2: personnel.spo2,
            battery: personnel.battery,
            deviceId: personnel.deviceSerial,
        })
        .from(personnel)
        .innerJoin(districts, eq(personnel.districtId, districts.districtId))
        .innerJoin(subdistricts, eq(personnel.subdistrictId, subdistricts.subdistrictId))
        .where(where)
        .orderBy(asc(personnel.name));

    return rows;
}

export async function getTransfersForUser(user: AppUser) {
    const rows = await db
        .select({
            id: transferRequests.transferId,
            personnelId: transferRequests.personnelRef,
            personnelName: personnel.name,
            badge: personnel.badge,
            fromSubdistrict: sql<string>`from_sub.name`,
            fromDistrict: sql<string>`from_dist.name`,
            toSubdistrict: sql<string>`to_sub.name`,
            toDistrict: sql<string>`to_dist.name`,
            reason: transferRequests.reason,
            requestedBy: transferRequests.initiatedBy,
            requestedByRole: roles.roleName,
            status: transferRequests.workflowStatus,
            districtApproval: transferRequests.districtApproval,
            ruralAdminApproval: transferRequests.ruralAdminApproval,
            createdAt: transferRequests.createdAt,
            updatedAt: transferRequests.updatedAt,
        })
        .from(transferRequests)
        .innerJoin(personnel, eq(transferRequests.personnelRef, personnel.personnelId))
        .innerJoin(users, eq(transferRequests.initiatedBy, users.userId))
        .innerJoin(userRoles, eq(userRoles.userId, users.userId))
        .innerJoin(roles, eq(userRoles.roleId, roles.roleId))
        .innerJoin(sql`police_stations as from_ps`, sql`from_ps.station_id = ${transferRequests.fromStationId}`)
        .innerJoin(sql`subdistricts as from_sub`, sql`from_sub.subdistrict_id = from_ps.subdistrict_id`)
        .innerJoin(sql`districts as from_dist`, sql`from_dist.district_id = from_sub.district_id`)
        .innerJoin(sql`police_stations as to_ps`, sql`to_ps.station_id = ${transferRequests.toStationId}`)
        .innerJoin(sql`subdistricts as to_sub`, sql`to_sub.subdistrict_id = to_ps.subdistrict_id`)
        .innerJoin(sql`districts as to_dist`, sql`to_dist.district_id = to_sub.district_id`)
        .orderBy(desc(transferRequests.createdAt));

    if (isSuperAdmin(user.role)) {
        return rows.map((row) => ({
            ...row,
            id: String(row.id),
            requestedBy: String(row.requestedBy),
            createdAt: row.createdAt?.toISOString(),
            updatedAt: row.updatedAt?.toISOString(),
            status: toTransferUiStatus(row.status),
        }));
    }

    if (isDivisionHead(user.role)) {
        return rows
            .filter((row) => row.fromDistrict === user.district || row.toDistrict === user.district)
            .map((row) => ({
                ...row,
                id: String(row.id),
                requestedBy: String(row.requestedBy),
                createdAt: row.createdAt?.toISOString(),
                updatedAt: row.updatedAt?.toISOString(),
                status: toTransferUiStatus(row.status),
            }));
    }

    return rows
        .filter((row) => row.fromSubdistrict === user.subdistrict || row.toSubdistrict === user.subdistrict)
        .map((row) => ({
            ...row,
            id: String(row.id),
            requestedBy: String(row.requestedBy),
            createdAt: row.createdAt?.toISOString(),
            updatedAt: row.updatedAt?.toISOString(),
            status: toTransferUiStatus(row.status),
        }));
}

export async function getStationForSubdistrict(subdistrictId: number) {
    return db.query.policeStations.findFirst({
        where: eq(policeStations.subdistrictId, subdistrictId),
    });
}

export function isAuthorizedToTouchPersonnel(user: AppUser, districtId: number, subdistrictId: number) {
    if (isSuperAdmin(user.role)) return true;
    if (isDivisionHead(user.role)) return Number(user.districtId) === districtId;
    return Number(user.subdistrictId) === subdistrictId;
}

export async function authenticateUser(identifier: string, password: string) {
    const user = await db.query.users.findFirst({
        where: and(
            eq(users.status, "ACTIVE"),
            or(
                eq(users.email, identifier),
                eq(users.badgeId, identifier),
                eq(users.phone, identifier),
                eq(users.karmyogiId, identifier)
            ),
        ),
    });

    if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
        return null;
    }

    return user;
}

export async function createUserForUser(
    user: AppUser,
    payload: {
        name?: string;
        rank?: string;
        age?: number;
        gender?: "male" | "female" | "other";
        bloodGroup?: string;
        email?: string;
        height?: number;
        weight?: number;
        phone?: string;
        emergencyContact?: string;
        badgeId?: string;
        password?: string;
        role: AppRole;
        stationId: number;
    },
) {
    const stationScope = await db
        .select({
            stationId: policeStations.stationId,
            stationName: policeStations.name,
            districtId: districts.districtId,
            districtName: districts.name,
            subdistrictId: subdistricts.subdistrictId,
            subdistrictName: subdistricts.name,
        })
        .from(policeStations)
        .innerJoin(subdistricts, eq(policeStations.subdistrictId, subdistricts.subdistrictId))
        .innerJoin(districts, eq(subdistricts.districtId, districts.districtId))
        .where(eq(policeStations.stationId, payload.stationId))
        .limit(1);

    if (!stationScope.length) {
        return { error: "Invalid station", status: 400 as const };
    }

    const station = stationScope[0];

    if (isDivisionHead(user.role) && Number(user.districtId) !== station.districtId) {
        return { error: "Division heads can only create users within their division", status: 403 as const };
    }

    if (isStationScoped(user.role) && Number(user.stationId) !== station.stationId) {
        return { error: "Station officers can only create users for their own station", status: 403 as const };
    }

    if (!creatableRoles(user.role).includes(payload.role)) {
        return { error: `Your role cannot create ${payload.role} accounts`, status: 403 as const };
    }

    const roleRow = await db.query.roles.findFirst({ where: eq(roles.roleName, payload.role) });
    if (!roleRow) {
        return { error: "Invalid role", status: 400 as const };
    }

    const email = payload.email?.trim() || null;
    const password = payload.password?.trim() || "";

    // An admin may create an account from an email address alone. The officer then
    // receives an invite link and supplies their own name, ID and password.
    const isInvite = !password;
    if (isInvite && !email) {
        return { error: "An email address is required to invite a user", status: 400 as const };
    }

    const inviteToken = isInvite ? randomInviteToken() : null;

    let createdUserId: number;
    try {
        createdUserId = await db.transaction(async (tx) => {
            const [createdUser] = await tx
                .insert(users)
                .values({
                    badgeId: payload.badgeId?.trim() || null,
                    name: payload.name?.trim() || null,
                    rank: payload.rank?.trim() || (isInvite ? null : payload.role),
                    age: payload.age || null,
                    gender: payload.gender || null,
                    bloodGroup: payload.bloodGroup || null,
                    email,
                    phone: payload.phone?.trim() || null,
                    emergencyContact: payload.emergencyContact?.trim() || null,
                    passwordHash: password ? hashPassword(password) : null,
                    status: isInvite ? "PENDING" : "ACTIVE",
                    createdBy: Number(user.id),
                    height: payload.height ?? null,
                    weight: payload.weight ?? null,
                })
                .returning({ userId: users.userId });

            await tx.insert(userRoles).values({
                userId: createdUser.userId,
                roleId: roleRow.roleId,
            });

            await tx.insert(userPostings).values({
                userId: createdUser.userId,
                stationId: station.stationId,
                startDate: new Date(),
                isCurrent: true,
            });

            if (inviteToken) {
                await tx.insert(passwordResetTokens).values({
                    userId: createdUser.userId,
                    token: inviteToken,
                    purpose: "INVITE",
                    expiresAt: new Date(Date.now() + inviteExpiryHours() * 60 * 60 * 1000),
                });
            }

            return createdUser.userId;
        });
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : "Failed to create user";
        if (errorMessage.includes("users_badge_id_unique")) {
            return { error: "Karmyogi ID already exists", status: 409 as const };
        }
        if (errorMessage.includes("users_email_unique")) {
            return { error: "Email already exists", status: 409 as const };
        }
        return { error: "Failed to create user", status: 500 as const };
    }

    // Sent outside the transaction so a mail failure never rolls back the account.
    let inviteEmailSent = false;
    let inviteEmailError: string | undefined;
    if (inviteToken && email) {
        const result = await sendOfficerInviteEmail(email, inviteToken, {
            roleLabel: ROLE_LABELS[payload.role] ?? payload.role,
            station: station.stationName,
            subdistrict: station.subdistrictName,
            district: station.districtName,
        });
        inviteEmailSent = result.success;
        inviteEmailError = result.error;
    }

    return {
        id: String(createdUserId),
        invited: Boolean(inviteToken),
        inviteEmailSent,
        inviteEmailError,
        status: 201 as const,
    };
}

/**
 * Completes an invited account: validates the one-time token, stores the officer's
 * own details and password, then flips the account to ACTIVE.
 */
export async function completeInvite(payload: {
    token: string;
    password: string;
    name?: string;
    badgeId?: string;
    phone?: string;
    emergencyContact?: string;
    height?: number;
    weight?: number;
}) {
    const token = payload.token?.trim();
    if (!token) {
        return { error: "Missing setup token", status: 400 as const };
    }

    const passwordCheck = validatePasswordStrength(payload.password || "");
    if (!passwordCheck.valid) {
        return { error: passwordCheck.error || "Invalid password", status: 400 as const };
    }

    const tokenRow = await db.query.passwordResetTokens.findFirst({
        where: and(
            eq(passwordResetTokens.token, token),
            eq(passwordResetTokens.purpose, "INVITE"),
        ),
    });

    if (!tokenRow || tokenRow.usedAt || tokenRow.expiresAt.getTime() < Date.now()) {
        return { error: "This setup link is invalid or has expired", status: 400 as const };
    }

    const existing = await db.query.users.findFirst({
        where: eq(users.userId, tokenRow.userId),
    });
    if (!existing) {
        return { error: "Account no longer exists", status: 404 as const };
    }

    const badgeId = payload.badgeId?.trim() || existing.badgeId || null;

    try {
        await db.transaction(async (tx) => {
            await tx
                .update(users)
                .set({
                    name: payload.name?.trim() || existing.name,
                    badgeId,
                    karmyogiId:
                        existing.karmyogiId || (badgeId ? generateKarmyogiId(badgeId) : null),
                    phone: payload.phone?.trim() || existing.phone,
                    emergencyContact:
                        payload.emergencyContact?.trim() || existing.emergencyContact,
                    height: payload.height ?? existing.height,
                    weight: payload.weight ?? existing.weight,
                    passwordHash: hashPassword(payload.password),
                    status: "ACTIVE",
                })
                .where(eq(users.userId, existing.userId));

            await tx
                .update(passwordResetTokens)
                .set({ usedAt: new Date() })
                .where(eq(passwordResetTokens.tokenId, tokenRow.tokenId));
        });
    } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to complete setup";
        if (message.includes("users_badge_id_unique") || message.includes("users_karmyogi_id_unique")) {
            return { error: "That Karmyogi ID is already taken", status: 409 as const };
        }
        return { error: "Failed to complete account setup", status: 500 as const };
    }

    return { userId: existing.userId, status: 200 as const };
}

/**
 * Emails the control room the officer's registered phone number along with enough
 * context to reach them. Best-effort: failures are logged, never surfaced to the
 * officer completing their signup.
 */
export async function notifyControlRoomOfOfficerContact(userId: number) {
    const rows = await db
        .select({
            name: users.name,
            phone: users.phone,
            email: users.email,
            badgeId: users.badgeId,
            karmyogiId: users.karmyogiId,
            rank: users.rank,
            emergencyContact: users.emergencyContact,
            roleName: roles.roleName,
            station: policeStations.name,
            subdistrict: subdistricts.name,
            district: districts.name,
        })
        .from(users)
        .leftJoin(userRoles, eq(userRoles.userId, users.userId))
        .leftJoin(roles, eq(roles.roleId, userRoles.roleId))
        .leftJoin(
            userPostings,
            and(eq(userPostings.userId, users.userId), eq(userPostings.isCurrent, true)),
        )
        .leftJoin(policeStations, eq(policeStations.stationId, userPostings.stationId))
        .leftJoin(subdistricts, eq(subdistricts.subdistrictId, policeStations.subdistrictId))
        .leftJoin(districts, eq(districts.districtId, subdistricts.districtId))
        .where(eq(users.userId, userId))
        .limit(1);

    const row = rows[0];
    if (!row?.phone) return { success: false, skipped: true as const };

    try {
        return await sendControlRoomContactEmail({
            name: row.name || row.email || `User ${userId}`,
            phone: row.phone,
            karmyogiId: row.karmyogiId || undefined,
            badgeId: row.badgeId || undefined,
            email: row.email || undefined,
            rank: row.rank || undefined,
            roleLabel: row.roleName
                ? ROLE_LABELS[row.roleName as AppRole] ?? row.roleName
                : undefined,
            station: row.station || undefined,
            subdistrict: row.subdistrict || undefined,
            district: row.district || undefined,
            emergencyContact: row.emergencyContact || undefined,
        });
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error("[CONTROL ROOM] notice failed:", message);
        return { success: false, error: message };
    }
}

export async function createSession(userId: number) {
    const sessionId = randomSessionId();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await db.insert(authSessions).values({
        sessionId,
        userId,
        expiresAt,
    });

    return { sessionId, expiresAt };
}

export async function clearSessionByRequest(req: Request) {
    const cookies = parseCookies(req.headers.get("cookie"));
    if (!cookies.session_id) return;
    await db.delete(authSessions).where(eq(authSessions.sessionId, cookies.session_id));
}

export async function getMetaDistrictsForUser(user: AppUser) {
    const { districtRows, subdistrictRows } = await getDistrictSubdistrictMaps();
    const stationRows = await db.query.policeStations.findMany();
    const people = await db.query.personnel.findMany();
    const alerts = await db
        .select()
        .from(incidentAlerts)
        .where(isNull(incidentAlerts.resolvedAt));

    return districtRows.map((district) => {
        const districtSubdistricts = subdistrictRows.filter((subdistrict) => {
            if (subdistrict.districtId !== district.districtId) return false;
            if (isStationScoped(user.role)) {
                return String(subdistrict.subdistrictId) === user.subdistrictId;
            }
            return true;
        });

        const subdistrictsPayload = districtSubdistricts.map((subdistrict) => {
            const subPeople = people.filter((person) => person.subdistrictId === subdistrict.subdistrictId);
            const onlineCount = subPeople.filter((person) => person.status === "online").length;
            const alertCount = alerts.filter((alert) => alert.subdistrictId === subdistrict.subdistrictId).length;
            const subStations = stationRows.filter((station) => station.subdistrictId === subdistrict.subdistrictId);

            const stationsPayload = subStations.map((station) => ({
                id: String(station.stationId),
                name: station.name,
                subdistrictId: String(subdistrict.subdistrictId),
                personnel: subPeople.length,
                devices: subPeople.filter((person) => !!person.deviceSerial).length,
                alerts: alertCount,
                onlineRate: subPeople.length ? Math.round((onlineCount / subPeople.length) * 100) : 0,
            }));

            return {
                id: String(subdistrict.subdistrictId),
                name: subdistrict.name,
                districtId: String(district.districtId),
                personnel: subPeople.length,
                devices: subPeople.filter((person) => !!person.deviceSerial).length,
                alerts: alertCount,
                onlineRate: subPeople.length ? Math.round((onlineCount / subPeople.length) * 100) : 0,
                stations: stationsPayload,
            };
        });

        const districtPeople = people.filter((person) => person.districtId === district.districtId);
        const districtOnline = districtPeople.filter((person) => person.status === "online").length;
        const districtAlerts = alerts.filter((alert) => alert.districtId === district.districtId).length;

        return {
            id: String(district.districtId),
            name: district.name,
            personnel: districtPeople.length,
            devices: districtPeople.filter((person) => !!person.deviceSerial).length,
            alerts: districtAlerts,
            onlineRate: districtPeople.length ? Math.round((districtOnline / districtPeople.length) * 100) : 0,
            subdistricts: subdistrictsPayload,
        };
    }).filter((district) => isSuperAdmin(user.role) || district.id === user.districtId);
}

export async function getDashboardMetaForUser(user: AppUser) {
    const staleAfterMs = Number(process.env.PERSONNEL_LIVE_STALE_MS || 60_000);

    const [districtRows, subdistrictRows, stationRows, unresolvedAlerts, unresolvedHealthAlertsRaw, officerRowsRaw] = await Promise.all([
        db.query.districts.findMany(),
        db.query.subdistricts.findMany(),
        db.query.policeStations.findMany(),
        db
            .select({
                districtId: incidentAlerts.districtId,
                subdistrictId: incidentAlerts.subdistrictId,
            })
            .from(incidentAlerts)
            .where(isNull(incidentAlerts.resolvedAt)),
        db
            .select({
                userId: healthAlerts.userId,
                severity: healthAlerts.severity,
            })
            .from(healthAlerts)
            .where(isNull(healthAlerts.resolvedAt)),
        db
            .select({
                userId: users.userId,
                districtId: districts.districtId,
                districtName: districts.name,
                subdistrictId: subdistricts.subdistrictId,
                subdistrictName: subdistricts.name,
                stationId: policeStations.stationId,
                stationName: policeStations.name,
                livePulse: healthLatest.pulse,
                liveSpo2: healthLatest.spo2,
                liveTemperature: healthLatest.temperature,
                liveUpdatedAt: healthLatest.lastUpdated,
                liveIr: healthLatest.ir,
                liveRed: healthLatest.red,
                deviceSerial: devices.serialNo,
                deviceConnectionStatus: devices.connectionStatus,
            })
            .from(users)
            .innerJoin(userRoles, eq(userRoles.userId, users.userId))
            .innerJoin(roles, eq(roles.roleId, userRoles.roleId))
            .innerJoin(userPostings, eq(userPostings.userId, users.userId))
            .innerJoin(policeStations, eq(policeStations.stationId, userPostings.stationId))
            .innerJoin(subdistricts, eq(subdistricts.subdistrictId, policeStations.subdistrictId))
            .innerJoin(districts, eq(districts.districtId, subdistricts.districtId))
            .leftJoin(healthLatest, eq(healthLatest.userId, users.userId))
            .leftJoin(userDevices, and(eq(userDevices.userId, users.userId), isNull(userDevices.removedAt)))
            .leftJoin(devices, eq(devices.deviceId, userDevices.deviceId))
            .where(
                and(
                    eq(users.status, "ACTIVE"),
                    eq(userPostings.isCurrent, true),
                    inArray(roles.roleName, [...FIELD_OFFICER_ROLES]),
                ),
            ),
    ]);

    const officerRows = officerRowsRaw as OfficerSnapshotRow[];
    const scopedOfficerRows = scopeOfficerRowsForDashboard(user, officerRows);

    const allowedDistrictIds = new Set(scopedOfficerRows.map((row) => row.districtId));
    const allowedSubdistrictIds = new Set(scopedOfficerRows.map((row) => row.subdistrictId));
    const allowedStationIds = new Set(scopedOfficerRows.map((row) => row.stationId));

    const scopedAlerts = unresolvedAlerts.filter((alert) => {
        if (isSuperAdmin(user.role)) return true;
        if (isDivisionHead(user.role)) {
            return String(alert.districtId) === String(user.districtId);
        }
        return String(alert.subdistrictId) === String(user.subdistrictId);
    });
    const activeAlertMap = new Map<number, "critical" | "warning">();
    for (const alert of unresolvedHealthAlertsRaw) {
        const current = activeAlertMap.get(alert.userId);
        if (alert.severity === "HIGH") {
            activeAlertMap.set(alert.userId, "critical");
        } else if (alert.severity === "MEDIUM" && current !== "critical") {
            activeAlertMap.set(alert.userId, "warning");
        }
    }

    let totalHealthAlerts = 0;
    const healthAlertsPerSubdistrict = new Map<number, number>();
    const healthAlertsPerDistrict = new Map<number, number>();
    for (const officer of scopedOfficerRows) {
        if (activeAlertMap.has(officer.userId)) {
            totalHealthAlerts++;
            healthAlertsPerSubdistrict.set(officer.subdistrictId, (healthAlertsPerSubdistrict.get(officer.subdistrictId) || 0) + 1);
            healthAlertsPerDistrict.set(officer.districtId, (healthAlertsPerDistrict.get(officer.districtId) || 0) + 1);
        }
    }

    const summaryHealthDistribution = toHealthDistribution(scopedOfficerRows, staleAfterMs, activeAlertMap);
    const onlineCount = scopedOfficerRows.length - summaryHealthDistribution.offline;

    const summary = {
        totalPersonnel: scopedOfficerRows.length,
        activeDevices: scopedOfficerRows.filter(
            (row) => !!row.deviceSerial && row.deviceConnectionStatus !== "offline",
        ).length,
        activeAlerts: scopedAlerts.length + totalHealthAlerts,
        riskIndex: scopedOfficerRows.length
            ? Math.round(
                ((summaryHealthDistribution.critical + summaryHealthDistribution.warning) / scopedOfficerRows.length) *
                100,
            )
            : 0,
        onlineRate: scopedOfficerRows.length ? Math.round((onlineCount / scopedOfficerRows.length) * 100) : 0,
    };

    const districtPayload = districtRows
        .filter((district) => allowedDistrictIds.has(district.districtId as number))
        .map((district) => {
            const districtOfficerRows = scopedOfficerRows.filter((row) => row.districtId === district.districtId);

            const districtSubdistrictRows = subdistrictRows
                .filter(
                    (subdistrict) =>
                        subdistrict.districtId === district.districtId &&
                        allowedSubdistrictIds.has(subdistrict.subdistrictId as number),
                )
                .map((subdistrict) => {
                    const subdistrictOfficerRows = districtOfficerRows.filter(
                        (row) => row.subdistrictId === subdistrict.subdistrictId,
                    );

                    const subdistrictStations = stationRows
                        .filter(
                            (station) =>
                                station.subdistrictId === subdistrict.subdistrictId &&
                                allowedStationIds.has(station.stationId as number),
                        )
                        .map((station) => {
                            const stationOfficerRows = subdistrictOfficerRows.filter(
                                (row) => row.stationId === station.stationId,
                            );

                            return {
                                id: String(station.stationId),
                                name: station.name,
                                subdistrictId: String(subdistrict.subdistrictId),
                                personnel: stationOfficerRows.length,
                                devices: stationOfficerRows.filter((row) => !!row.deviceSerial).length,
                                alerts: scopedAlerts.filter(
                                    (alert) => alert.subdistrictId === subdistrict.subdistrictId,
                                ).length,
                                onlineRate: toOnlineRate(stationOfficerRows, staleAfterMs, activeAlertMap),
                            };
                        });

                    return {
                        id: String(subdistrict.subdistrictId),
                        name: subdistrict.name,
                        districtId: String(district.districtId),
                        personnel: subdistrictOfficerRows.length,
                        devices: subdistrictOfficerRows.filter((row) => !!row.deviceSerial).length,
                        alerts: scopedAlerts.filter((alert) => alert.subdistrictId === subdistrict.subdistrictId).length + (healthAlertsPerSubdistrict.get(subdistrict.subdistrictId as number) || 0),
                        onlineRate: toOnlineRate(subdistrictOfficerRows, staleAfterMs, activeAlertMap),
                        stations: subdistrictStations,
                    };
                });

            return {
                id: String(district.districtId),
                name: district.name,
                personnel: districtOfficerRows.length,
                devices: districtOfficerRows.filter((row) => !!row.deviceSerial).length,
                alerts: scopedAlerts.filter((alert) => alert.districtId === district.districtId).length + (healthAlertsPerDistrict.get(district.districtId as number) || 0),
                onlineRate: toOnlineRate(districtOfficerRows, staleAfterMs, activeAlertMap),
                subdistricts: districtSubdistrictRows,
            };
        });

    return {
        summary,
        healthDistribution: summaryHealthDistribution,
        districts: districtPayload,
    };
}

/**
 * @deprecated The alert feed now lives in `alerts-service`, which also owns
 * acknowledgement and resolution. Kept as a thin delegation so the scenario
 * scripts keep working against a single implementation.
 */
export async function getAlertsForUser(user: AppUser) {
    const { alerts } = await listAlertsForUser(user);
    return alerts;
}

export async function getDevicesForUser(user: AppUser) {
    // The current wearer comes from user_devices, the assignment timeline the
    // ingest path maintains. personnel.device_serial is a legacy denormalised
    // pointer that nothing keeps current, so it is only a fallback for watches
    // that have never reported in.
    const rows = await db
        .select({
            id: devices.serialNo,
            name: devices.name,
            status: devices.connectionStatus,
            battery: devices.battery,
            firmware: devices.firmware,
            lastSync: devices.lastSync,
            wearerName: users.name,
            wearerUserId: users.userId,
            wearerSubdistrictId: subdistricts.subdistrictId,
            wearerDistrictId: districts.districtId,
            legacyName: personnel.name,
            legacySubdistrictId: personnel.subdistrictId,
            legacyDistrictId: personnel.districtId,
        })
        .from(devices)
        .leftJoin(
            userDevices,
            and(eq(userDevices.deviceId, devices.deviceId), isNull(userDevices.removedAt)),
        )
        .leftJoin(users, eq(users.userId, userDevices.userId))
        .leftJoin(
            userPostings,
            and(eq(userPostings.userId, users.userId), eq(userPostings.isCurrent, true)),
        )
        .leftJoin(policeStations, eq(policeStations.stationId, userPostings.stationId))
        .leftJoin(subdistricts, eq(subdistricts.subdistrictId, policeStations.subdistrictId))
        .leftJoin(districts, eq(districts.districtId, subdistricts.districtId))
        .leftJoin(personnel, eq(personnel.deviceSerial, devices.serialNo))
        .orderBy(asc(devices.serialNo));

    const scoped = rows.filter((row) => {
        if (isSuperAdmin(user.role)) return true;
        const districtId = row.wearerDistrictId ?? row.legacyDistrictId;
        const subdistrictId = row.wearerSubdistrictId ?? row.legacySubdistrictId;
        if (isDivisionHead(user.role)) {
            return districtId === Number(user.districtId);
        }
        return subdistrictId === Number(user.subdistrictId);
    });

    return scoped.map((row) => ({
        id: row.id,
        name: row.name,
        assignedTo: row.wearerName || row.legacyName || "Unassigned",
        assignedUserId: row.wearerUserId ?? null,
        status: row.status,
        battery: row.battery,
        firmware: row.firmware,
        lastSync: row.lastSync
            ? `${Math.max(1, Math.round((Date.now() - row.lastSync.getTime()) / 60000))} min ago`
            : "Never",
    }));
}

export async function getOfficerDirectoryForUser(user: AppUser, stationIds?: number[]) {
    return getPersonnelOfficersForUser(user, stationIds);
}

export async function getPersonnelOfficersForUser(user: AppUser, stationIds?: number[]) {
    const staleAfterMs = Number(process.env.PERSONNEL_LIVE_STALE_MS || 300_000);
    const stationIdFilter = stationIds && stationIds.length ? inArray(policeStations.stationId, stationIds) : undefined;
    console.log("Personnel query user context", {
        ...user
    });

    const scopedFilter =
        isSuperAdmin(user.role)
            ? undefined
            : isDivisionHead(user.role)
                ? eq(districts.districtId, Number(user.districtId))
                : eq(policeStations.stationId, Number(user.stationId));

    const where = and(
        inArray(users.status, ["ACTIVE", "PENDING"]),
        eq(userPostings.isCurrent, true),
        inArray(roles.roleName, [...FIELD_OFFICER_ROLES]),
        scopedFilter,
        stationIdFilter,
    );

    const rows = await db
        .select({
            userId: users.userId,
            badgeId: users.badgeId,
            karmyogiId: users.karmyogiId,
            name: users.name,
            email: users.email,
            accountStatus: users.status,
            rank: users.rank,
            age: users.age,
            gender: users.gender,
            bloodGroup: users.bloodGroup,
            phone: users.phone,
            emergencyContact: users.emergencyContact,
            district: districts.name,
            subdistrict: subdistricts.name,
            stationId: policeStations.stationId,
            station: policeStations.name,
            livePulse: healthLatest.pulse,
            liveSpo2: healthLatest.spo2,
            liveTemperature: healthLatest.temperature,
            liveUpdatedAt: healthLatest.lastUpdated,
            liveIr: healthLatest.ir,
            liveRed: healthLatest.red,
            liveLatitude: healthLatest.latitude,
            liveLongitude: healthLatest.longitude,
            liveAltitude: healthLatest.altitude,
            deviceSerial: devices.serialNo,
            deviceBattery: devices.battery,
            deviceConnectionStatus: devices.connectionStatus,
            deviceLastSync: devices.lastSync,
        })
        .from(users)
        .innerJoin(userRoles, eq(userRoles.userId, users.userId))
        .innerJoin(roles, eq(roles.roleId, userRoles.roleId))
        .innerJoin(userPostings, eq(userPostings.userId, users.userId))
        .innerJoin(policeStations, eq(policeStations.stationId, userPostings.stationId))
        .innerJoin(subdistricts, eq(subdistricts.subdistrictId, policeStations.subdistrictId))
        .innerJoin(districts, eq(districts.districtId, subdistricts.districtId))
        .leftJoin(healthLatest, eq(healthLatest.userId, users.userId))
        .leftJoin(userDevices, and(eq(userDevices.userId, users.userId), isNull(userDevices.removedAt)))
        .leftJoin(devices, eq(devices.deviceId, userDevices.deviceId))
        .where(where)
        .orderBy(asc(users.name));
    const unresolvedHealthAlertsRaw = await db
        .select({
            userId: healthAlerts.userId,
            severity: healthAlerts.severity,
        })
        .from(healthAlerts)
        .where(isNull(healthAlerts.resolvedAt));

    const activeAlertMap = new Map<number, "critical" | "warning">();
    for (const alert of unresolvedHealthAlertsRaw) {
        const current = activeAlertMap.get(alert.userId);
        if (alert.severity === "HIGH") {
            activeAlertMap.set(alert.userId, "critical");
        } else if (alert.severity === "MEDIUM" && current !== "critical") {
            activeAlertMap.set(alert.userId, "warning");
        }
    }


    return rows.map((row) => {
        const isPendingSetup = row.accountStatus === "PENDING";
        const numericBadge = (row.badgeId || "").replace(/[^0-9]/g, "");

        const liveUpdatedAt = row.liveUpdatedAt ? new Date(row.liveUpdatedAt) : null;
        const hasLiveTimestamp = !!liveUpdatedAt && Number.isFinite(liveUpdatedAt.getTime());
        const timeSinceUpdateMs = hasLiveTimestamp ? Date.now() - liveUpdatedAt.getTime() : null;
        const isDataStale =
            typeof timeSinceUpdateMs === "number" &&
            timeSinceUpdateMs > staleAfterMs;

        const heartRate = row.livePulse ?? 0;
        const spo2 = row.liveSpo2 ?? 0;
        const temperature = row.liveTemperature ? Number(row.liveTemperature.toFixed(1)) : 0;

        const deviceOffline = row.deviceConnectionStatus === "offline";
        let status: "offline" | "critical" | "warning" | "normal" = "normal";

        if (isPendingSetup || !hasLiveTimestamp || isDataStale || deviceOffline) {
            status = "offline";
        } else {
            const alertSeverity = activeAlertMap.get(row.userId);
            if (alertSeverity) {
                status = alertSeverity;
            }
        }

        const batteryLevel = Math.max(0, Math.min(100, row.deviceBattery ?? 0));

        const lastUpdated = row.liveUpdatedAt
            ? new Date(row.liveUpdatedAt).toISOString()
            : new Date(Date.now() - staleAfterMs).toISOString();

        const latitude = typeof row.liveLatitude === "number" ? row.liveLatitude : null;
        const longitude = typeof row.liveLongitude === "number" ? row.liveLongitude : null;
        const altitude = typeof row.liveAltitude === "number" ? row.liveAltitude : null;
        const hasLocation = latitude !== null && longitude !== null;
        const locationSource = !hasLocation
            ? "unavailable"
            : isDataStale
                ? "last_seen"
                : "live";

        return {
            id: String(row.userId),
            userId: String(row.userId),
            badgeId: row.badgeId || "",
            karmyogiId: row.karmyogiId || "",
            name: row.name || row.email || "Pending setup",
            email: row.email || "",
            isPendingSetup,
            rank: row.rank || "Constable",
            age: row.age || 30,
            gender: (row.gender || "other") as "male" | "female" | "other",
            bloodGroup: row.bloodGroup || "O+",
            contact: row.phone || "",
            emergencyContact: row.emergencyContact || row.phone || "",
            district: row.district,
            subdistrict: row.subdistrict,
            stationId: String(row.stationId),
            station: row.station,
            deviceId: row.deviceSerial || `WB-${(numericBadge || String(row.userId)).padStart(4, "0")}`,
            status,
            heartRate,
            spo2,
            temperature,
            stressLevel: status === "critical" ? 9 : status === "warning" ? 6 : status === "offline" ? 0 : 3,
            batteryLevel,
            lastUpdated,
            isDataStale,
            lastSeenSeconds: isDataStale && typeof timeSinceUpdateMs === "number" ? Math.floor(timeSinceUpdateMs / 1000) : null,
            latitude,
            longitude,
            altitude,
            locationSource,
            isOnDuty: true,
            dutyHours: 0,
        };
    });
}

const SAMPLE_FIRST_NAMES = [
    "Rajesh",
    "Suresh",
    "Mahesh",
    "Dinesh",
    "Ramesh",
    "Vikram",
    "Anil",
    "Sunil",
    "Vijay",
    "Sanjay",
    "Ajay",
    "Pravin",
    "Nilesh",
    "Hitesh",
    "Mukesh",
    "Naresh",
    "Meera",
    "Kavita",
    "Pooja",
    "Neha",
    "Nidhi",
    "Priya",
    "Sejal",
    "Asha",
];

const SAMPLE_LAST_NAMES = [
    "Patel",
    "Shah",
    "Desai",
    "Mehta",
    "Joshi",
    "Parmar",
    "Solanki",
    "Chauhan",
    "Rathod",
    "Thakor",
    "Gohil",
    "Jadeja",
    "Vaghela",
    "Makwana",
    "Chavda",
    "Barot",
    "Raval",
    "Panchal",
    "Suthar",
    "Mistry",
];

const SAMPLE_RANKS = ["Constable", "Head Constable", "ASI", "PSI", "PI"];
const SAMPLE_BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

export async function createSampleOfficersForUser(user: AppUser) {
    if (!isSuperAdmin(user.role)) {
        return { error: "Only Rural Admin can create sample officers", status: 403 as const };
    }

    const stationScopes = await db
        .select({
            stationId: policeStations.stationId,
            stationName: policeStations.name,
            subdistrictName: subdistricts.name,
            districtName: districts.name,
        })
        .from(policeStations)
        .innerJoin(subdistricts, eq(policeStations.subdistrictId, subdistricts.subdistrictId))
        .innerJoin(districts, eq(subdistricts.districtId, districts.districtId));

    const stationOfficerRows = stationScopes.flatMap((station) => {
        return [0, 1, 2].map((index) => {
            const seed = station.stationId * 31 + index * 17;
            const firstName = SAMPLE_FIRST_NAMES[seed % SAMPLE_FIRST_NAMES.length];
            const lastName = SAMPLE_LAST_NAMES[(seed + 11) % SAMPLE_LAST_NAMES.length];
            const rank = SAMPLE_RANKS[(seed + 7) % SAMPLE_RANKS.length];
            const age = 24 + (seed % 21);
            const gender = (seed % 3 === 0 ? "female" : seed % 3 === 1 ? "male" : "other") as
                | "male"
                | "female"
                | "other";
            const bloodGroup = SAMPLE_BLOOD_GROUPS[(seed + 3) % SAMPLE_BLOOD_GROUPS.length];
            const officerSeq = String(station.stationId).padStart(2, "0") + String(index + 1).padStart(2, "0");
            const cleanStation = station.stationName.toLowerCase().replace(/\s+/g, "");
            const email = `${firstName.toLowerCase()}.${lastName.toLowerCase()}.${cleanStation}${index + 1}@suratpolice.gov.in`;

            return {
                badgeId: `SO-${officerSeq}`,
                name: `${rank} ${firstName} ${lastName}`,
                rank,
                age,
                gender,
                bloodGroup,
                phone: `9${String(100000000 + seed).slice(0, 9)}`,
                emergencyContact: `9${String(400000000 + seed).slice(0, 9)}`,
                email,
                passwordHash: hashPassword("password123"),
                stationId: station.stationId,
            };
        });
    });

    const roleRow = await db.query.roles.findFirst({ where: eq(roles.roleName, "SUBDISTRICT_OFFICER") });
    if (!roleRow) {
        return { error: "Role SUBDISTRICT_OFFICER is missing", status: 400 as const };
    }

    let created = 0;
    let skipped = 0;

    for (const sampleOfficer of stationOfficerRows) {
        const existing = await db.query.users.findFirst({
            where: or(eq(users.badgeId, sampleOfficer.badgeId), eq(users.email, sampleOfficer.email)),
        });

        if (existing) {
            skipped += 1;

            const existingRole = await db.query.userRoles.findFirst({
                where: and(eq(userRoles.userId, existing.userId), eq(userRoles.roleId, roleRow.roleId)),
            });

            if (!existingRole) {
                await db.insert(userRoles).values({
                    userId: existing.userId,
                    roleId: roleRow.roleId,
                });
            }

            const existingPosting = await db.query.userPostings.findFirst({
                where: and(eq(userPostings.userId, existing.userId), eq(userPostings.isCurrent, true)),
            });

            if (!existingPosting) {
                await db.insert(userPostings).values({
                    userId: existing.userId,
                    stationId: sampleOfficer.stationId,
                    startDate: new Date(),
                    isCurrent: true,
                });
            }
            continue;
        }

        const [createdUser] = await db
            .insert(users)
            .values({
                badgeId: sampleOfficer.badgeId,
                name: sampleOfficer.name,
                rank: sampleOfficer.rank,
                age: sampleOfficer.age,
                gender: sampleOfficer.gender,
                bloodGroup: sampleOfficer.bloodGroup,
                phone: sampleOfficer.phone,
                emergencyContact: sampleOfficer.emergencyContact,
                email: sampleOfficer.email,
                passwordHash: sampleOfficer.passwordHash,
                status: "ACTIVE",
                createdBy: Number(user.id),
            })
            .returning({ userId: users.userId });

        await db.insert(userRoles).values({
            userId: createdUser.userId,
            roleId: roleRow.roleId,
        });

        await db.insert(userPostings).values({
            userId: createdUser.userId,
            stationId: sampleOfficer.stationId,
            startDate: new Date(),
            isCurrent: true,
        });

        created += 1;
    }

    return {
        created,
        skipped,
        total: stationOfficerRows.length,
    };
}

export async function archiveOfficerForUser(user: AppUser, targetUserId: number) {
    if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
        return { error: "Invalid user id", status: 400 as const };
    }

    if (Number(user.id) === targetUserId) {
        return { error: "You cannot archive your own account", status: 403 as const };
    }

    const targetRows = await db
        .select({
            userId: users.userId,
            status: users.status,
            roleName: roles.roleName,
            districtId: districts.districtId,
            subdistrictId: subdistricts.subdistrictId,
            stationId: policeStations.stationId,
        })
        .from(users)
        .innerJoin(userRoles, eq(userRoles.userId, users.userId))
        .innerJoin(roles, eq(roles.roleId, userRoles.roleId))
        .leftJoin(userPostings, and(eq(userPostings.userId, users.userId), eq(userPostings.isCurrent, true)))
        .leftJoin(policeStations, eq(policeStations.stationId, userPostings.stationId))
        .leftJoin(subdistricts, eq(subdistricts.subdistrictId, policeStations.subdistrictId))
        .leftJoin(districts, eq(districts.districtId, subdistricts.districtId))
        .where(eq(users.userId, targetUserId))
        .limit(1);

    if (!targetRows.length) {
        return { error: "Officer not found", status: 404 as const };
    }

    const target = targetRows[0];

    if (!isFieldOfficerRole(target.roleName)) {
        return { error: "Only officer accounts can be archived from this screen", status: 403 as const };
    }

    const allowed =
        isSuperAdmin(user.role) ||
        (isDivisionHead(user.role) && Number(user.districtId) === target.districtId) ||
        (isStationScoped(user.role) && Number(user.stationId) === target.stationId);

    if (!allowed) {
        return { error: "Forbidden", status: 403 as const };
    }

    if (target.status === "ARCHIVE") {
        return { ok: true, status: 200 as const };
    }

    await db.transaction(async (tx) => {
        await tx
            .update(users)
            .set({ status: "ARCHIVE" })
            .where(eq(users.userId, target.userId));

        await tx
            .update(userPostings)
            .set({
                isCurrent: false,
                endDate: new Date(),
            })
            .where(and(eq(userPostings.userId, target.userId), eq(userPostings.isCurrent, true)));

        await tx.delete(authSessions).where(eq(authSessions.userId, target.userId));
    });

    return { ok: true, status: 200 as const };
}

export async function addPersonnelForUser(
    user: AppUser,
    payload: { name: string; badge: string; subdistrictId: number; deviceId?: string },
) {
    const subdistrict = await db.query.subdistricts.findFirst({
        where: eq(subdistricts.subdistrictId, payload.subdistrictId),
    });

    if (!subdistrict) {
        return { error: "Invalid subdistrict", status: 400 as const };
    }

    if (!isAuthorizedToTouchPersonnel(user, subdistrict.districtId, subdistrict.subdistrictId)) {
        return { error: "Forbidden", status: 403 as const };
    }

    const recordId = `p${randomUUID().replace(/-/g, "")}`;
    const [created] = await db
        .insert(personnel)
        .values({
            personnelId: recordId,
            name: payload.name,
            badge: payload.badge,
            districtId: subdistrict.districtId,
            subdistrictId: subdistrict.subdistrictId,
            status: "online",
            heartRate: 72 + Math.floor(Math.random() * 20),
            spo2: 95 + Math.floor(Math.random() * 4),
            battery: 50 + Math.floor(Math.random() * 50),
            deviceSerial: payload.deviceId || null,
        })
        .returning();

    return { id: created.personnelId, status: 201 as const };
}

export async function deletePersonnelForUser(user: AppUser, personnelId: string) {
    const row = await db.query.personnel.findFirst({
        where: eq(personnel.personnelId, personnelId),
    });

    if (!row) {
        return { error: "Not found", status: 404 as const };
    }

    if (!isAuthorizedToTouchPersonnel(user, row.districtId, row.subdistrictId)) {
        return { error: "Forbidden", status: 403 as const };
    }

    await db.delete(personnel).where(eq(personnel.personnelId, personnelId));
    return { ok: true, status: 200 as const };
}

export async function initiateTransferForUser(
    user: AppUser,
    payload: { personnelId: string; toSubdistrictId: number; reason?: string },
) {
    const transferRef = payload.personnelId?.trim();
    if (!transferRef || !payload.toSubdistrictId) {
        return { error: "Invalid transfer payload", status: 400 as const };
    }

    let person = await db.query.personnel.findFirst({
        where: eq(personnel.personnelId, transferRef),
    });

    let sourceStationId: number | undefined;

    if (!person) {
        const officerUserId = Number(transferRef);
        if (!officerUserId) {
            return { error: "Invalid transfer payload", status: 400 as const };
        }

        const officer = await db
            .select({
                userId: users.userId,
                badgeId: users.badgeId,
                name: users.name,
                stationId: policeStations.stationId,
                subdistrictId: subdistricts.subdistrictId,
                districtId: districts.districtId,
            })
            .from(users)
            .innerJoin(userRoles, eq(userRoles.userId, users.userId))
            .innerJoin(roles, eq(roles.roleId, userRoles.roleId))
            .innerJoin(userPostings, eq(userPostings.userId, users.userId))
            .innerJoin(policeStations, eq(policeStations.stationId, userPostings.stationId))
            .innerJoin(subdistricts, eq(subdistricts.subdistrictId, policeStations.subdistrictId))
            .innerJoin(districts, eq(districts.districtId, subdistricts.districtId))
            .where(
                and(
                    eq(users.userId, officerUserId),
                    eq(users.status, "ACTIVE"),
                    eq(userPostings.isCurrent, true),
                    inArray(roles.roleName, [...FIELD_OFFICER_ROLES]),
                ),
            )
            .limit(1);

        if (!officer.length) {
            return { error: "Personnel not found", status: 404 as const };
        }

        const officerRow = officer[0];
        if (!isAuthorizedToTouchPersonnel(user, officerRow.districtId, officerRow.subdistrictId)) {
            return { error: "Forbidden", status: 403 as const };
        }

        sourceStationId = officerRow.stationId;

        if (!officerRow.badgeId || !officerRow.name) {
            return {
                error: "This officer has not finished account setup yet, so they cannot be transferred",
                status: 400 as const,
            };
        }

        const existingByBadge = await db.query.personnel.findFirst({
            where: eq(personnel.badge, officerRow.badgeId),
        });

        if (existingByBadge) {
            if (
                existingByBadge.districtId !== officerRow.districtId ||
                existingByBadge.subdistrictId !== officerRow.subdistrictId
            ) {
                await db
                    .update(personnel)
                    .set({
                        districtId: officerRow.districtId,
                        subdistrictId: officerRow.subdistrictId,
                        updatedAt: new Date(),
                    })
                    .where(eq(personnel.personnelId, existingByBadge.personnelId));

                person = {
                    ...existingByBadge,
                    districtId: officerRow.districtId,
                    subdistrictId: officerRow.subdistrictId,
                };
            } else {
                person = existingByBadge;
            }
        } else {
            const createdPersonnelId = `u${officerRow.userId}`;
            const [created] = await db
                .insert(personnel)
                .values({
                    personnelId: createdPersonnelId,
                    name: officerRow.name,
                    badge: officerRow.badgeId,
                    districtId: officerRow.districtId,
                    subdistrictId: officerRow.subdistrictId,
                    status: "online",
                    heartRate: 74,
                    spo2: 97,
                    battery: 85,
                    deviceSerial: null,
                })
                .returning();

            person = created;
        }
    }

    if (!person) {
        return { error: "Personnel not found", status: 404 as const };
    }

    if (!isAuthorizedToTouchPersonnel(user, person.districtId, person.subdistrictId)) {
        return { error: "Forbidden", status: 403 as const };
    }

    const sourceStation = sourceStationId
        ? await db.query.policeStations.findFirst({ where: eq(policeStations.stationId, sourceStationId) })
        : await getStationForSubdistrict(person.subdistrictId);
    const destStation = await getStationForSubdistrict(payload.toSubdistrictId);
    if (!sourceStation || !destStation) {
        return { error: "Could not resolve stations", status: 400 as const };
    }

    const sourceSub = await db.query.subdistricts.findFirst({
        where: eq(subdistricts.subdistrictId, person.subdistrictId),
    });
    const destSub = await db.query.subdistricts.findFirst({
        where: eq(subdistricts.subdistrictId, payload.toSubdistrictId),
    });
    if (!sourceSub || !destSub) {
        return { error: "Invalid subdistrict", status: 400 as const };
    }

    const sameDistrict = sourceSub.districtId === destSub.districtId;

    let status: "PENDING" | "APPROVED" | "REJECTED" = "PENDING";
    let workflowStatus: "pending_district" | "pending_rural_admin" | "approved" | "denied" =
        "pending_district";
    let districtApproval: "pending" | "approved" | "denied" | "not_required" = "pending";
    let ruralAdminApproval: "pending" | "approved" | "denied" | "not_required" = "pending";

    if (isSuperAdmin(user.role)) {
        status = "APPROVED";
        workflowStatus = "approved";
        districtApproval = "not_required";
        ruralAdminApproval = "approved";
    } else if (isDivisionHead(user.role)) {
        districtApproval = "approved";
        if (sameDistrict) {
            status = "APPROVED";
            workflowStatus = "approved";
            ruralAdminApproval = "not_required";
        } else {
            status = "PENDING";
            workflowStatus = "pending_rural_admin";
            ruralAdminApproval = "pending";
        }
    }

    const [createdTransfer] = await db
        .insert(transferRequests)
        .values({
            personnelRef: person.personnelId,
            officerId: Number(user.id),
            fromStationId: sourceStation.stationId,
            toStationId: destStation.stationId,
            initiatedBy: Number(user.id),
            status,
            reason: payload.reason?.trim() || null,
            workflowStatus,
            districtApproval,
            ruralAdminApproval,
            createdAt: new Date(),
            updatedAt: new Date(),
        })
        .returning();

    if (status === "APPROVED") {
        await db
            .update(personnel)
            .set({
                districtId: destSub.districtId,
                subdistrictId: destSub.subdistrictId,
                updatedAt: new Date(),
            })
            .where(eq(personnel.personnelId, person.personnelId));
    }

    return { id: String(createdTransfer.transferId), status: workflowStatus, httpStatus: 201 as const };
}

export async function approveTransferForUser(user: AppUser, transferId: number) {
    const transfer = await db.query.transferRequests.findFirst({
        where: eq(transferRequests.transferId, transferId),
    });

    if (!transfer) {
        return { error: "Transfer not found", status: 404 as const };
    }

    if (isDivisionHead(user.role) && transfer.districtApproval === "pending") {
        const sourceStation = await db.query.policeStations.findFirst({ where: eq(policeStations.stationId, transfer.fromStationId) });
        const destStation = await db.query.policeStations.findFirst({ where: eq(policeStations.stationId, transfer.toStationId) });
        if (!sourceStation || !destStation) {
            return { error: "Station not found", status: 400 as const };
        }

        const sourceSub = await db.query.subdistricts.findFirst({ where: eq(subdistricts.subdistrictId, sourceStation.subdistrictId) });
        const destSub = await db.query.subdistricts.findFirst({ where: eq(subdistricts.subdistrictId, destStation.subdistrictId) });

        if (!sourceSub || !destSub) {
            return { error: "Subdistrict not found", status: 400 as const };
        }

        if (Number(user.districtId) !== sourceSub.districtId && Number(user.districtId) !== destSub.districtId) {
            return { error: "Not authorized to approve transfers outside your district", status: 403 as const };
        }

        if (sourceStation.subdistrictId === destStation.subdistrictId) {
            await db
                .update(transferRequests)
                .set({
                    status: "APPROVED",
                    workflowStatus: "approved",
                    districtApproval: "approved",
                    ruralAdminApproval: "not_required",
                    updatedAt: new Date(),
                })
                .where(eq(transferRequests.transferId, transferId));

            const destination = await db.query.subdistricts.findFirst({ where: eq(subdistricts.subdistrictId, destStation.subdistrictId) });
            if (destination) {
                await db
                    .update(personnel)
                    .set({
                        districtId: destination.districtId,
                        subdistrictId: destination.subdistrictId,
                        updatedAt: new Date(),
                    })
                    .where(eq(personnel.personnelId, transfer.personnelRef));
            }
        } else {
            await db
                .update(transferRequests)
                .set({
                    districtApproval: "approved",
                    workflowStatus: "pending_rural_admin",
                    updatedAt: new Date(),
                })
                .where(eq(transferRequests.transferId, transferId));
        }

        return { ok: true, status: 200 as const };
    }

    if (isSuperAdmin(user.role) && transfer.ruralAdminApproval === "pending") {
        const destStation = await db.query.policeStations.findFirst({ where: eq(policeStations.stationId, transfer.toStationId) });
        if (!destStation) {
            return { error: "Station not found", status: 400 as const };
        }
        const destination = await db.query.subdistricts.findFirst({ where: eq(subdistricts.subdistrictId, destStation.subdistrictId) });
        if (!destination) {
            return { error: "Destination not found", status: 400 as const };
        }

        await db
            .update(transferRequests)
            .set({
                status: "APPROVED",
                workflowStatus: "approved",
                ruralAdminApproval: "approved",
                updatedAt: new Date(),
            })
            .where(eq(transferRequests.transferId, transferId));

        await db
            .update(personnel)
            .set({
                districtId: destination.districtId,
                subdistrictId: destination.subdistrictId,
                updatedAt: new Date(),
            })
            .where(eq(personnel.personnelId, transfer.personnelRef));

        return { ok: true, status: 200 as const };
    }

    return { error: "Not authorized for this approval", status: 403 as const };
}

export async function denyTransferForUser(user: AppUser, transferId: number) {
    const transfer = await db.query.transferRequests.findFirst({
        where: eq(transferRequests.transferId, transferId),
    });

    if (!transfer) {
        return { error: "Transfer not found", status: 404 as const };
    }

    if (isDivisionHead(user.role)) {
        const sourceStation = await db.query.policeStations.findFirst({ where: eq(policeStations.stationId, transfer.fromStationId) });
        const destStation = await db.query.policeStations.findFirst({ where: eq(policeStations.stationId, transfer.toStationId) });
        if (!sourceStation || !destStation) {
            return { error: "Station not found", status: 400 as const };
        }

        const sourceSub = await db.query.subdistricts.findFirst({ where: eq(subdistricts.subdistrictId, sourceStation.subdistrictId) });
        const destSub = await db.query.subdistricts.findFirst({ where: eq(subdistricts.subdistrictId, destStation.subdistrictId) });

        if (!sourceSub || !destSub) {
            return { error: "Subdistrict not found", status: 400 as const };
        }

        if (Number(user.districtId) !== sourceSub.districtId && Number(user.districtId) !== destSub.districtId) {
            return { error: "Not authorized to deny transfers outside your district", status: 403 as const };
        }

        await db
            .update(transferRequests)
            .set({
                status: "REJECTED",
                workflowStatus: "denied",
                districtApproval: "denied",
                updatedAt: new Date(),
            })
            .where(eq(transferRequests.transferId, transferId));
        return { ok: true, status: 200 as const };
    }

    if (isSuperAdmin(user.role)) {
        await db
            .update(transferRequests)
            .set({
                status: "REJECTED",
                workflowStatus: "denied",
                ruralAdminApproval: "denied",
                updatedAt: new Date(),
            })
            .where(eq(transferRequests.transferId, transferId));
        return { ok: true, status: 200 as const };
    }

    return { error: "Not authorized for this denial", status: 403 as const };
}
