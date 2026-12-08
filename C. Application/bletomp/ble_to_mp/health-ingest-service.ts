import { and, desc, eq, isNull } from "drizzle-orm";
import { timingSafeEqual } from "node:crypto";
import { db } from "../lib/db";
import { devices, healthAlerts, healthLatest, healthLogs, users, incidentAlerts, userPostings, policeStations, subdistricts, districts, userDevices } from "../lib/schema";

type JsonObject = Record<string, unknown>;

type JwtPayload = {
    user_id?: number | string;
    sub?: string;
    exp?: number;
    [key: string]: unknown;
};

export type MobileIngestPacket = {
    user_id: number;
    auth_token: string;
    timestamp?: string;
    location?: {
        lat?: number;
        lng?: number;
        alt?: number;
    };
    pulse?: number;
    heart_rate?: number;
    hr?: number;
    spo2?: number;
    spO2?: number;
    temperature?: number;
    temp?: number;
    battery?: number;
    ir?: number;
    red?: number;
    mac_address?: string;
    ai_state?: string;
    app_message?: string;
    ble_samples?: unknown;
    [key: string]: unknown;
};

export type IngestResult = {
    ok: true;
    user_id: number;
    timestamp: string;
    vitals: {
        pulse: number | null;
        spo2: number | null;
        temperature: number | null;
        battery: number | null;
    };
    location: {
        lat: number | null;
        lng: number | null;
        alt: number | null;
    };
    app_message: string;
    ai_state: string;
};

export class IngestError extends Error {
    status: number;

    constructor(status: number, message: string) {
        super(message);
        this.status = status;
    }
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();
const VITAL_STALE_MS = Number(process.env.PERSONNEL_LIVE_STALE_MS || 30_000);

const toBase64 = (input: string) => Buffer.from(input, "binary").toString("base64");

const normalizeBase64Url = (raw: string) => {
    const padded = raw.replace(/-/g, "+").replace(/_/g, "/");
    const padLength = padded.length % 4;
    if (padLength === 0) return padded;
    return padded + "=".repeat(4 - padLength);
};

const decodeBase64Url = (raw: string) => textDecoder.decode(Buffer.from(normalizeBase64Url(raw), "base64"));

const parseJson = <T>(value: string) => {
    try {
        return JSON.parse(value) as T;
    } catch {
        return null;
    }
};

const toFiniteNumber = (value: unknown): number | null => {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string") {
        const numeric = Number(value.trim());
        if (Number.isFinite(numeric)) return numeric;
    }
    return null;
};

const clamp = (value: number | null, min: number, max: number): number | null => {
    if (value === null) return null;
    if (value < min || value > max) return null;
    return value;
};

const maskSecret = (value: string) => {
    if (!value) return "";
    if (value.length <= 10) return "***";
    return `${value.slice(0, 6)}...${value.slice(-4)}`;
};

const sanitizePacketForLog = (rawBody: unknown) => {
    if (!rawBody || typeof rawBody !== "object") {
        return rawBody;
    }

    const packet = { ...(rawBody as JsonObject) };

    if (typeof packet.auth_token === "string") {
        packet.auth_token = maskSecret(packet.auth_token);
    }

    if (Array.isArray(packet.ble_samples) && packet.ble_samples.length > 5) {
        packet.ble_samples = [
            ...packet.ble_samples.slice(0, 5),
            `...(${packet.ble_samples.length - 5} more samples)`,
        ];
    }

    return packet;
};

const ingestJwtSecret = () => {
    const secret =
        process.env.INGEST_JWT_SECRET ||
        process.env.MOBILE_INGEST_JWT_SECRET ||
        process.env.JWT_SECRET ||
        "";
    return secret.trim();
};

const hmacSha256 = async (data: string, secret: string) => {
    const key = await crypto.subtle.importKey(
        "raw",
        textEncoder.encode(secret),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign"],
    );

    const signature = await crypto.subtle.sign("HMAC", key, textEncoder.encode(data));
    return Buffer.from(signature).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
};

