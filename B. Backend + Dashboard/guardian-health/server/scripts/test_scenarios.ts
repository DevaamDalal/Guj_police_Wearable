import { getAlertsForUser } from "../services/app-service";
import type { AppUser } from "../types/app";
import { db } from "../lib/db";
import { healthAlerts, incidentAlerts, users, userPostings } from "../lib/schema";
import { ingestMobileHealthPacket } from "../services/health-ingest-service";
import { eq, and, isNull } from "drizzle-orm";

const TEST_USER_ID = 24;
// Temporary test token with user_id = 24
const TEST_AUTH_TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyX2lkIjoyNH0.6oJWsBIhrp69kkuuAIPjzgP4djLG1Cen41sMRYONy5c";

async function runTests() {
    console.log("=== STARTING INTEGRATION TESTS FOR ALERTS INGESTION ===");

    // 1. Clean slate
    await db.delete(healthAlerts).where(eq(healthAlerts.userId, TEST_USER_ID));
    // Resolve any active incident alerts for our subdistrict / district to avoid collision
    const [userPosting] = await db
        .select()
        .from(userPostings)
        .where(and(eq(userPostings.userId, TEST_USER_ID), eq(userPostings.isCurrent, true)))
        .limit(1);

    if (userPosting) {
        await db.delete(incidentAlerts).where(eq(incidentAlerts.subdistrictId, userPosting.stationId));
    }

    const testPacket = async (desc: string, packetOverrides: Record<string, unknown>) => {
        console.log(`\nTesting scenario: ${desc}`);
        const payload = {
            user_id: TEST_USER_ID,
            auth_token: TEST_AUTH_TOKEN,
            mac_address: "AA:BB:CC:DD:EE:56",
            timestamp: new Date().toISOString(),
            ...packetOverrides
        };

        const result = await ingestMobileHealthPacket(payload);
        console.log("Result:", result.ok ? "Success" : "Failed", result.app_message);
    };

    // Scenario 1: NORMAL
    await testPacket("NORMAL", {
        pulse: 75,
        spo2: 98,
        temperature: 36.6,
        battery: 85,
        stress: 3
    });
    let ha = await db.select().from(healthAlerts).where(eq(healthAlerts.userId, TEST_USER_ID));
    let ia = await db.select().from(incidentAlerts);
    console.log(`-> health_alerts count: ${ha.length} (Expected: 0)`);
    if (ha.length !== 0) throw new Error("NORMAL triggered health alert!");

    // Scenario 2: HIGH_HEART_RATE
    await testPacket("HIGH_HEART_RATE", {
        pulse: 125,
        spo2: 98,
        temperature: 36.6,
        battery: 85,
        stress: 3
    });
    ha = await db.select().from(healthAlerts).where(eq(healthAlerts.userId, TEST_USER_ID));
    console.log(`-> health_alerts:`, ha.map(h => h.alertType));
    if (!ha.some(h => h.alertType === "HIGH_HEART_RATE")) throw new Error("HIGH_HEART_RATE alert failed!");

    // Clean slate for next
    await db.delete(healthAlerts).where(eq(healthAlerts.userId, TEST_USER_ID));

    // Scenario 3: LOW_SPO2
    await testPacket("LOW_SPO2", {
        pulse: 75,
        spo2: 85,
        temperature: 36.6,
        battery: 85,
        stress: 3
    });
    ha = await db.select().from(healthAlerts).where(eq(healthAlerts.userId, TEST_USER_ID));
    console.log(`-> health_alerts:`, ha.map(h => h.alertType));
    if (!ha.some(h => h.alertType === "LOW_SPO2")) throw new Error("LOW_SPO2 alert failed!");

    // Clean slate for next
    await db.delete(healthAlerts).where(eq(healthAlerts.userId, TEST_USER_ID));

    // Scenario 4: HIGH_TEMPERATURE
    await testPacket("HIGH_TEMPERATURE", {
        pulse: 75,
        spo2: 98,
        temperature: 40.0,
        battery: 85,
        stress: 3
    });
    ha = await db.select().from(healthAlerts).where(eq(healthAlerts.userId, TEST_USER_ID));
    console.log(`-> health_alerts:`, ha.map(h => h.alertType));
    if (!ha.some(h => h.alertType === "TEMP_CRITICAL")) throw new Error("TEMP_CRITICAL (high) alert failed!");

    // Clean slate for next
    await db.delete(healthAlerts).where(eq(healthAlerts.userId, TEST_USER_ID));

    // Scenario 5: LOW_TEMPERATURE
    await testPacket("LOW_TEMPERATURE", {
        pulse: 75,
        spo2: 98,
        temperature: 34.0,
        battery: 85,
        stress: 3
    });
    ha = await db.select().from(healthAlerts).where(eq(healthAlerts.userId, TEST_USER_ID));
    console.log(`-> health_alerts:`, ha.map(h => h.alertType));
    if (!ha.some(h => h.alertType === "TEMP_CRITICAL")) throw new Error("TEMP_CRITICAL (low) alert failed!");

    // Clean slate for next
    await db.delete(healthAlerts).where(eq(healthAlerts.userId, TEST_USER_ID));

    // Scenario 6: LOW_BATTERY
    await testPacket("LOW_BATTERY", {
        pulse: 75,
        spo2: 98,
        temperature: 36.6,
        battery: 15,
        stress: 3
    });
    ha = await db.select().from(healthAlerts).where(eq(healthAlerts.userId, TEST_USER_ID));
    console.log(`-> health_alerts:`, ha.map(h => h.alertType));
    if (!ha.some(h => h.alertType === "LOW_BATTERY")) throw new Error("LOW_BATTERY alert failed!");

    // Clean slate for next
    await db.delete(healthAlerts).where(eq(healthAlerts.userId, TEST_USER_ID));

    // Scenario 7: HIGH_STRESS. A per-officer vitals breach belongs in
    // health_alerts only — it used to be mirrored into incident_alerts as well,
    // which made every alert show up twice in the feed.
    const initialIncidents = await db.select().from(incidentAlerts);
    await testPacket("HIGH_STRESS_ONLY", {
        pulse: 75,
        spo2: 98,
        temperature: 36.6,
        battery: 85,
        stress: 9
    });
    ha = await db.select().from(healthAlerts).where(eq(healthAlerts.userId, TEST_USER_ID));
    const finalIncidents = await db.select().from(incidentAlerts);
    console.log(`-> health_alerts:`, ha.map(h => h.alertType));
    console.log(`-> incident_alerts initial count: ${initialIncidents.length}, final count: ${finalIncidents.length}`);
    if (!ha.some(h => h.alertType === "HIGH_STRESS")) throw new Error("HIGH_STRESS health alert failed!");
    if (finalIncidents.length !== initialIncidents.length) {
        throw new Error("Vitals breach wrote a duplicate incident_alerts row!");
    }

    // Re-ingesting the same breach must not stack a second alert: one open
    // alert per officer per cause, until it is resolved.
    await testPacket("HIGH_STRESS_REPEAT", {
        pulse: 75,
        spo2: 98,
        temperature: 36.6,
        battery: 85,
        stress: 9
    });
    const stressAlerts = (await db.select().from(healthAlerts).where(eq(healthAlerts.userId, TEST_USER_ID)))
        .filter(h => h.alertType === "HIGH_STRESS");
    console.log(`-> HIGH_STRESS rows after repeat ingest: ${stressAlerts.length}`);
    if (stressAlerts.length !== 1) {
        throw new Error(`Repeat breach stacked duplicate alerts (${stressAlerts.length} rows)!`);
    }

    console.log("\nTesting alert feed API...");
    const mockUser: AppUser = {
        id: "1",
        name: "Admin",
        email: "admin@suratpolice.gov.in",
        role: "RURALADMIN"
    };
    const alerts = await getAlertsForUser(mockUser);
    console.log("Alerts list returned:");
    for (const alert of alerts.slice(0, 5)) {
        console.log(
            `- [${alert.type}/${alert.status}] ${alert.message} (${alert.district}) - ${alert.createdAt}`,
        );
    }

    // The duplicate bug showed up as two identical messages in one payload.
    const openMessages = alerts.filter(a => a.status !== "RESOLVED").map(a => a.message);
    const duplicated = openMessages.filter((m, i) => openMessages.indexOf(m) !== i);
    if (duplicated.length > 0) {
        throw new Error(`Feed contains duplicate open alerts: ${[...new Set(duplicated)].join(", ")}`);
    }

    console.log("\n=== ALL SCENARIO TESTS PASSED SUCCESSFULLY! ===");
}

runTests().catch(err => {
    console.error("Test failed:", err);
    process.exit(1);
});
