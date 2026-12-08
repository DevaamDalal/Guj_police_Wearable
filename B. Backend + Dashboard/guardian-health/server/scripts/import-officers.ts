import { and, eq } from "drizzle-orm";
import { db } from "../lib/db";
import {
    devices,
    districts,
    personnel,
    policeStations,
    states,
    subdistricts,
    users,
    roles,
    userRoles,
    userPostings,
    userDevices
} from "../lib/schema";
import officersData from "../data/officers.json";

const DEFAULT_PASSWORD_HASH = "3053a4cfb018a99992722e331ab5897e:bd9a2ba107ec642bb694eef0180914802b8f7196731200438d53ecb2621b33f2c4d3f13595ce589f31a99a862d60a8317f5a5be44d705a4d32462aec0eea6075";

async function importOfficers() {
    let state = await db.query.states.findFirst({
        where: eq(states.name, "Gujarat"),
    });

    if (!state) {
        const createdRows = await db
            .insert(states)
            .values({ name: "Gujarat" })
            .returning();
        state = createdRows[0];
    }

    let subdistrictOfficerRole = await db.query.roles.findFirst({
        where: eq(roles.roleName, "SUBDISTRICT_OFFICER"),
    });

    if (!subdistrictOfficerRole) {
        const createdRows = await db.insert(roles).values({ roleName: "SUBDISTRICT_OFFICER" }).returning();
        subdistrictOfficerRole = createdRows[0];
    }

    const districtByName = new Map<string, number>();
    const subdistrictByName = new Map<string, number>();
    const stationByName = new Map<string, number>();

    // First ensure districts, subdistricts, and police stations
    for (const officer of officersData) {
        let district = await db.query.districts.findFirst({
            where: and(
                eq(districts.stateId, state.stateId),
                eq(districts.name, officer.district),
            ),
        });

        if (!district) {
            const createdDistrictRows = await db
                .insert(districts)
                .values({ stateId: state.stateId, name: officer.district })
                .returning();
            district = createdDistrictRows[0];
        }

        districtByName.set(district.name, district.districtId);

        let subdistrict = await db.query.subdistricts.findFirst({
            where: and(
                eq(subdistricts.districtId, district.districtId),
                eq(subdistricts.name, officer.subdistrict),
            ),
        });

        if (!subdistrict) {
            const createdSubdistrictRows = await db
                .insert(subdistricts)
                .values({ districtId: district.districtId, name: officer.subdistrict })
                .returning();
            subdistrict = createdSubdistrictRows[0];
        }

        subdistrictByName.set(subdistrict.name, subdistrict.subdistrictId);

        let station = await db.query.policeStations.findFirst({
            where: and(
                eq(policeStations.subdistrictId, subdistrict.subdistrictId),
                eq(policeStations.name, subdistrict.name),
            ),
        });

        if (!station) {
            const createdStationRows = await db.insert(policeStations).values({
                subdistrictId: subdistrict.subdistrictId,
                name: subdistrict.name,
            }).returning();
            station = createdStationRows[0];
        }
        
        stationByName.set(subdistrict.name, station.stationId);
    }

    // Now insert devices, personnel, and users
    for (const officer of officersData) {
        const deviceSerialStr = officer.deviceNo.startsWith("WB-") ? officer.deviceNo : `WB-${officer.deviceNo}`;
        let existingDevice = await db.query.devices.findFirst({
            where: eq(devices.serialNo, deviceSerialStr),
        });

        if (!existingDevice) {
            const createdDevices = await db.insert(devices).values({
                serialNo: deviceSerialStr,
                deviceType: "wearable_band",
                connectionStatus: "online",
                battery: Math.floor(Math.random() * 40) + 60,
                firmware: "v1.0.0",
                lastSync: new Date(),
            }).returning();
            existingDevice = createdDevices[0];
        }

        const districtId = districtByName.get(officer.district);
        const subdistrictId = subdistrictByName.get(officer.subdistrict);
        const stationId = stationByName.get(officer.subdistrict);

        if (!districtId || !subdistrictId || !stationId) continue;

        // 1. Ensure Personnel
        let existingPerson = await db.query.personnel.findFirst({
            where: eq(personnel.personnelId, officer.badge),
        });

        if (!existingPerson) {
            const createdPersonnel = await db.insert(personnel).values({
                personnelId: officer.badge,
                name: officer.name,
                badge: officer.badge,
                districtId,
                subdistrictId,
                status: "online",
                heartRate: Math.floor(Math.random() * 30) + 60,
                spo2: Math.floor(Math.random() * 5) + 95,
                battery: existingDevice.battery,
                deviceSerial: deviceSerialStr,
            }).returning();
            existingPerson = createdPersonnel[0];
        }

        // 2. Ensure User (so they can login)
        let existingUser = await db.query.users.findFirst({
            where: eq(users.badgeId, officer.badge)
        });

        if (!existingUser) {
            // Extract rank if possible
            const rankMatch = officer.name.match(/^(PSI|HC|PC|LRPC|ASI|PI|WASI)\b/);
            const rank = rankMatch ? rankMatch[1] : "PC";

            const createdUsers = await db.insert(users).values({
                badgeId: officer.badge,
                name: officer.name,
                rank,
                email: `${officer.badge.toLowerCase()}@suratpolice.gov.in`, // Generate a default email
                passwordHash: DEFAULT_PASSWORD_HASH,
                status: "ACTIVE"
            }).returning();
            existingUser = createdUsers[0];
        }

        // 3. Ensure User Role
        const existingUserRole = await db.query.userRoles.findFirst({
            where: and(eq(userRoles.userId, existingUser.userId), eq(userRoles.roleId, subdistrictOfficerRole.roleId)),
        });

        if (!existingUserRole) {
            await db.insert(userRoles).values({
                userId: existingUser.userId,
                roleId: subdistrictOfficerRole.roleId
            });
        }

        // 4. Ensure User Posting
        const currentPosting = await db.query.userPostings.findFirst({
            where: and(eq(userPostings.userId, existingUser.userId), eq(userPostings.isCurrent, true)),
        });

        if (!currentPosting) {
            await db.insert(userPostings).values({
                userId: existingUser.userId,
                stationId: stationId,
                startDate: new Date(),
                isCurrent: true,
            });
        }

        // 5. Ensure User Device link
        const existingUserDevice = await db.query.userDevices.findFirst({
            where: and(eq(userDevices.userId, existingUser.userId), eq(userDevices.deviceId, existingDevice.deviceId)),
        });

        if (!existingUserDevice) {
            await db.insert(userDevices).values({
                userId: existingUser.userId,
                deviceId: existingDevice.deviceId,
                assignedAt: new Date()
            });
        }
    }

    console.log("✅ Successfully imported officers (users, personnel, devices) from PDF data.");
}

if (import.meta.main) {
    importOfficers().catch((error) => {
        console.error("❌ Import failed", error);
        process.exit(1);
    });
}
