import type { Context } from "hono";
import {
    addPersonnelForUser,
    deletePersonnelForUser,
    getPersonnelOfficersForUser,
    getPersonnelRowsForUser,
    toCsv,
} from "../services/app-service";
import { db } from "../lib/db";
import { users } from "../lib/schema";
import { ne } from "drizzle-orm";

export const personnelListController = async (c: Context) => {
    const authUser = (c as any).get("authUser");
    const search = c.req.query("search")?.trim() || "";

    const personnel = await getPersonnelRowsForUser(authUser, search);

    return c.json({ personnel }, 200);
};

export const personnelOfficersController = async (c: Context) => {
    const authUser = (c as any).get("authUser");
    // TODO(ws-live-health): This endpoint currently returns dummy vitals; switch to WebSocket/live ingestion values when implemented.
    const officers = await getPersonnelOfficersForUser(authUser);
    return c.json({ officers }, 200);
};

export const personnelExportController = async (c: Context) => {
    const authUser = (c as any).get("authUser");
    const rows = await getPersonnelRowsForUser(authUser, "");
    const csv = toCsv(rows as unknown as Record<string, unknown>[]);
    c.header("Content-Type", "text/csv");
    c.header("Content-Disposition", "attachment; filename=personnel.csv");
    return c.body(csv, 200);
};

export const personnelCreateController = async (c: Context) => {
    const authUser = (c as any).get("authUser");
    const body = (await c.req.json()) as {
        name?: string;
        badge?: string;
        subdistrictId?: string;
        deviceId?: string;
    };

    const name = (body.name || "").trim();
    const badge = (body.badge || "").trim();
    const subdistrictId = Number(body.subdistrictId || 0);

    if (!name || !badge || !subdistrictId) {
        return c.json({ error: "name, badge, subdistrictId are required" }, 400);
    }

    const result = await addPersonnelForUser(authUser, {
        name,
        badge,
        subdistrictId,
        deviceId: body.deviceId,
    });

    if ("error" in result) {
        return c.json({ error: result.error }, result.status);
    }

    return c.json({ id: result.id }, result.status);
};

export const personnelDeleteController = async (c: Context) => {
    const authUser = (c as any).get("authUser");
    const personnelId = c.req.param("id");
    if (!personnelId) {
        return c.json({ error: "Invalid personnel id" }, 400);
    }

    const result = await deletePersonnelForUser(authUser, personnelId);
    if ("error" in result) {
        return c.json({ error: result.error }, result.status);
    }

    return c.json({ ok: true }, result.status);
};
