import type { AppRole } from "../lib/roles";

export type { AppRole };

export type ViewScope = {
    districtId?: string;
    subdistrictId?: string;
    stationId?: string;
};

export type AppUser = {
    id: string;
    name: string;
    email: string;
    role: AppRole;
    district?: string;
    districtId?: string;
    subdistrict?: string;
    subdistrictId?: string;
    station?: string;
    stationId?: string;
    isScopedView?: boolean;
};

export type AppBindings = {
    Variables: {
        sessionUser: AppUser;
        authUser: AppUser;
    };
};
