import { Database } from "bun:sqlite";
import { db } from "./lib/db";
import { generateKarmyogiId } from "./lib/utils";
import { users, userRoles, userPostings, healthLogs, healthLatest, roles } from "./lib/schema";
import { eq, and } from "drizzle-orm";
import * as fs from "node:fs";
import * as path from "node:path";

async function main() {
    console.log("=== STARTING DATA MIGRATION FROM BLE_TO_MP ===");

    const sqlitePath = "e:\\spandan\\ble_to_mp\\server\\snp_database.db";
    if (!fs.existsSync(sqlitePath)) {
        console.error(`SQLite database not found at: ${sqlitePath}`);
        process.exit(1);
    }

    const sqliteDb = new Database(sqlitePath);
    console.log("Opened SQLite database successfully.");

    // 1. Fetch SQLite members and departments
    const sqliteMembers = sqliteDb.query("SELECT * FROM members").all() as any[];
    console.log(`Found ${sqliteMembers.length} members in SQLite.`);

    // Map roles
    const pgRoles = await db.select().from(roles);
    const ruralAdminRole = pgRoles.find(r => r.roleName === "RURALADMIN");
    const officerRole = pgRoles.find(r => r.roleName === "SUBDISTRICT_OFFICER");

    if (!ruralAdminRole || !officerRole) {
        console.error("Critical roles are missing in PostgreSQL database.");
        process.exit(1);
    }

    console.log(`Role mapping - RURALADMIN: ${ruralAdminRole.roleId}, SUBDISTRICT_OFFICER: ${officerRole.roleId}`);

    // Map old member_id to new pg userId
    const memberIdMap = new Map<number, number>();
    const badgeMap = new Map<string, number>(); // badgeId -> userId

    // 2. Import members into users table
    for (const member of sqliteMembers) {
        const badgeId = member.special_no.trim();
        const deptId = member.dept_id ? member.dept_id.trim() : "";
        const emailRaw = member.email ? member.email.trim() : null;

        // Clean email to prevent unique collisions
        let email = emailRaw;
        if (email === "" || email === "user@example.com") {
            email = null;
        }

        // If duplicate email exists in PostgreSQL, append unique suffix
        if (email) {
            const existingEmailUser = await db.query.users.findFirst({
                where: eq(users.email, email)
            });
            if (existingEmailUser) {
                email = `${email.split("@")[0]}_${badgeId}@suratpolice.gov.in`;
            }
        }

        // Check if user already exists by badgeId
        let pgUser = await db.query.users.findFirst({
            where: eq(users.badgeId, badgeId)
        });

        let userId: number;

        if (pgUser) {
            userId = pgUser.userId;
            console.log(`User already exists: ${member.name} (${badgeId}) -> ID: ${userId}`);
        } else {
            // Insert new user
            const [newUser] = await db.insert(users).values({
                badgeId,
                karmyogiId: generateKarmyogiId(badgeId),
                name: member.name,
                rank: member.role === "admin" ? "Admin" : "Constable",
                phone: member.mobile || null,
                email,
                passwordHash: member.password || "password123",
                status: "ACTIVE",
                createdAt: member.created_at ? new Date(member.created_at) : new Date()
            }).returning({ userId: users.userId });

            userId = newUser.userId;
            console.log(`Created new user: ${member.name} (${badgeId}) -> ID: ${userId}`);
        }

        memberIdMap.set(member.id, userId);
        badgeMap.set(badgeId, userId);

        // Assign Roles
        // "depatment is tester is all EC" -> DEPT-EC
        // "department CS is developer" -> DEPT-CS
        // both having full access -> RURALADMIN
        const isFullAccess = deptId === "DEPT-EC" || deptId === "DEPT-CS" || member.role === "admin";
        const roleId = isFullAccess ? ruralAdminRole.roleId : officerRole.roleId;

        // Check if role is already assigned
        const existingUserRole = await db.query.userRoles.findFirst({
            where: and(eq(userRoles.userId, userId), eq(userRoles.roleId, roleId))
        });

        if (!existingUserRole) {
            await db.insert(userRoles).values({
                userId,
                roleId
            });
            console.log(`Assigned role ${isFullAccess ? "RURALADMIN" : "SUBDISTRICT_OFFICER"} to ${member.name}`);
        }

        // Assign Posting if SUBDISTRICT_OFFICER
        if (roleId === officerRole.roleId) {
            const existingPosting = await db.query.userPostings.findFirst({
                where: and(eq(userPostings.userId, userId), eq(userPostings.isCurrent, true))
            });

            if (!existingPosting) {
                await db.insert(userPostings).values({
                    userId,
                    stationId: 1, // Default to stationId 1 (Tadkeshvar)
                    startDate: new Date(),
                    isCurrent: true
                });
                console.log(`Created default station posting (stationId: 1) for ${member.name}`);
            }
        }
    }

    // 3. Import sensor_readings from SQLite
    console.log("Fetching sensor readings from SQLite...");
    const readings = sqliteDb.query(`
        SELECT r.*, s.member_id 
        FROM sensor_readings r
        JOIN bridge_sessions s ON r.session_id = s.session_id
        WHERE s.member_id IS NOT NULL
    `).all() as any[];

    console.log(`Found ${readings.length} sensor readings in SQLite associated with members.`);

    // Batch insert logs into PostgreSQL
    let logBatch: any[] = [];
    const BATCH_SIZE = 5000;
    let insertedLogsCount = 0;

    // Track latest readings to populate health_latest
    const latestReadingsMap = new Map<number, any>();

    for (const reading of readings) {
        const pgUserId = memberIdMap.get(reading.member_id);
        if (!pgUserId) continue;

        const timestamp = reading.recorded_at ? new Date(reading.recorded_at) : new Date();

        // Check for latest reading tracking
        const currentLatest = latestReadingsMap.get(pgUserId);
        if (!currentLatest || timestamp.getTime() > currentLatest.timestamp.getTime()) {
            latestReadingsMap.set(pgUserId, {
                timestamp,
                spo2: Math.round(reading.spo2 || 96),
                pulse: Math.round(reading.heart_rate || 75),
                temperature: reading.temp_c || 36.5,
                latitude: reading.lat || 21.1702,
                longitude: reading.lng || 72.8311,
                altitude: reading.alt || 0
            });
        }

        logBatch.push({
            userId: pgUserId,
            timestamp,
            spo2: Math.round(reading.spo2 || 96),
            pulse: Math.round(reading.heart_rate || 75),
            temperature: reading.temp_c || 36.5,
            latitude: reading.lat || null,
            longitude: reading.lng || null,
            altitude: reading.alt || null,
            accelX: reading.acc_x || null,
            accelY: reading.acc_y || null,
            accelZ: reading.acc_z || null
        });

        if (logBatch.length >= BATCH_SIZE) {
            await db.insert(healthLogs).values(logBatch);
            insertedLogsCount += logBatch.length;
            console.log(`Inserted ${insertedLogsCount}/${readings.length} database logs...`);
            logBatch = [];
        }
    }

    if (logBatch.length > 0) {
        await db.insert(healthLogs).values(logBatch);
        insertedLogsCount += logBatch.length;
        console.log(`Finished database logs insertion: ${insertedLogsCount} logs total.`);
    }

    // 4. Scan and Parse CSV logs from logs directory
    const logsDir = "e:\\spandan\\ble_to_mp\\server\\logs";
    if (fs.existsSync(logsDir)) {
        console.log("Scanning logs folder for additional CSV files...");
        const csvFiles: string[] = [];

        function scanDir(dirPath: string) {
            const files = fs.readdirSync(dirPath);
            for (const file of files) {
                const fullPath = path.join(dirPath, file);
                const stat = fs.statSync(fullPath);
                if (stat.isDirectory()) {
                    scanDir(fullPath);
                } else if (file.endsWith(".csv") && !file.includes("sensor_data.csv")) {
                    csvFiles.push(fullPath);
                }
            }
        }

        scanDir(logsDir);
        console.log(`Found ${csvFiles.length} telemetry CSV log files to scan.`);

        let totalCsvRowsCount = 0;
        let insertedCsvLogsCount = 0;
        let csvLogBatch: any[] = [];

        for (const csvFile of csvFiles) {
            try {
                const content = fs.readFileSync(csvFile, "utf-8");
                const lines = content.split("\n");

                // Parse header to find Authenticated ID (special_no / badgeId)
                let authId = "";
                let officerName = "";

                for (let i = 0; i < Math.min(lines.length, 15); i++) {
                    const parts = lines[i].split(",");
                    if (parts[0] === "Authenticated ID" && parts[1]) {
                        authId = parts[1].trim();
                    } else if (parts[0] === "Name" && parts[1]) {
                        officerName = parts[1].trim();
                    }
                }

                if (!authId) {
                    // Try to guess from file name e.g. "DEPT-EC - Devam - 1051DB1C72AE - 2026-03-23.csv"
                    // Or skip
                    continue;
                }

                const pgUserId = badgeMap.get(authId);
                if (!pgUserId) {
                    console.log(`CSV refers to unknown officer ID ${authId} (${officerName}). Skipping logs...`);
                    continue;
                }

                // Find index of table header row
                let headerIndex = -1;
                for (let i = 0; i < lines.length; i++) {
                    if (lines[i].startsWith("App_Date,App_Time,MAC_Address")) {
                        headerIndex = i;
                        break;
                    }
                }

                if (headerIndex === -1) continue;

                // Parse data rows
                for (let i = headerIndex + 1; i < lines.length; i++) {
                    const line = lines[i].trim();
                    if (!line) continue;

                    const parts = line.split(",").map(p => p.replace(/^["']|["']$/g, "").trim());
                    if (parts.length < 12) continue;

                    // App_Date: parts[0], App_Time: parts[1], Latitude: parts[5], Longitude: parts[6], Altitude: parts[7]
                    // ESP_Timestamp: parts[9], HeartRate: parts[10], SpO2: parts[11], Acc_X: parts[12]...
                    // Temperature: parts[18]
                    const appDate = parts[0];
                    const appTime = parts[1];
                    const lat = parseFloat(parts[5]);
                    const lng = parseFloat(parts[6]);
                    const alt = parseFloat(parts[7]);
                    const pulse = parseInt(parts[10]);
                    const spo2 = parseInt(parts[11]);
                    const temp = parseFloat(parts[18]);
                    const accX = parseFloat(parts[12]);
                    const accY = parseFloat(parts[13]);
                    const accZ = parseFloat(parts[14]);

                    const timestamp = new Date(`${appDate}T${appTime}`);
                    if (isNaN(timestamp.getTime())) continue;

                    // Check for latest reading tracking
                    const currentLatest = latestReadingsMap.get(pgUserId);
                    if (!currentLatest || timestamp.getTime() > currentLatest.timestamp.getTime()) {
                        latestReadingsMap.set(pgUserId, {
                            timestamp,
                            spo2: isNaN(spo2) ? 96 : spo2,
                            pulse: isNaN(pulse) ? 75 : pulse,
                            temperature: isNaN(temp) ? 36.5 : temp,
                            latitude: isNaN(lat) ? 21.1702 : lat,
                            longitude: isNaN(lng) ? 72.8311 : lng,
                            altitude: isNaN(alt) ? 0 : alt
                        });
                    }

                    csvLogBatch.push({
                        userId: pgUserId,
                        timestamp,
                        spo2: isNaN(spo2) ? 96 : spo2,
                        pulse: isNaN(pulse) ? 75 : pulse,
                        temperature: isNaN(temp) ? 36.5 : temp,
                        latitude: isNaN(lat) ? null : lat,
                        longitude: isNaN(lng) ? null : lng,
                        altitude: isNaN(alt) ? null : alt,
                        accelX: isNaN(accX) ? null : accX,
                        accelY: isNaN(accY) ? null : accY,
                        accelZ: isNaN(accZ) ? null : accZ
                    });

                    totalCsvRowsCount++;

                    if (csvLogBatch.length >= BATCH_SIZE) {
                        await db.insert(healthLogs).values(csvLogBatch);
                        insertedCsvLogsCount += csvLogBatch.length;
                        csvLogBatch = [];
                    }
                }
            } catch (err) {
                console.error(`Error parsing CSV file ${csvFile}:`, err);
            }
        }

        if (csvLogBatch.length > 0) {
            await db.insert(healthLogs).values(csvLogBatch);
            insertedCsvLogsCount += csvLogBatch.length;
        }

        console.log(`Finished parsing CSV files. Parsed ${totalCsvRowsCount} rows, imported ${insertedCsvLogsCount} new log records into PostgreSQL.`);
    }

    // 5. Populate/Update health_latest table
    console.log("Populating health_latest table with last known position for each user...");
    let latestCount = 0;

    for (const [userId, data] of latestReadingsMap.entries()) {
        // Upsert into healthLatest
        const existing = await db.query.healthLatest.findFirst({
            where: eq(healthLatest.userId, userId)
        });

        if (existing) {
            await db.update(healthLatest).set({
                lastUpdated: data.timestamp,
                spo2: data.spo2,
                pulse: data.pulse,
                temperature: String(data.temperature), // stored as double/numeric or string in schema? It's doublePrecision in postgres
                latitude: data.latitude,
                longitude: data.longitude,
                altitude: data.altitude
            }).where(eq(healthLatest.userId, userId));
        } else {
            await db.insert(healthLatest).values({
                userId,
                lastUpdated: data.timestamp,
                spo2: data.spo2,
                pulse: data.pulse,
                temperature: data.temperature,
                latitude: data.latitude,
                longitude: data.longitude,
                altitude: data.altitude
            });
        }
        latestCount++;
    }

    console.log(`Successfully populated health_latest entries for ${latestCount} users.`);
    console.log("=== DATA MIGRATION COMPLETED SUCCESSFULLY ===");
    process.exit(0);
}

main().catch(console.error);
