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