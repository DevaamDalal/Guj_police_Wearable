import { createMiddleware } from "hono/factory";
import { getSessionUser, resolveScopedUser } from "../services/app-service";
import type { AppBindings } from "../types/app";

export const requireAuth = createMiddleware<AppBindings>(async (c, next) => {
    const sessionUser = await getSessionUser(c.req.raw);
    if (!sessionUser) {
        return c.json({ error: "Unauthorized" }, 401);
    }

    const viewScope = c.req.header("x-view-scope") || "";
    const authUser = await resolveScopedUser(sessionUser, viewScope);

    c.set("sessionUser", sessionUser);
    c.set("authUser", authUser);
    await next();
});
