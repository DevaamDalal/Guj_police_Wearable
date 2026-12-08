import { and, eq, isNull, or } from "drizzle-orm";
import { hashPassword } from "./lib/password";
import { generateKarmyogiId } from "./lib/utils";
import { APP_ROLES, type AppRole } from "./lib/roles";
import { db } from "./lib/db";
import {
    devices,
    districts,
    incidentAlerts,
    personnel,
    policeStations,
    roles,
    states,
    subdistricts,
    userPostings,
    userRoles,
    users,
} from "./lib/schema";
import {
    SEED_ACCOUNTS,
    SEED_ALERTS,
    SEED_DEVICES,
    SEED_DISTRICTS,
    SEED_PERSONNEL,
} from "./data";

type SeedAccount = {
    badgeId: string;
    name: string;
    email: string;
    phone: string;
    emergencyContact?: string;
    password: string;
    role: AppRole;
    rank?: string;
    age?: number;
    gender?: "male" | "female" | "other";
    bloodGroup?: string;
    district: string;
    subdistrict?: string;
    stationId?: number;

    height: Number;
    weight: Number;
};

const OFFICER_FIRST_NAMES = [
    "Rajesh",
    "Suresh",
    "Mahesh",
    "Dinesh",
    "Ramesh",
    "Vikram",
    "Anil",
    "Sunil",
    "Vijay",
    "Sanjay",
    "Ajay",
    "Pravin",
    "Nilesh",
    "Hitesh",
    "Mukesh",
    "Naresh",
    "Kishore",
    "Bharat",
    "Jayesh",
    "Paresh",
    "Dipak",
    "Kiran",
    "Ashok",
    "Rakesh",
    "Jitendra",
    "Manish",
    "Chirag",
    "Tejas",
    "Hardik",
    "Vivek",
    "Meera",
    "Kavita",
    "Rina",
    "Pooja",
    "Neha",
    "Nidhi",
    "Bhavna",
    "Priya",
    "Sejal",
    "Asha",
];

const OFFICER_LAST_NAMES = [
    "Patel",
    "Shah",
    "Desai",
    "Mehta",
    "Joshi",
    "Parmar",
    "Solanki",
    "Chauhan",
    "Rathod",
    "Thakor",
    "Gohil",
    "Jadeja",
    "Vaghela",
    "Makwana",
    "Chavda",
    "Barot",
    "Chaudhary",
    "Raval",
    "Panchal",
    "Suthar",
    "Mistry",
    "Darji",
];

const OFFICER_RANKS = ["Constable", "Head Constable", "ASI", "PSI", "PI"];
const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

