export const APP_ROLES = [
  'RURALADMIN',
  'DIVISION_HEAD',
  'SUBDISTRICT_OFFICER',
  'TRAFFIC',
  'LCB',
  'SOG',
] as const;

export type UserRole = (typeof APP_ROLES)[number];

/** Roles whose authority is limited to a single police station. */
export const STATION_SCOPED_ROLES = [
  'SUBDISTRICT_OFFICER',
  'TRAFFIC',
  'LCB',
  'SOG',
] as const satisfies readonly UserRole[];

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  district?: string;
  districtId?: string;
  subdistrict?: string;
  subdistrictId?: string;
  station?: string;
  stationId?: string;
  isScopedView?: boolean;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  RURALADMIN: 'Rural District Admin',
  DIVISION_HEAD: 'Division Head',
  SUBDISTRICT_OFFICER: 'Subdistrict Officer',
  TRAFFIC: 'Traffic Officer',
  LCB: 'LCB Officer',
  SOG: 'SOG Officer',
};

/** Rural admin — the single super admin account (badge RA-0001). */
export const isSuperAdmin = (role?: string) => role === 'RURALADMIN';

export const isDivisionHead = (role?: string) => role === 'DIVISION_HEAD';

/** True for SUBDISTRICT_OFFICER and the TRAFFIC / LCB / SOG roles that mirror it. */
export const isStationScoped = (role?: string) =>
  !!role && (STATION_SCOPED_ROLES as readonly string[]).includes(role);

/** Which roles a user of `role` is allowed to create. */
export function creatableRoles(role?: string): UserRole[] {
  if (isSuperAdmin(role)) return [...APP_ROLES];
  if (isDivisionHead(role)) return ['DIVISION_HEAD', ...STATION_SCOPED_ROLES];
  if (isStationScoped(role)) return [...STATION_SCOPED_ROLES];
  return [];
}
