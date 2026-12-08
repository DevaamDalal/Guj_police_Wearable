### Task 2: Backend Application Metrics

**Files:**
- Modify: `server/package.json`
- Modify: `server/index.ts`

- [ ] **Step 1: Install @hono/prometheus**
  Run: `cd server && bun add @hono/prometheus`

- [ ] **Step 2: Update server/index.ts**
  Import and mount the prometheus middleware.
  ```typescript
  import { prometheus } from '@hono/prometheus';
  // ...
  const { printMetrics, registerMetrics } = prometheus();
  app.use('*', registerMetrics);
  app.get('/metrics', printMetrics);
  ```

- [ ] **Step 3: Commit**
  ```bash
  git add server/package.json server/bun.lockb server/index.ts
  git commit -m "feat: add hono prometheus metrics"
  ```