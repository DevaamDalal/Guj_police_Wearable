import { Hono } from "hono";
import { requireAuth } from "../middleware/auth";
import {
    officersListController,
    sampleOfficersCreateController,
    userArchiveController,
    userCreateController,
} from "../controllers/users-controller";

const usersRoutes = new Hono();

usersRoutes.use("*", requireAuth);
usersRoutes.get("/officers", officersListController);
usersRoutes.post("/sample-officers", sampleOfficersCreateController);
usersRoutes.post("/", userCreateController);
usersRoutes.delete("/:id", userArchiveController);

export default usersRoutes;
