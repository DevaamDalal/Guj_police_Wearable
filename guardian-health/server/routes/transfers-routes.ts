import { Hono } from "hono";
import {
    transfersApproveController,
    transfersDenyController,
    transfersExportController,
    transfersInitiateController,
    transfersListController,
} from "../controllers/transfers-controller";
import { requireAuth } from "../middleware/auth";

const transfersRoutes = new Hono();

transfersRoutes.use("*", requireAuth);
transfersRoutes.get("/", transfersListController);
transfersRoutes.get("/export", transfersExportController);
transfersRoutes.post("/initiate", transfersInitiateController);
transfersRoutes.post("/:id/approve", transfersApproveController);
transfersRoutes.post("/:id/deny", transfersDenyController);

export default transfersRoutes;