const parseJwtPayload = (token: string): JwtPayload => {
    const parts = token.split(".");
    if (parts.length !== 3) {
        throw new IngestError(401, "Invalid auth_token format");
    }

    const [headerB64, payloadB64, signatureB64] = parts;
    const header = parseJson<{ alg?: string; typ?: string }>(decodeBase64Url(headerB64));
    const payload = parseJson<JwtPayload>(decodeBase64Url(payloadB64));

    if (!header || !payload || !signatureB64) {
        throw new IngestError(401, "Invalid auth_token payload");
    }

    if (header.alg !== "HS256") {
        throw new IngestError(401, "Unsupported JWT algorithm");
    }

    return payload;
};

const verifyJwt = async (token: string) => {
    const parts = token.split(".");
    if (parts.length !== 3) {
        throw new IngestError(401, "Invalid auth_token format");
    }

    const [headerB64, payloadB64, signatureB64] = parts;
    const signingInput = `${headerB64}.${payloadB64}`;
    const secret = ingestJwtSecret();
    if (!secret) {
        throw new IngestError(500, "INGEST_JWT_SECRET is not configured");
    }

    const expectedSignature = await hmacSha256(signingInput, secret);
    const expectedBuffer = Buffer.from(expectedSignature);
    const signatureBuffer = Buffer.from(signatureB64);
    if (expectedBuffer.length !== signatureBuffer.length || !timingSafeEqual(expectedBuffer, signatureBuffer)) {
        throw new IngestError(401, "Invalid auth_token signature");
    }

    const payload = parseJwtPayload(token);

    if (typeof payload.exp === "number" && Number.isFinite(payload.exp)) {
        const expiresAtMs = payload.exp * 1000;
        if (Date.now() >= expiresAtMs) {
            throw new IngestError(401, "auth_token expired");
        }
    }

    return payload;
};

const extractVitalsFromSampleText = (sampleText: string) => {
    const hr = sampleText.match(/(?:hr|pulse|heart[_\s-]?rate)\s*[:=]\s*(\d{2,3}(?:\.\d+)?)/i)?.[1];
    const spo2 = sampleText.match(/(?:spo2|spo₂|oxygen)\s*[:=]\s*(\d{2,3}(?:\.\d+)?)/i)?.[1];
    const temp = sampleText.match(/(?:temp|temperature|objt)\s*[:=]\s*(-?\d{2}(?:\.\d+)?)/i)?.[1];
    const battery = sampleText.match(/(?:battery|bat|batpct)\s*[:=]\s*(\d{1,3}(?:\.\d+)?)/i)?.[1];
    const stress = sampleText.match(/(?:stress|stress[_\s-]?index|stress[_\s-]?level)\s*[:=]\s*(\d{1,2})/i)?.[1];
    const batV = sampleText.match(/(?:batv|volt|battery_volt)\s*[:=]\s*(-?\d+(?:\.\d+)?)/i)?.[1];
    const accelX = sampleText.match(/(?:accx)\s*[:=]\s*(-?\d+(?:\.\d+)?)/i)?.[1];
    const accelY = sampleText.match(/(?:accy)\s*[:=]\s*(-?\d+(?:\.\d+)?)/i)?.[1];
    const accelZ = sampleText.match(/(?:accz)\s*[:=]\s*(-?\d+(?:\.\d+)?)/i)?.[1];
    const gyroX = sampleText.match(/(?:gyrox)\s*[:=]\s*(-?\d+(?:\.\d+)?)/i)?.[1];
    const gyroY = sampleText.match(/(?:gyroy)\s*[:=]\s*(-?\d+(?:\.\d+)?)/i)?.[1];
    const gyroZ = sampleText.match(/(?:gyroz)\s*[:=]\s*(-?\d+(?:\.\d+)?)/i)?.[1];
    const magX = sampleText.match(/(?:magx)\s*[:=]\s*(-?\d+(?:\.\d+)?)/i)?.[1];
    const magY = sampleText.match(/(?:magy)\s*[:=]\s*(-?\d+(?:\.\d+)?)/i)?.[1];
    const magZ = sampleText.match(/(?:magz)\s*[:=]\s*(-?\d+(?:\.\d+)?)/i)?.[1];
    const ir = sampleText.match(/(?:ir)\s*[:=]\s*(-?\d+(?:\.\d+)?)/i)?.[1];
    const red = sampleText.match(/(?:red)\s*[:=]\s*(-?\d+(?:\.\d+)?)/i)?.[1];

    return {
        pulse: toFiniteNumber(hr),
        spo2: toFiniteNumber(spo2),
        temperature: toFiniteNumber(temp),
        battery: toFiniteNumber(battery),
        stress: toFiniteNumber(stress),
        batV: toFiniteNumber(batV),
        accelX: toFiniteNumber(accelX),
        accelY: toFiniteNumber(accelY),
        accelZ: toFiniteNumber(accelZ),
        gyroX: toFiniteNumber(gyroX),
        gyroY: toFiniteNumber(gyroY),
        gyroZ: toFiniteNumber(gyroZ),
        magX: toFiniteNumber(magX),
        magY: toFiniteNumber(magY),
        magZ: toFiniteNumber(magZ),
        ir: toFiniteNumber(ir),
        red: toFiniteNumber(red),
    };
};

