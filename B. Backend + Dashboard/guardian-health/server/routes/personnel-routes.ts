import { Hono } from "hono";
import {
    personnelCreateController,
    personnelDeleteController,
    personnelExportController,
    personnelListController,
    personnelOfficersController,
} from "../controllers/personnel-controller";
import { requireAuth } from "../middleware/auth";

const personnelRoutes = new Hono();

personnelRoutes.use("*", requireAuth);
personnelRoutes.get("/", personnelListController);
personnelRoutes.get("/officers", personnelOfficersController);
personnelRoutes.get("/export", personnelExportController);
personnelRoutes.post("/", personnelCreateController);
personnelRoutes.delete("/:id", personnelDeleteController);

export default personnelRoutes;
