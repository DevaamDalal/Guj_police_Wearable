import { config } from "dotenv";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

config({ path: join(__dirname, "../.env") });

export const requestedApiPort = Number(process.env.API_PORT || 3000);
export const API_PORT = requestedApiPort === 8080 ? 3000 : requestedApiPort;
