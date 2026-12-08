import app from "./index";
import { API_PORT, requestedApiPort } from "./config/runtime";
import { ingestMobileHealthPacket } from "./services/health-ingest-service";
import { randomUUID } from "node:crypto";

const MOBILE_WS_PATH = "/ws/mobile";

type SocketData = {
    clientId: string;
    connectedAt: number;
};

type UpgradeCapableServer = {
    upgrade: (request: Request, options?: { data?: SocketData }) => boolean;
};

type BunWebSocket = {
    data?: SocketData;
};

type BunRuntime = {
    serve: (options: {
        port: number;
        fetch: (request: Request, server: UpgradeCapableServer) => Promise<Response> | Response;
        websocket: {
            open: (socket: BunWebSocket) => void;
            message: (socket: BunWebSocket, message: string | ArrayBuffer | Uint8Array) => void;
            close: (socket: BunWebSocket, code: number, reason: string) => void;
        };
    }) => unknown;
};

const bunRuntime = (globalThis as typeof globalThis & { Bun?: BunRuntime }).Bun;

if (!bunRuntime) {
    throw new Error("Bun runtime is required to start the local API server.");
}

if (requestedApiPort === 8080) {
    console.warn("API_PORT=8080 conflicts with Vite dev server; falling back to 3000 for backend.");
}

const decoder = new TextDecoder();
const wsIngestEnabled = process.env.WS_INGEST_ENABLED === "true";

const toReadablePayload = (message: string | ArrayBuffer | Uint8Array): string => {
    if (typeof message === "string") {
        return message;
    }

    if (message instanceof ArrayBuffer) {
        return decoder.decode(message);
    }

    return decoder.decode(message);
};

bunRuntime.serve({
    port: API_PORT,
    fetch: (request, server) => {
        const pathname = new URL(request.url).pathname;

        if (pathname === MOBILE_WS_PATH) {
            const clientId = randomUUID();
            const upgraded = server.upgrade(request, {
                data: {
                    clientId,
                    connectedAt: Date.now(),
                },
            });

            if (upgraded) {
                return new Response(null);
            }

            return new Response("Expected WebSocket upgrade request", { status: 426 });
        }

        return app.fetch(request);
    },
    websocket: {
        open: (socket) => {
            const clientId = socket.data?.clientId ?? "unknown-client";
            console.log(`[WS][${clientId}] connected on ${MOBILE_WS_PATH}`);
        },
        message: async (socket, message) => {
            const clientId = socket.data?.clientId ?? "unknown-client";
            const payload = toReadablePayload(message);
            console.log(`[WS][${clientId}] payload: ${payload}`);

            if (!wsIngestEnabled) {
                return;
            }

            try {
                const parsed = JSON.parse(payload);
                const result = await ingestMobileHealthPacket(parsed);
                console.log(`[WS][${clientId}] ingested user_id=${result.user_id} ts=${result.timestamp}`);
            } catch (error) {
                const message = error instanceof Error ? error.message : "unknown ingest error";
                console.error(`[WS][${clientId}] ingest failed: ${message}`);
            }
        },
        close: (socket, code, reason) => {
            const clientId = socket.data?.clientId ?? "unknown-client";
            const connectedAt = socket.data?.connectedAt;
            const durationMs = connectedAt ? Date.now() - connectedAt : null;
            const durationText = durationMs === null ? "unknown" : `${durationMs}ms`;
            console.log(`[WS][${clientId}] disconnected code=${code} reason=${reason || "n/a"} duration=${durationText}`);
        },
    },
});


console.log(`🚀 Hono API server running at http://localhost:${API_PORT}`);
console.log(`🔌 WebSocket test endpoint available at ws://localhost:${API_PORT}${MOBILE_WS_PATH}`);
