import { Hono } from "hono";
import {
    acknowledgeAlertController,
    alertsController,
    resolveAlertController,
} from "../controllers/alerts-controller";
import { requireAuth } from "../middleware/auth";
import type { AppBindings } from "../types/app";

const alertsRoutes = new Hono<AppBindings>();

alertsRoutes.use("*", requireAuth);
alertsRoutes.get("/", alertsController);
alertsRoutes.post("/:id/acknowledge", acknowledgeAlertController);
alertsRoutes.post("/:id/resolve", resolveAlertController);

export default alertsRoutes;
