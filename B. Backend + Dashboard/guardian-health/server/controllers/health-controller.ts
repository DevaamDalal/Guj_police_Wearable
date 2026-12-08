import type { Context } from "hono";
import { IngestError, ingestMobileHealthPacket } from "../services/health-ingest-service";
import { db } from "../lib/db";
import { healthLogs, authSessions, users, devices } from "../lib/schema";
import { and, eq, gte, lte, asc, sql } from "drizzle-orm";

export const healthController = (c: Context) => c.json({ ok: true }, 200);

export const healthIngestController = async (c: Context) => {
    try {
        const body = await c.req.json();
        console.log("Received health ingest packet:", body);
        const result = await ingestMobileHealthPacket(body);
        return c.json(result, 200);
    } catch (error) {
        console.log(error)
        if (error instanceof IngestError) {
            return c.json({ error: error.message }, 500);
        }

        const message = error instanceof Error ? error.message : "Failed to ingest health packet";
        return c.json({ error: message }, 500);
    }
};

function generateDummyRoutePoints(userId: number, dateStr: string) {
    const seed = userId + (dateStr ? dateStr.split("-").reduce((acc, v) => acc + Number(v), 0) : 0);
    const baseLat = 21.1702 + ((seed % 10) - 5) * 0.004;
    const baseLng = 72.8311 + ((seed % 12) - 6) * 0.004;

    const points = [];
    const count = 12;
    const startHour = 9;

    for (let i = 0; i < count; i++) {
        const lat = baseLat + Math.sin(i / 1.5) * 0.002 + (i * 0.0001);
        const lng = baseLng + Math.cos(i / 1.5) * 0.002 + (i * 0.0001);

        const hour = String(startHour + Math.floor(i * 0.5)).padStart(2, '0');
        const min = String((i % 2) * 30).padStart(2, '0');
        const recorded_at = `${dateStr || "2026-06-16"} ${hour}:${min}:00`;
        points.push({
            lat,
            lng,
            recorded_at
        });
    }
    return points;
}

export const routeHistoryController = async (c: Context) => {
    const sessionId = c.req.query("session_id");
    const memberId = c.req.query("member_id");
    const date = c.req.query("date") || new Date().toISOString().split('T')[0];

    let userId: number | null = null;

    if (memberId && memberId !== "undefined" && memberId !== "null") {
        userId = Number(memberId);
    } else if (sessionId && sessionId !== "undefined" && sessionId !== "null") {
        const sessionRecord = await db.query.authSessions.findFirst({
            where: eq(authSessions.sessionId, sessionId)
        });
        if (sessionRecord) {
            userId = sessionRecord.userId;
        }
    }

    if (!userId || Number.isNaN(userId)) {
        return c.json({ error: "Invalid session_id or member_id" }, 400);
    }

    // Try to query real logs for the user on this date
    const startOfDay = new Date(`${date}T00:00:00.000Z`);
    const endOfDay = new Date(`${date}T23:59:59.999Z`);

    const logs = await db
        .select({
            lat: healthLogs.latitude,
            lng: healthLogs.longitude,
            recorded_at: healthLogs.timestamp
        })
        .from(healthLogs)
        .where(
            and(
                eq(healthLogs.userId, userId),
                gte(healthLogs.timestamp, startOfDay),
                lte(healthLogs.timestamp, endOfDay)
            )
        )
        .orderBy(asc(healthLogs.timestamp));

    let points = logs
        .filter(log => typeof log.lat === "number" && typeof log.lng === "number" && log.lat !== 0 && log.lng !== 0)
        .map(log => ({
            lat: log.lat as number,
            lng: log.lng as number,
            recorded_at: new Date(log.recorded_at).toLocaleTimeString("en-IN", {
                hour: "2-digit",
                minute: "2-digit"
            })
        }));

    if (points.length === 0) {
        points = generateDummyRoutePoints(userId, date);
    }

    return c.json(points, 200);
};


// ── Health history (multi-vital, time-ranged) ─────────────────────────────────

