import type { Context } from "hono";
import {
    AlertActionError,
    acknowledgeAlert,
    listAlertsForUser,
    resolveAlert,
} from "../services/alerts-service";
import type { AppBindings } from "../types/app";

/** Best-effort client IP for the audit trail; proxies put it in the headers. */
const clientIp = (c: Context) =>
    c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ||
    c.req.header("x-real-ip") ||
    null;

const handleActionError = (c: Context, err: unknown) => {
    if (err instanceof AlertActionError) {
        return c.json({ error: err.message }, err.status);
    }
    console.error("[ALERTS] action failed", err);
    return c.json({ error: "Could not update alert" }, 500);
};

export const alertsController = async (c: Context<AppBindings>) => {
    const authUser = c.get("authUser");
    const { alerts, counts } = await listAlertsForUser(authUser);
    return c.json({ alerts, counts }, 200);
};

export const acknowledgeAlertController = async (c: Context<AppBindings>) => {
    const authUser = c.get("authUser");
    const id = c.req.param("id");
    try {
        const alert = await acknowledgeAlert(authUser, id, clientIp(c));
        return c.json({ alert }, 200);
    } catch (err) {
        return handleActionError(c, err);
    }
};

export const resolveAlertController = async (c: Context<AppBindings>) => {
    const authUser = c.get("authUser");
    const id = c.req.param("id");

    let note = "";
    try {
        const body = await c.req.json<{ note?: unknown }>();
        note = typeof body?.note === "string" ? body.note : "";
    } catch {
        return c.json({ error: "A JSON body with a resolution note is required" }, 400);
    }

    try {
        const alert = await resolveAlert(authUser, id, note, clientIp(c));
        return c.json({ alert }, 200);
    } catch (err) {
        return handleActionError(c, err);
    }
};
