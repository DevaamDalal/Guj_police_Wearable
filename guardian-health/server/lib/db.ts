import { drizzle } from "drizzle-orm/node-postgres";
import { config } from "dotenv";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Pool } from "pg";
import * as schema from "./schema";

const __dirname = dirname(fileURLToPath(import.meta.url));

config({ path: join(__dirname, "../.env") });

const normalizedDatabaseUrl = (process.env.DATABASE_URL || "")
	.trim()
	.replace(/^['"]|['"]$/g, "");

if (!normalizedDatabaseUrl) {
	throw new Error("DATABASE_URL is missing. Configure it in your deployment environment settings.");
}

try {
	new URL(normalizedDatabaseUrl);
} catch {
	throw new Error("DATABASE_URL is invalid. Use a full PostgreSQL connection string without surrounding quotes.");
}

export const pool = new Pool({
	connectionString: normalizedDatabaseUrl,
	ssl: false, // for many managed DBs; for local dev you might want ssl: false
});

export const db = drizzle(pool, { schema });