import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db } from "./db"; // <-- adjust path to the file you pasted

await migrate(db, { migrationsFolder: "drizzle" });
