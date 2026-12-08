import { Hono } from "hono";
import { db } from "../lib/db";
import { devices, healthLogs, users } from "../lib/schema";
import { eq, and, gte, lt, asc, or, sql } from "drizzle-orm";
import { requireAuth } from "../middleware/auth";
import { isSuperAdmin, isDivisionHead } from "../lib/roles";

const statsRoutes = new Hono();

statsRoutes.use("*", requireAuth);

/** Wide enough for a full day at the current sampling rate. */
const MAX_ROWS = 5000;

type Reading = {
    timestamp: string;
    pulse: number | null;
    spo2: number | null;
    temperature: number | null;
    latitude: number | null;
    longitude: number | null;
    altitude: number | null;
};

type Row = Reading & {
    userId: number | null;
    deviceId: number | null;
    sessionId: string | null;
    userName: string | null;
    badgeId: string | null;
    karmyogiId: string | null;
    rank: string | null;
    deviceSerial: string | null;
    deviceName: string | null;
};

const parseDay = (dateStr: string | undefined) => {
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
    const start = new Date(`${dateStr}T00:00:00.000Z`);
    if (Number.isNaN(start.getTime())) return null;
    return { start, end: new Date(start.getTime() + 24 * 60 * 60 * 1000) };
};

const toReading = (row: Row): Reading => ({
    timestamp: new Date(row.timestamp).toISOString(),
    pulse: row.pulse,
    spo2: row.spo2,
    temperature: row.temperature,
    latitude: row.latitude,
    longitude: row.longitude,
    altitude: row.altitude,
});

type Segment<TMeta> = TMeta & {
    session_id: string | null;
    count: number;
    first_reading: string | null;
    last_reading: string | null;
    readings: Reading[];
};

/**
 * Split time-ordered readings whenever the segment key changes.
 *
 * A watch handed from one officer to another mid-day yields one segment per
 * wearer, and a second stint by the same officer under a new session_id yields
 * its own segment rather than being merged back into the first.
 */
function segmentBy<TMeta>(
    rows: Row[],
    keyOf: (row: Row) => string,
    metaOf: (row: Row) => TMeta,
): Segment<TMeta>[] {
    const segments: Segment<TMeta>[] = [];
    let currentKey: string | null = null;

    for (const row of rows) {
        const key = keyOf(row);
        if (key !== currentKey) {
            currentKey = key;
            segments.push({
                ...metaOf(row),
                session_id: row.sessionId,
                count: 0,
                first_reading: null,
                last_reading: null,
                readings: [],
            });
        }

        const segment = segments[segments.length - 1];
        const reading = toReading(row);
        segment.readings.push(reading);
        segment.count += 1;
        segment.first_reading = segment.first_reading ?? reading.timestamp;
        segment.last_reading = reading.timestamp;
    }

    return segments;
}

const selection = {
    timestamp: healthLogs.timestamp,
    pulse: healthLogs.pulse,
    spo2: healthLogs.spo2,
    temperature: healthLogs.temperature,
    latitude: healthLogs.latitude,
    longitude: healthLogs.longitude,
    altitude: healthLogs.altitude,
    userId: healthLogs.userId,
    deviceId: healthLogs.deviceId,
    sessionId: healthLogs.sessionId,
    userName: users.name,
    badgeId: users.badgeId,
    karmyogiId: users.karmyogiId,
    rank: users.rank,
    deviceSerial: devices.serialNo,
    deviceName: devices.name,
};

