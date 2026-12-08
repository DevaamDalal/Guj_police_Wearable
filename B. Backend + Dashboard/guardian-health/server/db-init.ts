import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db, pool } from "./lib/db";
import { users } from "./lib/schema";
import { seedDatabase } from "./seed";

const DB_INIT_LOCK_KEY = 732451;

async function waitForDb(retries = 15, delay = 2000) {
    for (let i = 0; i < retries; i++) {
        try {
            await db.execute(sql`select 1`);
            console.log("[db-init] database connection established successfully.");
            return;
        } catch (err: any) {
            console.warn(`[db-init] waiting for database... (attempt ${i + 1}/${retries}): ${err.message || err}`);
            await new Promise((resolve) => setTimeout(resolve, delay));
        }
    }
    throw new Error("Database connection could not be established.");
}

async function runDbInit() {
    console.log("[db-init] waiting for database connection readiness...");
    await waitForDb();

    console.log("[db-init] acquiring advisory lock...");
    await db.execute(sql`select pg_advisory_lock(${DB_INIT_LOCK_KEY})`);

    try {
        console.log("[db-init] running migrations...");
        await migrate(db, { migrationsFolder: "drizzle" });

        const rows = await db.select({ count: sql<number>`count(*)` }).from(users);
        const userCount = Number(rows[0]?.count ?? 0);

        if (userCount === 0) {
            console.log("[db-init] users table empty, running seed...");
            await seedDatabase();
            console.log("[db-init] seed completed.");
        } else {
            console.log(`[db-init] users table has ${userCount} rows, skipping seed.`);
        }
    } finally {
        await db.execute(sql`select pg_advisory_unlock(${DB_INIT_LOCK_KEY})`);
        console.log("[db-init] advisory lock released.");
        await pool.end();
    }
}

runDbInit().then(() => {
    console.log("[db-init] execution finished successfully.");
    process.exit(0);
}).catch((error) => {
    console.error("[db-init] failed", error);
    process.exit(1);
});
