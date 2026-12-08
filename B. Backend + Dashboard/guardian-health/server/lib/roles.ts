/**
 * Canonical role definitions.
 *
 * DIVISION_HEAD was previously named DISTRICT_ADMIN; migration 0006 renames the
 * row in the `roles` table. TRAFFIC / LCB / SOG were added alongside it and are
 * scoped exactly like SUBDISTRICT_OFFICER (station level).
 */
export const APP_ROLES = [
    "RURALADMIN",
    "DIVISION_HEAD",
    "SUBDISTRICT_OFFICER",
    "TRAFFIC",
    "LCB",
    "SOG",
] as const;

export type AppRole = (typeof APP_ROLES)[number];

/** Roles whose authority is limited to a single police station. */
export const STATION_SCOPED_ROLES = [
    "SUBDISTRICT_OFFICER",
    "TRAFFIC",
    "LCB",
    "SOG",
] as const satisfies readonly AppRole[];

/**
 * Roles whose members are monitored officers: they show up in the officer
 * directory, live personnel feeds and health dashboards.
 */
export const FIELD_OFFICER_ROLES = STATION_SCOPED_ROLES;

export const isAppRole = (role: string): role is AppRole =>
    (APP_ROLES as readonly string[]).includes(role);

/** Rural admin — the single super admin account (badge RA-0001). */
export const isSuperAdmin = (role: string) => role === "RURALADMIN";

export const isDivisionHead = (role: string) => role === "DIVISION_HEAD";

/** True for SUBDISTRICT_OFFICER and the TRAFFIC / LCB / SOG roles that mirror it. */
export const isStationScoped = (role: string) =>
    (STATION_SCOPED_ROLES as readonly string[]).includes(role);

/** True when a user of this role appears in officer directories / live feeds. */
export const isFieldOfficerRole = (role: string) =>
    (FIELD_OFFICER_ROLES as readonly string[]).includes(role);

/** Which roles a user of `role` is allowed to create. */
export function creatableRoles(role: string): AppRole[] {
    if (isSuperAdmin(role)) return [...APP_ROLES];
    if (isDivisionHead(role)) return ["DIVISION_HEAD", ...STATION_SCOPED_ROLES];
    if (isStationScoped(role)) return [...STATION_SCOPED_ROLES];
    return [];
}

export const ROLE_LABELS: Record<AppRole, string> = {
    RURALADMIN: "Rural District Admin",
    DIVISION_HEAD: "Division Head",
    SUBDISTRICT_OFFICER: "Subdistrict Officer",
    TRAFFIC: "Traffic Officer",
    LCB: "LCB Officer",
    SOG: "SOG Officer",
};
