import { Hono } from "hono";
import { devicesController } from "../controllers/devices-controller";
import { requireAuth } from "../middleware/auth";

const devicesRoutes = new Hono();

devicesRoutes.use("*", requireAuth);
devicesRoutes.get("/", devicesController);

export default devicesRoutes;
