### Task 1: Backend Endpoint

**Files:**
- Create: `server/routes/stats-routes.ts`
- Modify: `server/index.ts`

**Interfaces:**
- Produces: `GET /api/stats?watchid=...&date=YYYY-MM-DD` returning `healthLogs` joined with `devices`.

- [ ] **Step 1: Create the stats route**
```typescript
// server/routes/stats-routes.ts
import { Hono } from "hono";
import { db } from "../lib/db";
import { devices, healthLogs, userDevices } from "../lib/schema";
import { eq, and, gte, lt } from "drizzle-orm";

const statsRoutes = new Hono();

statsRoutes.get("/", async (c) => {
    const authHeader = c.req.header("x-debug-auth");
    if (authHeader !== "CSE:Stats") return c.json({ error: "Unauthorized" }, 401);

    const watchid = c.req.query("watchid");
    const dateStr = c.req.query("date");
    if (!watchid || !dateStr) return c.json({ error: "Missing params" }, 400);

    const start = new Date(dateStr);
    const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);

    // Join device -> user_device -> healthLogs
    const data = await db.select({
        timestamp: healthLogs.timestamp,
        pulse: healthLogs.pulse,
        spo2: healthLogs.spo2,
        temperature: healthLogs.temperature,
    })
    .from(healthLogs)
    .innerJoin(userDevices, eq(healthLogs.userId, userDevices.userId))
    .innerJoin(devices, eq(userDevices.deviceId, devices.deviceId))
    .where(
        and(
            eq(devices.serialNo, watchid),
            gte(healthLogs.timestamp, start),
            lt(healthLogs.timestamp, end)
        )
    )
    .orderBy(healthLogs.timestamp);

    return c.json(data);
});

export default statsRoutes;
```

- [ ] **Step 2: Mount the route**
```typescript
// Modify server/index.ts
// Add import:
import statsRoutes from "./routes/stats-routes";
// Mount (above the 404 handler):
app.route("/api/stats", statsRoutes);
```

- [ ] **Step 3: Test API manually via cURL**
```bash
curl -H "x-debug-auth: CSE:Stats" "http://localhost:3000/api/stats?watchid=123&date=2026-09-03"
# Expected: 200 OK with JSON array (or empty array)
```

- [ ] **Step 4: Commit**
```bash
git add server/routes/stats-routes.ts server/index.ts
git commit -m "feat: add backdoor /api/stats endpoint"
```
