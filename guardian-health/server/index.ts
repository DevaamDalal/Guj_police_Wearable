import { requireAuth } from "./middleware/auth";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { csrf } from "hono/csrf";
import { swaggerUI } from "@hono/swagger-ui";
import { prometheus } from "@hono/prometheus";
import type { AppBindings } from "./types/app";
import { openApiSpec } from "./config/openapi";
import healthRoutes from "./routes/health-routes";
import authRoutes from "./routes/auth-routes";
import metaRoutes from "./routes/meta-routes";
import alertsRoutes from "./routes/alerts-routes";
import devicesRoutes from "./routes/devices-routes";
import personnelRoutes from "./routes/personnel-routes";
import transfersRoutes from "./routes/transfers-routes";
import usersRoutes from "./routes/users-routes";
import statsRoutes from "./routes/stats-routes";
import {
    sendOtpController,
    loginController,
    verifyFirebaseTokenController,
    verifyResetOtpController,
    resetPasswordController,
    addMemberController
} from "./controllers/auth-controller";

export const app = new Hono<AppBindings>();

const { printMetrics, registerMetrics } = prometheus();
app.use("*", registerMetrics);
app.get("/metrics", printMetrics);

const corsOrigins = (
    process.env.CORS_ALLOWED_ORIGINS ||
    "http://localhost,http://localhost:2015,http://localhost:8080,https://spandan.app"
)
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

app.use(
    "/api/*",
    cors({
        origin: "*",
        credentials: true,
        allowHeaders: ["Content-Type", "x-view-scope", "X-Security-Token"],
        allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    })
);

app.use("/api/*", csrf({ origin: corsOrigins }));
app.route("/api", healthRoutes);
app.route("/api/auth", authRoutes);

import { rateLimit } from "./middleware/rate-limit";
const rootAuthRateLimit = rateLimit(10, 60000);

// Direct root-level aliases for mobile app integration
app.post("/api/send-otp", rootAuthRateLimit, sendOtpController);
app.post("/api/verify-otp", rootAuthRateLimit, loginController);
app.post("/api/verify-firebase-token", rootAuthRateLimit, verifyFirebaseTokenController);
app.post("/api/verify-reset-otp", rootAuthRateLimit, verifyResetOtpController);
app.post("/api/reset-password", rootAuthRateLimit, resetPasswordController);
app.post("/api/add-member", rootAuthRateLimit, requireAuth, addMemberController);

app.route("/api/meta", metaRoutes);
app.route("/api/alerts", alertsRoutes);
app.route("/api/devices", devicesRoutes);
app.route("/api/personnel", personnelRoutes);
app.route("/api/transfers", transfersRoutes);
app.route("/api/users", usersRoutes);
app.get("/api/openapi.json", (c) => c.json(openApiSpec));
app.get("/api/docs", swaggerUI({ url: "/api/openapi.json" }));

app.route("/api/stats", statsRoutes);
app.notFound((c) => c.json({ error: "Not found" }, 404));

app.onError((error, c) => {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.log(`Error handling request for ${c.req.method} ${c.req.url}:`, error);
    return c.json({ error: message }, 500);
});

export default app;