statsRoutes.get("/fleet", async (c) => {
    const authUser = (c as any).get("authUser");
    if (!isSuperAdmin(authUser.role) && !isDivisionHead(authUser.role)) {
        return c.json({ error: "Forbidden" }, 403);
    }

    const dateStr = c.req.query("date") || new Date().toISOString().slice(0, 10);
    const day = parseDay(dateStr);
    if (!day) {
        return c.json({ error: "date must be in YYYY-MM-DD format" }, 400);
    }

    const search = c.req.query("search")?.toLowerCase().trim() || "";

    const summaryQuery = sql`
        SELECT
            d.device_id,
            d.name AS device_name,
            d.serial_no AS mac_address,
            d.connection_status,
            d.battery AS current_battery,
            d.last_sync,
            u.user_id,
            u.name AS officer_name,
            u.badge_id,
            u.rank,
            COUNT(hl.log_id)::int AS total_packets,
            COUNT(DISTINCT hl.session_id)::int AS session_count,
            MIN(hl.timestamp) AS first_reading,
            MAX(hl.timestamp) AS last_reading,
            ROUND(AVG(hl.pulse)::numeric, 0)::int AS avg_pulse,
            ROUND(AVG(hl.spo2)::numeric, 0)::int AS avg_spo2,
            ROUND(AVG(hl.temperature)::numeric, 1)::float AS avg_temperature,
            ROUND(AVG(hl.bat_v)::numeric, 2)::float AS avg_battery_voltage
        FROM ${healthLogs} hl
        JOIN ${devices} d ON d.device_id = hl.device_id
        JOIN ${users} u ON u.user_id = hl.user_id
        WHERE hl.timestamp >= ${day.start} AND hl.timestamp < ${day.end}
        GROUP BY
            d.device_id, d.name, d.serial_no, d.connection_status, d.battery, d.last_sync,
            u.user_id, u.name, u.badge_id, u.rank
        ORDER BY total_packets DESC;
    `;

    const result = await db.execute(summaryQuery);
    const rows = (result.rows || result) as any[];

    const items = rows.map((r) => {
        const first = r.first_reading ? new Date(r.first_reading) : null;
        const last = r.last_reading ? new Date(r.last_reading) : null;
        const spanMs = (first && last) ? Math.max(0, last.getTime() - first.getTime()) : 0;
        const activeHours = parseFloat(((spanMs + 3000) / (1000 * 60 * 60)).toFixed(2));

        return {
            deviceId: r.device_id,
            deviceName: r.device_name || "Unknown",
            macAddress: r.mac_address,
            connectionStatus: r.connection_status,
            battery: r.current_battery,
            lastSync: r.last_sync ? new Date(r.last_sync).toISOString() : null,
            userId: r.user_id,
            officerName: r.officer_name || "Unknown",
            badgeId: r.badge_id || "N/A",
            rank: r.rank || "",
            totalPackets: Number(r.total_packets),
            sessionCount: Number(r.session_count),
            firstReading: first ? first.toISOString() : null,
            lastReading: last ? last.toISOString() : null,
            activeHours,
            avgPulse: r.avg_pulse,
            avgSpo2: r.avg_spo2,
            avgTemperature: r.avg_temperature,
            avgBatteryVoltage: r.avg_battery_voltage,
        };
    }).filter((item) => {
        if (!search) return true;
        return (
            item.deviceName.toLowerCase().includes(search) ||
            item.macAddress.toLowerCase().includes(search) ||
            item.officerName.toLowerCase().includes(search) ||
            item.badgeId.toLowerCase().includes(search)
        );
    });

    const uniqueDevices = new Set(items.map((i) => i.deviceId)).size;
    const uniqueOfficers = new Set(items.map((i) => i.userId)).size;
    const totalPackets = items.reduce((acc, i) => acc + i.totalPackets, 0);
    const totalFleetHours = parseFloat(items.reduce((acc, i) => acc + i.activeHours, 0).toFixed(1));
    const avgBattery = items.length > 0
        ? Math.round(items.reduce((acc, i) => acc + (i.battery || 0), 0) / items.length)
        : 0;

    return c.json({
        date: dateStr,
        kpi: {
            activeDevices: uniqueDevices,
            activeOfficers: uniqueOfficers,
            totalFleetHours,
            totalPackets,
            avgBattery,
        },
        records: items,
        count: items.length,
    });
});