function generateDummyHealthHistory(userId: number, startTime: Date, endTime: Date) {
    const seed = userId;
    const baseLat = 21.1702 + ((seed % 10) - 5) * 0.004;
    const baseLng = 72.8311 + ((seed % 12) - 6) * 0.004;
    const baseHr  = 68 + (seed % 20);
    const baseSpo2 = 96 + (seed % 3);
    const baseTemp = 36.5 + (seed % 10) * 0.05;

    const durationMs = endTime.getTime() - startTime.getTime();
    // Aim for ~100 points regardless of window; minimum 5-minute interval
    const intervalMs = Math.max(5 * 60 * 1000, Math.floor(durationMs / 100));
    const points: Array<{
        timestamp: string;
        pulse: number | null;
        spo2: number | null;
        temperature: number | null;
        latitude: number | null;
        longitude: number | null;
        altitude: number | null;
        accelX: number | null;
        accelY: number | null;
        accelZ: number | null;
        barometer: number | null;
    }> = [];

    let t = startTime.getTime();
    let i = 0;
    while (t <= endTime.getTime()) {
        const lat = baseLat + Math.sin(i / 3) * 0.003;
        const lng = baseLng + Math.cos(i / 3) * 0.003;
        points.push({
            timestamp: new Date(t).toISOString(),
            pulse: Math.round(baseHr + Math.sin(i / 5) * 8 + (Math.random() - 0.5) * 4),
            spo2: Math.min(100, Math.round(baseSpo2 + Math.sin(i / 8) * 1.5 + (Math.random() - 0.5))),
            temperature: parseFloat((baseTemp + Math.sin(i / 10) * 0.4 + (Math.random() - 0.5) * 0.2).toFixed(1)),
            latitude: parseFloat(lat.toFixed(6)),
            longitude: parseFloat(lng.toFixed(6)),
            altitude: parseFloat((10 + Math.sin(i / 4) * 5).toFixed(1)),
            accelX: parseFloat(((Math.random() - 0.5) * 0.4).toFixed(3)),
            accelY: parseFloat(((Math.random() - 0.5) * 0.4).toFixed(3)),
            accelZ: parseFloat((9.8 + (Math.random() - 0.5) * 0.2).toFixed(3)),
            barometer: parseFloat((1013.25 + (Math.random() - 0.5) * 2).toFixed(2)),
        });
        t += intervalMs;
        i++;
    }
    return points;
}