async function generateStationOfficerAccounts() {
    const stationScopes = await db
        .select({
            stationId: policeStations.stationId,
            stationName: policeStations.name,
            subdistrictName: subdistricts.name,
            districtName: districts.name,
        })
        .from(policeStations)
        .innerJoin(subdistricts, eq(policeStations.subdistrictId, subdistricts.subdistrictId))
        .innerJoin(districts, eq(subdistricts.districtId, districts.districtId));

    const accounts: SeedAccount[] = [];

    for (const station of stationScopes) {
        for (let index = 0; index < 3; index += 1) {
            const seed = station.stationId * 31 + index * 17;
            const firstName = OFFICER_FIRST_NAMES[seed % OFFICER_FIRST_NAMES.length];
            const lastName = OFFICER_LAST_NAMES[(seed + 11) % OFFICER_LAST_NAMES.length];
            const rank = OFFICER_RANKS[(seed + 7) % OFFICER_RANKS.length];
            const age = 24 + (seed % 21);
            const gender = (seed % 3 === 0 ? "female" : seed % 3 === 1 ? "male" : "other") as
                | "male"
                | "female"
                | "other";
            const bloodGroup = BLOOD_GROUPS[(seed + 3) % BLOOD_GROUPS.length];
            const officerSeq = String(station.stationId).padStart(2, "0") + String(index + 1).padStart(2, "0");
            const cleanStation = station.stationName.toLowerCase().replace(/\s+/g, "");

            const height = 160 + (seed % 26); // cm
            const bmi = 20 + (seed % 8);      // 20-27

            const weight = Math.round(
                bmi * Math.pow(height / 100, 2)
            );

            accounts.push({
                badgeId: `SO-${officerSeq}`,
                name: `${rank} ${firstName} ${lastName}`,
                email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}.${cleanStation}${index + 1}@suratpolice.gov.in`,
                phone: `9${String(100000000 + seed).slice(0, 9)}`,
                emergencyContact: `9${String(400000000 + seed).slice(0, 9)}`,
                password: "password123",
                role: "SUBDISTRICT_OFFICER",
                rank,
                age,
                gender,
                bloodGroup,

                height,
                weight,

                district: station.districtName,
                subdistrict: station.subdistrictName,
                stationId: station.stationId,
            });
        }
    }

    return accounts;
}

async function ensureStateAndDistricts() {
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

    const districtByName = new Map<string, number>();
    const subdistrictByName = new Map<string, number>();

    for (const districtSeed of SEED_DISTRICTS) {
        let district = await db.query.districts.findFirst({
            where: and(
                eq(districts.stateId, state.stateId),
                eq(districts.name, districtSeed.name),
            ),
        });

        if (!district) {
            const createdDistrictRows = await db
                .insert(districts)
                .values({ stateId: state.stateId, name: districtSeed.name })
                .returning();
            district = createdDistrictRows[0];
        }

        districtByName.set(district.name, district.districtId);

        for (const subdistrictName of districtSeed.subdistricts) {
            let subdistrict = await db.query.subdistricts.findFirst({
                where: and(
                    eq(subdistricts.districtId, district.districtId),
                    eq(subdistricts.name, subdistrictName),
                ),
            });

            if (!subdistrict) {
                const createdSubdistrictRows = await db
                    .insert(subdistricts)
                    .values({ districtId: district.districtId, name: subdistrictName })
                    .returning();
                subdistrict = createdSubdistrictRows[0];
            }

            subdistrictByName.set(subdistrict.name, subdistrict.subdistrictId);

            const existingStation = await db.query.policeStations.findFirst({
                where: and(
                    eq(policeStations.subdistrictId, subdistrict.subdistrictId),
                    eq(policeStations.name, subdistrict.name),
                ),
            });

            if (!existingStation) {
                await db.insert(policeStations).values({
                    subdistrictId: subdistrict.subdistrictId,
                    name: subdistrict.name,
                });
            }
        }
    }

    return { districtByName, subdistrictByName };
}

async function ensureRoles() {
    const roleNames = [...APP_ROLES];
    const roleByName = new Map<string, number>();

    for (const roleName of roleNames) {
        let role = await db.query.roles.findFirst({ where: eq(roles.roleName, roleName) });
        if (!role) {
            const createdRows = await db.insert(roles).values({ roleName }).returning();
            role = createdRows[0];
        }
        roleByName.set(role.roleName, role.roleId);
    }

    return roleByName;
}

async function ensureUsersAndRoles(
    districtByName: Map<string, number>,
    subdistrictByName: Map<string, number>,
    roleByName: Map<string, number>,
    accounts: SeedAccount[],
) {
    const stationRows = await db.query.policeStations.findMany();
    const stationById = new Map<number, (typeof stationRows)[number]>();
    const stationByName = new Map<string, (typeof stationRows)[number]>();

    for (const station of stationRows) {
        stationById.set(station.stationId, station);
        stationByName.set(station.name, station);
    }

    for (const account of accounts) {
        let user = await db.query.users.findFirst({
            where: or(eq(users.badgeId, account.badgeId), eq(users.email, account.email)),
        });

        if (!user) {
            await db.insert(users).values({
                badgeId: account.badgeId,
                karmyogiId: generateKarmyogiId(account.badgeId),
                name: account.name,
                rank: account.rank || account.role,
                age: account.age,
                gender: account.gender,
                bloodGroup: account.bloodGroup,
                email: account.email,
                phone: account.phone,
                emergencyContact: account.emergencyContact,
                passwordHash: hashPassword(account.password),
                status: "ACTIVE",

                height: account.height,
                weight: account.weight
            });

            user = await db.query.users.findFirst({
                where: eq(users.badgeId, account.badgeId),
            });
        }

        if (!user) continue;

        const roleId = roleByName.get(account.role);
        if (!roleId) continue;

        const existingUserRole = await db.query.userRoles.findFirst({
            where: and(eq(userRoles.userId, user.userId), eq(userRoles.roleId, roleId)),
        });

        if (!existingUserRole) {
            await db.insert(userRoles).values({ userId: user.userId, roleId });
        }

        const currentPosting = await db.query.userPostings.findFirst({
            where: and(eq(userPostings.userId, user.userId), eq(userPostings.isCurrent, true)),
        });

        if (!currentPosting && account.stationId) {
            const station = stationById.get(account.stationId);
            if (station) {
                await db.insert(userPostings).values({
                    userId: user.userId,
                    stationId: station.stationId,
                    startDate: new Date(),
                    isCurrent: true,
                });
            }
        } else if (!currentPosting && account.subdistrict) {
            const station = stationByName.get(account.subdistrict);
            if (station) {
                await db.insert(userPostings).values({
                    userId: user.userId,
                    stationId: station.stationId,
                    startDate: new Date(),
                    isCurrent: true,
                });
            }
        } else if (account.district && account.role === "DIVISION_HEAD") {
            const districtId = districtByName.get(account.district);
            if (districtId) {
                const districtSubdistrict = await db.query.subdistricts.findFirst({
                    where: eq(subdistricts.districtId, districtId),
                });
                if (districtSubdistrict) {
                    const station = await db.query.policeStations.findFirst({
                        where: eq(policeStations.subdistrictId, districtSubdistrict.subdistrictId),
                    });
                    if (station) {
                        const currentPosting = await db.query.userPostings.findFirst({
                            where: and(eq(userPostings.userId, user.userId), eq(userPostings.isCurrent, true)),
                        });
                        if (!currentPosting) {
                            await db.insert(userPostings).values({
                                userId: user.userId,
                                stationId: station.stationId,
                                startDate: new Date(),
                                isCurrent: true,
                            });
                        }
                    }
                }
            }
        }
    }
}

async function ensureDevicesAndPersonnel(
    districtByName: Map<string, number>,
    subdistrictByName: Map<string, number>,
) {
    for (const device of SEED_DEVICES) {
        const existingDevice = await db.query.devices.findFirst({
            where: eq(devices.serialNo, device.serialNo),
        });

        if (!existingDevice) {
            await db.insert(devices).values({
                serialNo: device.serialNo,
                deviceType: "wearable_band",
                connectionStatus: device.status,
                battery: device.battery,
                firmware: device.firmware,
                lastSync: new Date(),
            });
        }
    }

    for (const person of SEED_PERSONNEL) {
        const districtId = districtByName.get(person.district);
        const subdistrictId = subdistrictByName.get(person.subdistrict);
        if (!districtId || !subdistrictId) continue;

        const existingPerson = await db.query.personnel.findFirst({
            where: eq(personnel.personnelId, person.personnelId),
        });

        if (!existingPerson) {
            await db.insert(personnel).values({
                personnelId: person.personnelId,
                name: person.name,
                badge: person.badge,
                karmyogiId: generateKarmyogiId(person.badge),
                districtId,
                subdistrictId,
                status: person.status,
                heartRate: person.heartRate,
                spo2: person.spo2,
                battery: person.battery,
                deviceSerial: person.deviceSerial,
            });
        }
    }
}

async function ensureIncidentAlerts(
    districtByName: Map<string, number>,
    subdistrictByName: Map<string, number>,
) {
    const unresolvedCount = await db
        .select()
        .from(incidentAlerts)
        .where(isNull(incidentAlerts.resolvedAt));

    if (unresolvedCount.length > 0) return;

    for (const alert of SEED_ALERTS) {
        await db.insert(incidentAlerts).values({
            alertType: alert.type,
            message: alert.message,
            districtId: districtByName.get(alert.district),
            subdistrictId: subdistrictByName.get(alert.subdistrict),
            createdAt: new Date(),
        });
    }
}

export async function seedDatabase() {
    const { districtByName, subdistrictByName } = await ensureStateAndDistricts();
    const roleByName = await ensureRoles();
    const generatedStationAccounts = await generateStationOfficerAccounts();
    const allAccounts = [...(SEED_ACCOUNTS as readonly SeedAccount[]), ...generatedStationAccounts];
    await ensureUsersAndRoles(districtByName, subdistrictByName, roleByName, allAccounts);
    await ensureDevicesAndPersonnel(districtByName, subdistrictByName);
    await ensureIncidentAlerts(districtByName, subdistrictByName);

    console.log("✅ Database seed completed: accounts, hierarchy, devices, personnel, alerts");
}

if (import.meta.main) {
    seedDatabase().catch((error) => {
        console.error("❌ Seed failed", error);
        process.exit(1);
    });
}