statsRoutes.get("/export", async (c) => {
    const authUser = (c as any).get("authUser");
    if (!isSuperAdmin(authUser.role) && !isDivisionHead(authUser.role)) {
        return c.json({ error: "Forbidden" }, 403);
    }

    const dateStr = c.req.query("date") || new Date().toISOString().slice(0, 10);
    const day = parseDay(dateStr);
    if (!day) {
        return c.json({ error: "date must be in YYYY-MM-DD format" }, 400);
    }

    const summaryQuery = sql`
        SELECT
            d.device_id,
            d.name AS device_name,
            d.serial_no AS mac_address,
            d.connection_status,
            d.battery AS current_battery,
            u.user_id,
            u.name AS officer_name,
            u.badge_id,
            u.rank,
            COUNT(hl.log_id)::int AS total_packets,
            COUNT(DISTINCT hl.session_id)::int AS session_count,
            MIN(hl.timestamp) AS first_reading,
            MAX(hl.timestamp) AS last_reading,
            ROUND(AVG(hl.pulse)::numeric, 0)::int AS avg_pulse,
            ROUND(AVG(hl.spo2)::numeric, 0)::int AS avg_spo2,
            ROUND(AVG(hl.temperature)::numeric, 1)::float AS avg_temperature,
            ROUND(AVG(hl.bat_v)::numeric, 2)::float AS avg_battery_voltage
        FROM ${healthLogs} hl
        JOIN ${devices} d ON d.device_id = hl.device_id
        JOIN ${users} u ON u.user_id = hl.user_id
        WHERE hl.timestamp >= ${day.start} AND hl.timestamp < ${day.end}
        GROUP BY
            d.device_id, d.name, d.serial_no, d.connection_status, d.battery,
            u.user_id, u.name, u.badge_id, u.rank
        ORDER BY total_packets DESC;
    `;

    const result = await db.execute(summaryQuery);
    const rows = (result.rows || result) as any[];

    const headers = [
        "date",
        "device_id",
        "device_name",
        "mac_address",
        "connection_status",
        "battery_pct",
        "user_id",
        "officer_name",
        "badge_id",
        "rank",
        "total_packets",
        "sessions_count",
        "first_reading",
        "last_reading",
        "active_hours",
        "avg_pulse",
        "avg_spo2",
        "avg_temperature",
        "avg_bat_voltage",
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
    for (const r of rows) {
        const first = r.first_reading ? new Date(r.first_reading) : null;
        const last = r.last_reading ? new Date(r.last_reading) : null;
        const spanMs = (first && last) ? Math.max(0, last.getTime() - first.getTime()) : 0;
        const activeHours = parseFloat(((spanMs + 3000) / (1000 * 60 * 60)).toFixed(2));

        lines.push(
            [
                dateStr,
                r.device_id ?? "",
                r.device_name ?? "",
                r.mac_address ?? "",
                r.connection_status ?? "",
                r.current_battery ?? "",
                r.user_id ?? "",
                r.officer_name ?? "",
                r.badge_id ?? "",
                r.rank ?? "",
                r.total_packets ?? 0,
                r.session_count ?? 0,
                first ? first.toISOString() : "",
                last ? last.toISOString() : "",
                activeHours,
                r.avg_pulse ?? "",
                r.avg_spo2 ?? "",
                r.avg_temperature ?? "",
                r.avg_battery_voltage ?? "",
            ]
                .map(escapeCell)
                .join(","),
        );
    }

    c.header("Content-Type", "text/csv; charset=utf-8");
    c.header("Content-Disposition", `attachment; filename="fleet_analytics_${dateStr}.csv"`);
    return c.body(lines.join("\n"), 200);
});

statsRoutes.get("/", async (c) => {
    const authUser = (c as any).get("authUser");
    if (!isSuperAdmin(authUser.role) && !isDivisionHead(authUser.role)) {
        return c.json({ error: "Forbidden" }, 403);
    }

    const watchId = c.req.query("watchid")?.trim();
    const userIdParam = c.req.query("userid")?.trim() || c.req.query("user_id")?.trim();
    const dateStr = c.req.query("date");

    if (!watchId && !userIdParam) {
        return c.json({ error: "Provide either watchid or userid" }, 400);
    }

    const day = parseDay(dateStr);
    if (!day) {
        return c.json({ error: "date is required as YYYY-MM-DD" }, 400);
    }

    const withinDay = and(
        gte(healthLogs.timestamp, day.start),
        lt(healthLogs.timestamp, day.end),
    );

    // Watch view: every officer who wore this watch on the day.
    if (watchId) {
        // Accept the serial the device reports as mac_address, or its device_name.
        const [watch] = await db
            .select()
            .from(devices)
            .where(or(eq(devices.serialNo, watchId), eq(devices.name, watchId)))
            .limit(1);

        if (!watch) {
            return c.json({ error: `No watch found for "${watchId}"` }, 404);
        }

        // device_id is stamped on each reading at ingest, so no assignment-interval
        // arithmetic is needed and a reading can never be counted twice.
        const rows = (await db
            .select(selection)
            .from(healthLogs)
            .leftJoin(users, eq(users.userId, healthLogs.userId))
            .leftJoin(devices, eq(devices.deviceId, healthLogs.deviceId))
            .where(and(eq(healthLogs.deviceId, watch.deviceId), withinDay))
            .orderBy(asc(healthLogs.timestamp), asc(healthLogs.logId))
            .limit(MAX_ROWS)) as unknown as Row[];

        const segments = segmentBy(
            rows,
            (row) => `${row.userId}:${row.sessionId ?? ""}`,
            (row) => ({
                user: {
                    user_id: row.userId,
                    name: row.userName,
                    badge_id: row.badgeId,
                    karmyogi_id: row.karmyogiId,
                    rank: row.rank,
                },
            }),
        );

        return c.json({
            scope: "watch" as const,
            date: dateStr,
            watch: {
                device_id: watch.deviceId,
                serial_no: watch.serialNo,
                name: watch.name,
                device_type: watch.deviceType,
                connection_status: watch.connectionStatus,
                battery: watch.battery,
                firmware: watch.firmware,
                last_sync: watch.lastSync ? watch.lastSync.toISOString() : null,
            },
            count: rows.length,
            truncated: rows.length === MAX_ROWS,
            segments,
        });
    }

    // Officer view: every watch this officer wore on the day.
    const userId = Number(userIdParam);
    if (!Number.isInteger(userId) || userId <= 0) {
        return c.json({ error: "userid must be a positive integer" }, 400);
    }

    const [officer] = await db.select().from(users).where(eq(users.userId, userId)).limit(1);
    if (!officer) {
        return c.json({ error: `No officer found for user_id ${userId}` }, 404);
    }

    const rows = (await db
        .select(selection)
        .from(healthLogs)
        .leftJoin(users, eq(users.userId, healthLogs.userId))
        .leftJoin(devices, eq(devices.deviceId, healthLogs.deviceId))
        .where(and(eq(healthLogs.userId, userId), withinDay))
        .orderBy(asc(healthLogs.timestamp), asc(healthLogs.logId))
        .limit(MAX_ROWS)) as unknown as Row[];

    const segments = segmentBy(
        rows,
        (row) => `${row.deviceId ?? "none"}:${row.sessionId ?? ""}`,
        (row) => ({
            watch: {
                device_id: row.deviceId,
                serial_no: row.deviceSerial,
                name: row.deviceName,
            },
        }),
    );

    return c.json({
        scope: "user" as const,
        date: dateStr,
        user: {
            user_id: officer.userId,
            name: officer.name,
            badge_id: officer.badgeId,
            karmyogi_id: officer.karmyogiId,
            rank: officer.rank,
        },
        count: rows.length,
        truncated: rows.length === MAX_ROWS,
        segments,
    });
});

export default statsRoutes;