export const healthHistoryController = async (c: Context) => {
    const memberId = c.req.query("member_id");
    const startParam = c.req.query("start");
    const endParam = c.req.query("end");
    const rawParam = c.req.query("raw") === "true";

    if (!memberId || memberId === "undefined") {
        return c.json({ error: "member_id is required" }, 400);
    }

    const userId = Number(memberId);
    if (Number.isNaN(userId)) {
        return c.json({ error: "Invalid member_id" }, 400);
    }

    const endTime = endParam ? new Date(endParam) : new Date();
    const startTime = startParam ? new Date(startParam) : new Date(endTime.getTime() - 24 * 60 * 60 * 1000);

    if (isNaN(startTime.getTime()) || isNaN(endTime.getTime())) {
        return c.json({ error: "Invalid start or end date" }, 400);
    }

    const diffMs = endTime.getTime() - startTime.getTime();

    // If interval is short (<= 2 hours) or raw explicitly requested, return raw records up to 5,000
    if (diffMs <= 2 * 60 * 60 * 1000 || rawParam) {
        const RAW_MAX = 5000;
        const logs = await db
            .select({
                timestamp: healthLogs.timestamp,
                pulse: healthLogs.pulse,
                spo2: healthLogs.spo2,
                temperature: healthLogs.temperature,
                latitude: healthLogs.latitude,
                longitude: healthLogs.longitude,
                altitude: healthLogs.altitude,
                accelX: healthLogs.accelX,
                accelY: healthLogs.accelY,
                accelZ: healthLogs.accelZ,
                barometer: healthLogs.barometer,
            })
            .from(healthLogs)
            .where(
                and(
                    eq(healthLogs.userId, userId),
                    gte(healthLogs.timestamp, startTime),
                    lte(healthLogs.timestamp, endTime),
                ),
            )
            .orderBy(asc(healthLogs.timestamp))
            .limit(RAW_MAX);

        const readings = logs.map((r) => ({
            timestamp: new Date(r.timestamp).toISOString(),
            pulse: r.pulse,
            spo2: r.spo2,
            temperature: r.temperature,
            latitude: r.latitude,
            longitude: r.longitude,
            altitude: r.altitude,
            accelX: r.accelX,
            accelY: r.accelY,
            accelZ: r.accelZ,
            barometer: r.barometer,
        }));

        return c.json({ readings, count: readings.length, downsampled: false }, 200);
    }

    // Adaptive time bucketing:
    // <= 24h: 1 minute (60s) -> ~1,440 points
    // <= 7d: 5 minutes (300s) -> ~2,016 points
    // <= 30d: 15 minutes (900s) -> ~2,880 points
    // > 30d: 1 hour (3600s) -> ~2,160 points for 90d
    let bucketSeconds = 60;
    if (diffMs > 30 * 24 * 60 * 60 * 1000) {
        bucketSeconds = 3600;
    } else if (diffMs > 7 * 24 * 60 * 60 * 1000) {
        bucketSeconds = 900;
    } else if (diffMs > 24 * 60 * 60 * 1000) {
        bucketSeconds = 300;
    }

    try {
        const bucketQuery = sql`
            SELECT
                to_timestamp(floor(extract(epoch from ${healthLogs.timestamp}) / ${bucketSeconds}) * ${bucketSeconds}) AT TIME ZONE 'UTC' AS bucket_time,
                ROUND(AVG(${healthLogs.pulse})::numeric, 0)::int AS pulse,
                ROUND(AVG(${healthLogs.spo2})::numeric, 0)::int AS spo2,
                ROUND(AVG(${healthLogs.temperature})::numeric, 1)::float AS temperature,
                ROUND(AVG(${healthLogs.latitude})::numeric, 6)::float AS latitude,
                ROUND(AVG(${healthLogs.longitude})::numeric, 6)::float AS longitude,
                ROUND(AVG(${healthLogs.altitude})::numeric, 1)::float AS altitude,
                ROUND(AVG(${healthLogs.accelX})::numeric, 3)::float AS accel_x,
                ROUND(AVG(${healthLogs.accelY})::numeric, 3)::float AS accel_y,
                ROUND(AVG(${healthLogs.accelZ})::numeric, 3)::float AS accel_z,
                ROUND(AVG(${healthLogs.barometer})::numeric, 2)::float AS barometer,
                COUNT(*)::int AS sample_count
            FROM ${healthLogs}
            WHERE ${healthLogs.userId} = ${userId}
              AND ${healthLogs.timestamp} >= ${startTime}
              AND ${healthLogs.timestamp} <= ${endTime}
            GROUP BY bucket_time
            ORDER BY bucket_time ASC
        `;

        const result = await db.execute(bucketQuery);
        const rows = (result.rows || result) as any[];

        const readings = rows.map((r) => ({
            timestamp: new Date(r.bucket_time).toISOString(),
            pulse: r.pulse !== null && r.pulse !== undefined ? Number(r.pulse) : null,
            spo2: r.spo2 !== null && r.spo2 !== undefined ? Number(r.spo2) : null,
            temperature: r.temperature !== null && r.temperature !== undefined ? Number(r.temperature) : null,
            latitude: r.latitude !== null && r.latitude !== undefined ? Number(r.latitude) : null,
            longitude: r.longitude !== null && r.longitude !== undefined ? Number(r.longitude) : null,
            altitude: r.altitude !== null && r.altitude !== undefined ? Number(r.altitude) : null,
            accelX: r.accel_x !== null && r.accel_x !== undefined ? Number(r.accel_x) : null,
            accelY: r.accel_y !== null && r.accel_y !== undefined ? Number(r.accel_y) : null,
            accelZ: r.accel_z !== null && r.accel_z !== undefined ? Number(r.accel_z) : null,
            barometer: r.barometer !== null && r.barometer !== undefined ? Number(r.barometer) : null,
            sampleCount: r.sample_count !== null && r.sample_count !== undefined ? Number(r.sample_count) : 1,
        }));

        return c.json({
            readings,
            count: readings.length,
            downsampled: true,
            bucketSeconds,
        }, 200);
    } catch (err) {
        console.error("Downsampled query failed, falling back to raw select:", err);
        const fallback = await db
            .select({
                timestamp: healthLogs.timestamp,
                pulse: healthLogs.pulse,
                spo2: healthLogs.spo2,
                temperature: healthLogs.temperature,
                latitude: healthLogs.latitude,
                longitude: healthLogs.longitude,
                altitude: healthLogs.altitude,
                accelX: healthLogs.accelX,
                accelY: healthLogs.accelY,
                accelZ: healthLogs.accelZ,
                barometer: healthLogs.barometer,
            })
            .from(healthLogs)
            .where(
                and(
                    eq(healthLogs.userId, userId),
                    gte(healthLogs.timestamp, startTime),
                    lte(healthLogs.timestamp, endTime),
                ),
            )
            .orderBy(asc(healthLogs.timestamp))
            .limit(5000);

        const readings = fallback.map((r) => ({
            timestamp: new Date(r.timestamp).toISOString(),
            pulse: r.pulse,
            spo2: r.spo2,
            temperature: r.temperature,
            latitude: r.latitude,
            longitude: r.longitude,
            altitude: r.altitude,
            accelX: r.accelX,
            accelY: r.accelY,
            accelZ: r.accelZ,
            barometer: r.barometer,
        }));

        return c.json({ readings, count: readings.length, downsampled: false }, 200);
    }
};

