import { Hono } from "hono";
import {
    healthController,
    healthIngestController,
    routeHistoryController,
    healthHistoryController,
    healthExportController,
} from "../controllers/health-controller";
import { requireAuth } from "../middleware/auth";

const healthRoutes = new Hono();
healthRoutes.get("/health", healthController);
healthRoutes.post("/health/ingest", healthIngestController);
healthRoutes.get("/route-history", requireAuth, routeHistoryController);
healthRoutes.get("/health-history", requireAuth, healthHistoryController);
healthRoutes.get("/health/export", requireAuth, healthExportController);

export default healthRoutes;

