import type { Context } from "hono";
import { getDashboardMetaForUser, getMetaDistrictsForUser } from "../services/app-service";

export const districtsMetaController = async (c: Context) => {
    const authUser = (c as any).get("authUser");
    const districts = await getMetaDistrictsForUser(authUser);
    return c.json({ districts }, 200);
};

export const dashboardMetaController = async (c: Context) => {
    const authUser = (c as any).get("authUser");
    const dashboard = await getDashboardMetaForUser(authUser);
    return c.json(dashboard, 200);
};