const extractVitalsFromBleSamples = (bleSamples: unknown) => {
    const result: { pulse?: number | null; spo2?: number | null; temperature?: number | null; battery?: number | null; stress?: number | null; batV?: number | null; accelX?: number | null; accelY?: number | null; accelZ?: number | null; gyroX?: number | null; gyroY?: number | null; gyroZ?: number | null; magX?: number | null; magY?: number | null; magZ?: number | null; ir?: number | null; red?: number | null } = {};

    if (!Array.isArray(bleSamples)) return result;

    for (const item of bleSamples) {
        if (typeof item === "string") {
            const parsedAsJson = parseJson<JsonObject>(item);
            if (parsedAsJson) {
                result.pulse = toFiniteNumber(parsedAsJson.pulse ?? parsedAsJson.hr ?? parsedAsJson.heart_rate) ?? result.pulse;
                result.spo2 = toFiniteNumber(parsedAsJson.spo2 ?? parsedAsJson.spO2) ?? result.spo2;
                result.temperature = toFiniteNumber(parsedAsJson.temperature ?? parsedAsJson.temp) ?? result.temperature;
                result.battery = toFiniteNumber(parsedAsJson.battery) ?? result.battery;
                result.stress = toFiniteNumber(parsedAsJson.stress ?? parsedAsJson.stress_level ?? parsedAsJson.stress_index) ?? result.stress;
                result.batV = toFiniteNumber(parsedAsJson.batV ?? parsedAsJson.batv) ?? result.batV;
                result.accelX = toFiniteNumber(parsedAsJson.accelX ?? parsedAsJson.accX) ?? result.accelX;
                result.accelY = toFiniteNumber(parsedAsJson.accelY ?? parsedAsJson.accY) ?? result.accelY;
                result.accelZ = toFiniteNumber(parsedAsJson.accelZ ?? parsedAsJson.accZ) ?? result.accelZ;
                result.gyroX = toFiniteNumber(parsedAsJson.gyroX) ?? result.gyroX;
                result.gyroY = toFiniteNumber(parsedAsJson.gyroY) ?? result.gyroY;
                result.gyroZ = toFiniteNumber(parsedAsJson.gyroZ) ?? result.gyroZ;
                result.magX = toFiniteNumber(parsedAsJson.magX) ?? result.magX;
                result.magY = toFiniteNumber(parsedAsJson.magY) ?? result.magY;
                result.magZ = toFiniteNumber(parsedAsJson.magZ) ?? result.magZ;
                result.ir = toFiniteNumber(parsedAsJson.ir) ?? result.ir;
                result.red = toFiniteNumber(parsedAsJson.red) ?? result.red;
                continue;
            }

            const parsedText = extractVitalsFromSampleText(item);
            result.pulse = parsedText.pulse ?? result.pulse;
            result.spo2 = parsedText.spo2 ?? result.spo2;
            result.temperature = parsedText.temperature ?? result.temperature;
            result.battery = parsedText.battery ?? result.battery;
            result.stress = parsedText.stress ?? result.stress;
            result.batV = parsedText.batV ?? result.batV;
            result.accelX = parsedText.accelX ?? result.accelX;
            result.accelY = parsedText.accelY ?? result.accelY;
            result.accelZ = parsedText.accelZ ?? result.accelZ;
            result.gyroX = parsedText.gyroX ?? result.gyroX;
            result.gyroY = parsedText.gyroY ?? result.gyroY;
            result.gyroZ = parsedText.gyroZ ?? result.gyroZ;
            result.magX = parsedText.magX ?? result.magX;
            result.magY = parsedText.magY ?? result.magY;
            result.magZ = parsedText.magZ ?? result.magZ;
            result.ir = parsedText.ir ?? result.ir;
            result.red = parsedText.red ?? result.red;
            continue;
        }

        if (item && typeof item === "object") {
            const typedItem = item as JsonObject;
            result.pulse = toFiniteNumber(typedItem.pulse ?? typedItem.hr ?? typedItem.heart_rate) ?? result.pulse;
            result.spo2 = toFiniteNumber(typedItem.spo2 ?? typedItem.spO2) ?? result.spo2;
            result.temperature = toFiniteNumber(typedItem.temperature ?? typedItem.temp) ?? result.temperature;
            result.battery = toFiniteNumber(typedItem.battery) ?? result.battery;
            result.stress = toFiniteNumber(typedItem.stress ?? typedItem.stress_level ?? typedItem.stress_index) ?? result.stress;
            result.batV = toFiniteNumber(typedItem.batV ?? typedItem.batv) ?? result.batV;
            result.accelX = toFiniteNumber(typedItem.accelX ?? typedItem.accX) ?? result.accelX;
            result.accelY = toFiniteNumber(typedItem.accelY ?? typedItem.accY) ?? result.accelY;
            result.accelZ = toFiniteNumber(typedItem.accelZ ?? typedItem.accZ) ?? result.accelZ;
            result.gyroX = toFiniteNumber(typedItem.gyroX) ?? result.gyroX;
            result.gyroY = toFiniteNumber(typedItem.gyroY) ?? result.gyroY;
            result.gyroZ = toFiniteNumber(typedItem.gyroZ) ?? result.gyroZ;
            result.magX = toFiniteNumber(typedItem.magX) ?? result.magX;
            result.magY = toFiniteNumber(typedItem.magY) ?? result.magY;
            result.magZ = toFiniteNumber(typedItem.magZ) ?? result.magZ;
            result.ir = toFiniteNumber(typedItem.ir) ?? result.ir;
            result.red = toFiniteNumber(typedItem.red) ?? result.red;
        }
    }

    return result;
};

