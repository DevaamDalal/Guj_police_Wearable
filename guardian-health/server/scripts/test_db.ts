import { db } from "../lib/db";
import { authSessions, users, healthLogs } from "../lib/schema";

async function main() {
    const allUsers = await db.query.users.findMany();
    console.log("Users count:", allUsers.length);
    console.log("User 24 (Vijay Barot):", allUsers.find(u => u.userId === 24));

    const sessions = await db.query.authSessions.findMany();
    console.log("Active Sessions:", sessions);

    const logs = await db.query.healthLogs.findMany({ limit: 5 });
    console.log("Logs count:", logs.length);
    if (logs.length > 0) {
        console.log("Logs Sample:", logs[0]);
    }
}

main().catch(console.error);
