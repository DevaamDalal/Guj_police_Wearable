# Stats Dashboard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Create a standalone, hardcoded debugging dashboard and API endpoint to view raw watch health metrics.

**Architecture:** A new Hono route `/api/stats` protected by a hardcoded header, accessed via a new standalone React page `/stats` that bypasses normal auth.

**Tech Stack:** Hono, Drizzle, Vite, React, Tailwind, Recharts.

## Global Constraints
- No complex RBAC; isolate this backdoor.
- Re-use `shadcn/ui` and `recharts`.
- Hardcoded strings for auth ("CSE"/"Stats").
- Exact UI path: `/stats`.

---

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

---

### Task 2: Frontend Route & UI

**Files:**
- Create: `src/pages/StatsDashboard.tsx`
- Modify: `src/App.tsx`

**Interfaces:**
- Consumes: `GET /api/stats` endpoint.

- [ ] **Step 1: Create the UI Component**
```tsx
// src/pages/StatsDashboard.tsx
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";

export default function StatsDashboard() {
  const [auth, setAuth] = useState(sessionStorage.getItem("statsAuth") === "true");
  const [user, setUser] = useState("");
  const [pass, setPass] = useState("");

  const [date, setDate] = useState("");
  const [watchId, setWatchId] = useState("");
  const [data, setData] = useState<any[] | null>(null);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (user === "CSE" && pass === "Stats") {
      sessionStorage.setItem("statsAuth", "true");
      setAuth(true);
    } else {
      alert("Invalid credentials");
    }
  };

  const fetchData = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`/api/stats?watchid=${watchId}&date=${date}`, {
      headers: { "x-debug-auth": "CSE:Stats" }
    });
    if (res.ok) {
      const json = await res.json();
      setData(json);
    } else {
      alert("Error fetching data");
    }
  };

  if (!auth) {
    return (
      <div className="flex h-screen items-center justify-center p-4">
        <Card className="w-full max-w-sm">
          <CardHeader><CardTitle>Debug Access</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={handleLogin} className="space-y-4">
              <Input placeholder="Username" value={user} onChange={e => setUser(e.target.value)} />
              <Input type="password" placeholder="Password" value={pass} onChange={e => setPass(e.target.value)} />
              <Button type="submit" className="w-full">Unlock</Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-4 space-y-6 max-w-4xl mx-auto">
      <Card>
        <CardHeader><CardTitle>Tedious Data Query</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={fetchData} className="flex gap-4 items-end">
            <div>
              <label className="text-sm font-medium">Exact Date</label>
              <Input type="date" required value={date} onChange={e => setDate(e.target.value)} />
            </div>
            <div>
              <label className="text-sm font-medium">Watch Serial</label>
              <Input required value={watchId} onChange={e => setWatchId(e.target.value)} />
            </div>
            <Button type="submit">Fetch</Button>
          </form>
        </CardContent>
      </Card>
      
      {data && (
        <Card>
          <CardHeader><CardTitle>Results ({data.length} records)</CardTitle></CardHeader>
          <CardContent className="space-y-8">
             <div className="h-64">
               <h3 className="mb-2 font-medium">Pulse</h3>
               <ResponsiveContainer width="100%" height="100%">
                 <LineChart data={data}>
                   <XAxis dataKey="timestamp" tickFormatter={(t) => new Date(t).toLocaleTimeString()} />
                   <YAxis />
                   <Tooltip labelFormatter={(t) => new Date(t).toLocaleTimeString()} />
                   <Line type="monotone" dataKey="pulse" stroke="#ef4444" />
                 </LineChart>
               </ResponsiveContainer>
             </div>
             <div className="h-64">
               <h3 className="mb-2 font-medium">SpO2</h3>
               <ResponsiveContainer width="100%" height="100%">
                 <LineChart data={data}>
                   <XAxis dataKey="timestamp" tickFormatter={(t) => new Date(t).toLocaleTimeString()} />
                   <YAxis domain={['auto', 'auto']} />
                   <Tooltip labelFormatter={(t) => new Date(t).toLocaleTimeString()} />
                   <Line type="monotone" dataKey="spo2" stroke="#3b82f6" />
                 </LineChart>
               </ResponsiveContainer>
             </div>
             <div className="h-64">
               <h3 className="mb-2 font-medium">Temperature</h3>
               <ResponsiveContainer width="100%" height="100%">
                 <LineChart data={data}>
                   <XAxis dataKey="timestamp" tickFormatter={(t) => new Date(t).toLocaleTimeString()} />
                   <YAxis domain={['auto', 'auto']} />
                   <Tooltip labelFormatter={(t) => new Date(t).toLocaleTimeString()} />
                   <Line type="monotone" dataKey="temperature" stroke="#f59e0b" />
                 </LineChart>
               </ResponsiveContainer>
             </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Add Route to App.tsx**
```tsx
// Modify src/App.tsx
// Add import:
import StatsDashboard from "./pages/StatsDashboard";
// Mount inside <Routes> OUTSIDE of <ProtectedRoute>:
<Route path="/stats" element={<StatsDashboard />} />
```

- [ ] **Step 3: Test UI Manually**
- Open `http://localhost:5173/stats`
- Login with `CSE` / `Stats`
- Enter valid `date` and `watchid`
- Confirm charts render correctly.

- [ ] **Step 4: Commit**
```bash
git add src/pages/StatsDashboard.tsx src/App.tsx
git commit -m "feat: add /stats UI for debugging"
```