const parsePacket = (rawBody: unknown): MobileIngestPacket => {
    if (!rawBody || typeof rawBody !== "object") {
        throw new IngestError(400, "Request body must be a JSON object");
    }

    const body = rawBody as MobileIngestPacket;
    const userId = Number(body.user_id);
    if (!Number.isInteger(userId) || userId <= 0) {
        throw new IngestError(400, "user_id is required and must be a positive integer");
    }

    const authToken = String(body.auth_token || "").trim();

    return {
        ...body,
        user_id: userId,
        auth_token: authToken,
    };
};

const resolveVitals = (packet: MobileIngestPacket) => {
    const ble = extractVitalsFromBleSamples(packet.ble_samples);

    const pulse =
        toFiniteNumber(packet.pulse ?? packet.heart_rate ?? packet.hr) ??
        (ble.pulse ?? null);
    const spo2 = toFiniteNumber(packet.spo2 ?? packet.spO2) ?? (ble.spo2 ?? null);
    const temperature = toFiniteNumber(packet.temperature ?? packet.temp) ?? (ble.temperature ?? null);
    const battery = toFiniteNumber(packet.battery) ?? (ble.battery ?? null);
    const stress = toFiniteNumber(packet.stress ?? packet.stress_level ?? packet.stress_index) ?? (ble.stress ?? null);

    return {
        pulse: clamp(pulse, 0, 240),
        spo2: clamp(spo2, 0, 100),
        temperature: clamp(temperature, 25, 45),
        battery: clamp(battery, 0, 100),
        stress: clamp(stress, 0, 10),
        batV: toFiniteNumber(packet.batV) ?? ble.batV ?? null,
        accelX: toFiniteNumber(packet.accelX) ?? ble.accelX ?? null,
        accelY: toFiniteNumber(packet.accelY) ?? ble.accelY ?? null,
        accelZ: toFiniteNumber(packet.accelZ) ?? ble.accelZ ?? null,
        gyroX: toFiniteNumber(packet.gyroX) ?? ble.gyroX ?? null,
        gyroY: toFiniteNumber(packet.gyroY) ?? ble.gyroY ?? null,
        gyroZ: toFiniteNumber(packet.gyroZ) ?? ble.gyroZ ?? null,
        magX: toFiniteNumber(packet.magX) ?? ble.magX ?? null,
        magY: toFiniteNumber(packet.magY) ?? ble.magY ?? null,
        magZ: toFiniteNumber(packet.magZ) ?? ble.magZ ?? null,
        ir: toFiniteNumber(packet.ir) ?? ble.ir ?? null,
        red: toFiniteNumber(packet.red) ?? ble.red ?? null,
    };
};

