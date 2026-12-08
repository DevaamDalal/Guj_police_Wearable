import type { Context } from "hono";
import type { AppRole } from "../types/app";
import { isAppRole } from "../lib/roles";
import {
    archiveOfficerForUser,
    createSampleOfficersForUser,
    createUserForUser,
    getOfficerDirectoryForUser,
} from "../services/app-service";

export const officersListController = async (c: Context) => {
    const authUser = (c as any).get("authUser");
    const stationIdsRaw = c.req.query("stationIds")?.trim();
    const stationIds = stationIdsRaw
        ? stationIdsRaw
            .split(",")
            .map((value) => Number(value.trim()))
            .filter((value) => Number.isFinite(value) && value > 0)
        : undefined;



    const officers = await getOfficerDirectoryForUser(authUser, stationIds);
    return c.json({ officers }, 200);
};

export const userCreateController = async (c: Context) => {
    const authUser = (c as any).get("authUser");
    const body = (await c.req.json()) as {
        name?: string;
        rank?: string;
        age?: number;
        gender?: "male" | "female" | "other";
        bloodGroup?: string;
        height?: number;
        weight?: number;
        email?: string;
        phone?: string;
        emergencyContact?: string;
        badgeId?: string;
        password?: string;
        role?: AppRole;
        stationId?: string;
    };

    const name = (body.name || "").trim();
    const rank = (body.rank || "").trim();
    const gender = body.gender;
    const bloodGroup = (body.bloodGroup || "").trim();
    const email = (body.email || "").trim();
    const phone = (body.phone || "").trim();
    const emergencyContact = (body.emergencyContact || "").trim();
    const badgeId = (body.badgeId || "").trim();
    const password = body.password || "";
    const role = body.role;
    const stationId = Number(body.stationId || 0);

    // An admin only has to assign a role, a station and an email address. Everything
    // else is supplied by the officer when they follow their invite link.
    if (!role || !stationId) {
        return c.json({ error: "role and stationId are required" }, 400);
    }
    if (!isAppRole(role)) {
        return c.json({ error: "Unknown role" }, 400);
    }
    if (!email) {
        return c.json({ error: "An email address is required to invite the user" }, 400);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return c.json({ error: "Invalid email address" }, 400);
    }

    const optionalNumber = (value: unknown, label: string, min: number, max: number) => {
        if (value === undefined || value === null || value === "") return undefined;
        const parsed = Number(value);
        if (!Number.isFinite(parsed)) return { error: `${label} must be a number` };
        if (parsed < min || parsed > max) {
            return { error: `${label} must be between ${min} and ${max}` };
        }
        return parsed;
    };

    const age = optionalNumber(body.age, "Age", 18, 100);
    const height = optionalNumber(body.height, "Height", 100, 250);
    const weight = optionalNumber(body.weight, "Weight", 30, 250);

    for (const parsed of [age, height, weight]) {
        if (parsed && typeof parsed === "object" && "error" in parsed) {
            return c.json({ error: parsed.error }, 400);
        }
    }

    const result = await createUserForUser(authUser, {
        name: name || undefined,
        rank: rank || undefined,
        age: typeof age === "number" ? age : undefined,
        gender,
        bloodGroup: bloodGroup || undefined,
        height: typeof height === "number" ? height : undefined,
        weight: typeof weight === "number" ? weight : undefined,
        email,
        phone: phone || undefined,
        emergencyContact: emergencyContact || undefined,
        badgeId: badgeId || undefined,
        password: password || undefined,
        role,
        stationId,
    });

    if ("error" in result) {
        return c.json({ error: result.error }, result.status);
    }

    return c.json(
        {
            id: result.id,
            invited: result.invited,
            inviteEmailSent: result.inviteEmailSent,
            inviteEmailError: result.inviteEmailError,
        },
        result.status,
    );
};

export const sampleOfficersCreateController = async (c: Context) => {
    const authUser = (c as any).get("authUser");
    const result = await createSampleOfficersForUser(authUser);
    if ("error" in result) {
        return c.json({ error: result.error }, result.status);
    }
    return c.json(result, 201);
};

export const userArchiveController = async (c: Context) => {
    const sessionUser = (c as any).get("sessionUser");
    const authUser = (c as any).get("authUser");
    const actingUser = sessionUser || authUser;

    const userIdRaw = c.req.param("id") || "";
    const userId = Number(userIdRaw);

    if (!Number.isInteger(userId) || userId <= 0) {
        return c.json({ error: "Invalid user id" }, 400);
    }

    const result = await archiveOfficerForUser(actingUser, userId);
    if ("error" in result) {
        return c.json({ error: result.error }, result.status);
    }

    return c.json({ ok: true }, 200);
};
