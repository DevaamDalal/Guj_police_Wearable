import { Hono } from "hono";
import { dashboardMetaController, districtsMetaController } from "../controllers/meta-controller";
import { requireAuth } from "../middleware/auth";

const metaRoutes = new Hono();

metaRoutes.use("*", requireAuth);
metaRoutes.get("/districts", districtsMetaController);
metaRoutes.get("/dashboard", dashboardMetaController);

export default metaRoutes;