const resolveLocation = (packet: MobileIngestPacket) => {
    const location = packet.location || {};
    const lat = clamp(toFiniteNumber(location.lat), -90, 90);
    const lng = clamp(toFiniteNumber(location.lng), -180, 180);
    const alt = toFiniteNumber(location.alt);

    return { lat, lng, alt };
};

const resolveTimestamp = (timestampRaw?: string) => {
    if (!timestampRaw) return new Date();
    const parsed = new Date(timestampRaw);
    if (Number.isNaN(parsed.getTime())) {
        return new Date();
    }
    return parsed;
};

const createAlertForCriticalVitals = async (input: {
    userId: number;
    pulse: number | null;
    spo2: number | null;
    temperature: number | null;
    battery: number | null;
    stress: number | null;
    deviceSerial?: string | null;
}) => {
    const [userDetail] = await db
        .select({
            name: users.name,
            badge: users.badgeId,
            districtId: districts.districtId,
            subdistrictId: subdistricts.subdistrictId,
            deviceSerial: devices.serialNo,
        })
        .from(users)
        .leftJoin(userPostings, and(eq(userPostings.userId, users.userId), eq(userPostings.isCurrent, true)))
        .leftJoin(policeStations, eq(policeStations.stationId, userPostings.stationId))
        .leftJoin(subdistricts, eq(subdistricts.subdistrictId, policeStations.subdistrictId))
        .leftJoin(districts, eq(districts.districtId, subdistricts.districtId))
        .leftJoin(userDevices, and(eq(userDevices.userId, users.userId), isNull(userDevices.removedAt)))
        .leftJoin(devices, eq(devices.deviceId, userDevices.deviceId))
        .where(eq(users.userId, input.userId))
        .limit(1);

    const userName = userDetail?.name ?? "Unknown Officer";
    const userBadge = userDetail?.badge ?? "Unknown Badge";
    const districtId = userDetail?.districtId ?? null;
    const subdistrictId = userDetail?.subdistrictId ?? null;
    const deviceSerial = userDetail?.deviceSerial ?? input.deviceSerial ?? "Unknown Device";

    const triggered: {
        alertType: string;
        severity: "LOW" | "MEDIUM" | "HIGH";
        incidentType: "critical" | "warning" | "info";
        incidentMessage: string;
    }[] = [];

    if (typeof input.pulse === "number" && input.pulse >= 120) {
        triggered.push({
            alertType: "HIGH_HEART_RATE",
            severity: "HIGH",
            incidentType: "critical",
            incidentMessage: `Abnormal heart rate detected — PC ${userBadge} ${userName}`,
        });
    }

    if (typeof input.spo2 === "number" && input.spo2 > 0 && input.spo2 < 90) {
        triggered.push({
            alertType: "LOW_SPO2",
            severity: "HIGH",
            incidentType: "warning",
            incidentMessage: `SpO2 below threshold — PC ${userBadge} ${userName}`,
        });
    }

    if (typeof input.temperature === "number" && (input.temperature >= 39 || input.temperature < 35)) {
        triggered.push({
            alertType: "TEMP_CRITICAL",
            severity: "HIGH",
            incidentType: "critical",
            incidentMessage: `Temperature critical — PC ${userBadge} ${userName}`,
        });
    }

    if (typeof input.battery === "number" && input.battery > 0 && input.battery < 20) {
        triggered.push({
            alertType: "LOW_BATTERY",
            severity: "MEDIUM",
            incidentType: "warning",
            incidentMessage: `Device battery critical — Device ${deviceSerial}`,
        });
    }

    if (typeof input.stress === "number" && input.stress >= 7) {
        triggered.push({
            alertType: "HIGH_STRESS",
            severity: "HIGH",
            incidentType: "critical",
            incidentMessage: `High stress index — PC ${userBadge} ${userName}`,
        });
    }

    for (const alert of triggered) {
        const latestHealthAlert = await db
            .select({ createdAt: healthAlerts.createdAt })
            .from(healthAlerts)
            .where(
                and(
                    eq(healthAlerts.userId, input.userId),
                    eq(healthAlerts.alertType, alert.alertType)
                )
            )
            .orderBy(desc(healthAlerts.createdAt))
            .limit(1);

        const shouldSkipHealth =
            latestHealthAlert[0] &&
            Date.now() - latestHealthAlert[0].createdAt.getTime() < VITAL_STALE_MS;

        if (!shouldSkipHealth) {
            await db.insert(healthAlerts).values({
                userId: input.userId,
                alertType: alert.alertType,
                severity: alert.severity,
            });
        }

        const latestIncidentAlert = await db
            .select({ createdAt: incidentAlerts.createdAt })
            .from(incidentAlerts)
            .where(
                and(
                    eq(incidentAlerts.alertType, alert.incidentType),
                    eq(incidentAlerts.message, alert.incidentMessage)
                )
            )
            .orderBy(desc(incidentAlerts.createdAt))
            .limit(1);

        const shouldSkipIncident =
            latestIncidentAlert[0] &&
            Date.now() - latestIncidentAlert[0].createdAt.getTime() < VITAL_STALE_MS;

        if (!shouldSkipIncident) {
            await db.insert(incidentAlerts).values({
                alertType: alert.incidentType,
                message: alert.incidentMessage,
                districtId,
                subdistrictId,
            });
        }
    }
};