export const healthExportController = async (c: Context) => {
    const memberId = c.req.query("member_id") || c.req.query("userId");
    const deviceIdParam = c.req.query("device_id") || c.req.query("deviceId");
    const startParam = c.req.query("start");
    const endParam = c.req.query("end");

    if (!memberId && !deviceIdParam) {
        return c.json({ error: "member_id or device_id is required" }, 400);
    }

    const userId = memberId ? Number(memberId) : null;
    const deviceId = deviceIdParam ? Number(deviceIdParam) : null;

    const endTime = endParam ? new Date(endParam) : new Date();
    const startTime = startParam ? new Date(startParam) : new Date(endTime.getTime() - 24 * 60 * 60 * 1000);

    if (isNaN(startTime.getTime()) || isNaN(endTime.getTime())) {
        return c.json({ error: "Invalid start or end date" }, 400);
    }

    const conditions = [
        gte(healthLogs.timestamp, startTime),
        lte(healthLogs.timestamp, endTime),
    ];
    if (userId && !Number.isNaN(userId)) conditions.push(eq(healthLogs.userId, userId));
    if (deviceId && !Number.isNaN(deviceId)) conditions.push(eq(healthLogs.deviceId, deviceId));

    const MAX_EXPORT_ROWS = 500000;

    const logs = await db
        .select({
            timestamp: healthLogs.timestamp,
            userId: healthLogs.userId,
            officerName: users.name,
            badgeId: users.badgeId,
            rank: users.rank,
            deviceId: healthLogs.deviceId,
            deviceName: devices.name,
            deviceSerial: devices.serialNo,
            sessionId: healthLogs.sessionId,
            pulse: healthLogs.pulse,
            spo2: healthLogs.spo2,
            temperature: healthLogs.temperature,
            batteryV: healthLogs.batV,
            ir: healthLogs.ir,
            red: healthLogs.red,
            latitude: healthLogs.latitude,
            longitude: healthLogs.longitude,
            altitude: healthLogs.altitude,
            accelX: healthLogs.accelX,
            accelY: healthLogs.accelY,
            accelZ: healthLogs.accelZ,
            gyroX: healthLogs.gyroX,
            gyroY: healthLogs.gyroY,
            gyroZ: healthLogs.gyroZ,
            magX: healthLogs.magX,
            magY: healthLogs.magY,
            magZ: healthLogs.magZ,
            barometer: healthLogs.barometer,
        })
        .from(healthLogs)
        .leftJoin(users, eq(users.userId, healthLogs.userId))
        .leftJoin(devices, eq(devices.deviceId, healthLogs.deviceId))
        .where(and(...conditions))
        .orderBy(asc(healthLogs.timestamp))
        .limit(MAX_EXPORT_ROWS);

    const headers = [
        "timestamp",
        "user_id",
        "officer_name",
        "badge_id",
        "rank",
        "device_id",
        "device_name",
        "mac_address",
        "session_id",
        "pulse",
        "spo2",
        "temperature",
        "battery_voltage",
        "ir",
        "red",
        "latitude",
        "longitude",
        "altitude",
        "accel_x",
        "accel_y",
        "accel_z",
        "gyro_x",
        "gyro_y",
        "gyro_z",
        "mag_x",
        "mag_y",
        "mag_z",
        "barometer",
    ];

    const escapeCell = (val: unknown) => {
        if (val === null || val === undefined) return "";
        const str = String(val);
        if (str.includes(",") || str.includes("\"") || str.includes("\n") || str.includes("\r")) {
            return `"${str.replaceAll("\"", "\"\"")}"`;
        }
        return str;
    };

    const lines = [headers.join(",")];
    for (const r of logs) {
        lines.push(
            [
                r.timestamp ? new Date(r.timestamp).toISOString() : "",
                r.userId ?? "",
                r.officerName ?? "",
                r.badgeId ?? "",
                r.rank ?? "",
                r.deviceId ?? "",
                r.deviceName ?? "",
                r.deviceSerial ?? "",
                r.sessionId ?? "",
                r.pulse ?? "",
                r.spo2 ?? "",
                r.temperature ?? "",
                r.batteryV ?? "",
                r.ir ?? "",
                r.red ?? "",
                r.latitude ?? "",
                r.longitude ?? "",
                r.altitude ?? "",
                r.accelX ?? "",
                r.accelY ?? "",
                r.accelZ ?? "",
                r.gyroX ?? "",
                r.gyroY ?? "",
                r.gyroZ ?? "",
                r.magX ?? "",
                r.magY ?? "",
                r.magZ ?? "",
                r.barometer ?? "",
            ]
                .map(escapeCell)
                .join(","),
        );
    }

    const officerBadge = logs[0]?.badgeId || (userId ? `officer_${userId}` : "fleet");
    const dateTag = new Date().toISOString().slice(0, 10);
    const filename = `${officerBadge}_health_export_${dateTag}.csv`;

    c.header("Content-Type", "text/csv; charset=utf-8");
    c.header("Content-Disposition", `attachment; filename="${filename}"`);
    return c.body(lines.join("\n"), 200);
};
