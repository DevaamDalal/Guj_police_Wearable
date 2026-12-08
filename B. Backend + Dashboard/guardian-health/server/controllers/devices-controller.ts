import type { Context } from "hono";
import { getDevicesForUser } from "../services/app-service";

export const devicesController = async (c: Context) => {
    const authUser = (c as any).get("authUser");
    const devices = await getDevicesForUser(authUser);
    return c.json({ devices }, 200);
};