export const ingestMobileHealthPacket = async (rawBody: unknown): Promise<IngestResult> => {
    console.log("[INGEST][packet:pre-verify]", sanitizePacketForLog(rawBody));

    const packet = parsePacket(rawBody);
    let tokenUserId = packet.user_id;
    if (packet.auth_token) {
        try {
            const tokenPayload = await verifyJwt(packet.auth_token);
            const parsedId = Number(tokenPayload.user_id ?? tokenPayload.sub);
            if (Number.isInteger(parsedId) && parsedId > 0) {
                tokenUserId = parsedId;
            }
        } catch (err) {
            console.error("[INGEST] JWT Verification failed, falling back to payload user_id", err);
        }
    }

    if (tokenUserId !== packet.user_id) {
        throw new IngestError(403, "auth_token user mismatch");
    }

    const [user] = await db.select().from(users).where(and(eq(users.userId, packet.user_id), eq(users.status, "ACTIVE"))).limit(1);
    if (!user) {
        throw new IngestError(404, "user_id not found or inactive");
    }

    const recordedAt = resolveTimestamp(packet.timestamp);
    const vitals = resolveVitals(packet);
    const parsedLocation = resolveLocation(packet);

    const previousLatest = await db.query.healthLatest.findFirst({
        where: eq(healthLatest.userId, packet.user_id),
        columns: {
            latitude: true,
            longitude: true,
            altitude: true,
            lastUpdated: true,
        },
    });

    const location = {
        lat: parsedLocation.lat ?? previousLatest?.latitude ?? null,
        lng: parsedLocation.lng ?? previousLatest?.longitude ?? null,
        alt: parsedLocation.alt ?? previousLatest?.altitude ?? null,
    };

    await db.insert(healthLogs).values({
        userId: packet.user_id,
        timestamp: recordedAt,
        pulse: vitals.pulse,
        spo2: vitals.spo2,
        temperature: vitals.temperature,
        latitude: location.lat,
        longitude: location.lng,
        altitude: location.alt,
        accelX: vitals.accelX,
        accelY: vitals.accelY,
        accelZ: vitals.accelZ,
        gyroX: vitals.gyroX,
        gyroY: vitals.gyroY,
        gyroZ: vitals.gyroZ,
        magX: vitals.magX,
        magY: vitals.magY,
        magZ: vitals.magZ,
        batV: vitals.batV,
        ir: vitals.ir,
        red: vitals.red,
    });

    const isBufferedPacket = (packet as any).is_buffered === true || Boolean((packet as any).buf);
    const isNewerThanLatest = !previousLatest?.lastUpdated || new Date(recordedAt).getTime() >= new Date(previousLatest.lastUpdated).getTime();

    if (!isBufferedPacket && isNewerThanLatest) {
        await db
            .insert(healthLatest)
        .values({
            userId: packet.user_id,
            lastUpdated: recordedAt,
            pulse: vitals.pulse,
            spo2: vitals.spo2,
            temperature: vitals.temperature,
            latitude: location.lat,
            longitude: location.lng,
            altitude: location.alt,
            accelX: vitals.accelX,
            accelY: vitals.accelY,
            accelZ: vitals.accelZ,
            gyroX: vitals.gyroX,
            gyroY: vitals.gyroY,
            gyroZ: vitals.gyroZ,
            magX: vitals.magX,
            magY: vitals.magY,
            magZ: vitals.magZ,
            batV: vitals.batV,
            ir: vitals.ir,
            red: vitals.red,
        })
        .onConflictDoUpdate({
            target: healthLatest.userId,
            set: {
                lastUpdated: recordedAt,
                pulse: vitals.pulse,
                spo2: vitals.spo2,
                temperature: vitals.temperature,
                latitude: location.lat,
                longitude: location.lng,
                altitude: location.alt,
                accelX: vitals.accelX,
                accelY: vitals.accelY,
                accelZ: vitals.accelZ,
                gyroX: vitals.gyroX,
                gyroY: vitals.gyroY,
                gyroZ: vitals.gyroZ,
                magX: vitals.magX,
                magY: vitals.magY,
                magZ: vitals.magZ,
                batV: vitals.batV,
                ir: vitals.ir,
                red: vitals.red,
            },
        });

    const macAddress = String(packet.mac_address || "").trim();
    if (macAddress) {
        await db
            .update(devices)
            .set({
                connectionStatus: "online",
                battery: vitals.battery ?? 0,
                lastSync: recordedAt,
            })
            .where(eq(devices.serialNo, macAddress));
    }

    await createAlertForCriticalVitals({
        userId: packet.user_id,
        pulse: vitals.pulse,
        spo2: vitals.spo2,
        temperature: vitals.temperature,
        battery: vitals.battery,
        stress: vitals.stress,
        deviceSerial: macAddress || null,
    });

    const aiState = String(packet.ai_state || "").trim();
    const appMessage = String(packet.app_message || aiState || "ingested").trim();

    return {
        ok: true,
        user_id: packet.user_id,
        timestamp: recordedAt.toISOString(),
        vitals: {
            pulse: vitals.pulse,
            spo2: vitals.spo2,
            temperature: vitals.temperature,
            battery: vitals.battery,
            ir: vitals.ir,
            red: vitals.red,
        },
        location,
        app_message: appMessage,
        ai_state: aiState,
    };
};
