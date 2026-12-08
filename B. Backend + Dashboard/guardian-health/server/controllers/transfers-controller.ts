import type { Context } from "hono";
import {
    approveTransferForUser,
    denyTransferForUser,
    getTransfersForUser,
    initiateTransferForUser,
    toCsv,
} from "../services/app-service";

export const transfersListController = async (c: Context) => {
    const authUser = (c as any).get("authUser");
    const transfers = await getTransfersForUser(authUser);
    return c.json({ transfers }, 200);
};

export const transfersExportController = async (c: Context) => {
    const authUser = (c as any).get("authUser");
    const transfers = await getTransfersForUser(authUser);
    const csv = toCsv(transfers as unknown as Record<string, unknown>[]);
    c.header("Content-Type", "text/csv");
    c.header("Content-Disposition", "attachment; filename=transfers.csv");
    return c.body(csv, 200);
};

export const transfersInitiateController = async (c: Context) => {
    const authUser = (c as any).get("authUser");
    const body = (await c.req.json()) as {
        personnelId?: string;
        toSubdistrictId?: string;
        reason?: string;
    };

    const result = await initiateTransferForUser(authUser, {
        personnelId: body.personnelId || "",
        toSubdistrictId: Number(body.toSubdistrictId || 0),
        reason: body.reason,
    });

    if ("error" in result) {
        const statusCode = typeof result.status === "number" ? result.status : 400;
        return c.json({ error: result.error }, statusCode);
    }

    return c.json({ id: result.id, status: result.status }, result.httpStatus);
};

export const transfersApproveController = async (c: Context) => {
    const authUser = (c as any).get("authUser");
    const transferId = Number(c.req.param("id"));
    if (!transferId) {
        return c.json({ error: "Invalid transfer request" }, 400);
    }

    const result = await approveTransferForUser(authUser, transferId);
    if ("error" in result) {
        return c.json({ error: result.error }, result.status);
    }

    return c.json({ ok: true }, result.status);
};

export const transfersDenyController = async (c: Context) => {
    const authUser = (c as any).get("authUser");
    const transferId = Number(c.req.param("id"));
    if (!transferId) {
        return c.json({ error: "Invalid transfer request" }, 400);
    }

    const result = await denyTransferForUser(authUser, transferId);
    if ("error" in result) {
        return c.json({ error: result.error }, result.status);
    }

    return c.json({ ok: true }, result.status);
};
