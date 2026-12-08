# Surat Police Health Monitoring System

## Project Overview

A live monitoring system for health wearables worn by police personnel across the Surat Rural district. The system enables hierarchical management and real-time health monitoring across multiple organizational levels.

---

## Tech Stack & Key Dependencies

* **Framework**: JStack (Full-stack TypeScript)
* **Frontend**: Next.js 15 App Router
* **Backend**: JStack Server Procedures
* **Authentication & Authorization**: better-auth with organization plugin
* **Database ORM**: Drizzle
* **Real-time Monitoring**: WebSockets / SSE (Planned)
* **Reference**: See `auth.txt` for better-auth framework documentation

---

## Organizational Hierarchy

The system follows a three-tier hierarchical structure.

### Overall Structure

**Total:**
👉 1 Admin → 4 Districts → 17 Subdistricts

---

### 1. District Admin (Top Level)

* **Scope**: Entire Surat Rural District
* **Permissions**:

  * Monitor all districts
  * View dashboards of any subdistrict
  * Add/remove members at any level
  * Manage district and subdistrict administrators
  * Full system access
* **Role**: `district_admin`

---

### 2. District Manager (Middle Level)

* **Scope**: One district (Mandavi / Mangrol / Kamrej / Bardoli)
* **Permissions**:

  * Monitor ONLY their district
  * View all subdistrict dashboards within district
  * Manage personnel within district
  * Cannot access other districts
* **Role**: `district_manager`

---

### 3. Subdistrict Manager (Ground Level)

* **Scope**: One subdistrict
* **Permissions**:

  * Monitor ONLY assigned subdistrict
  * Manage local personnel
  * View real-time health dashboard
  * Cannot access other subdistricts
* **Role**: `subdistrict_manager`
* **Primary View**: Live personnel monitoring dashboard

---

## Geographic Structure

```
Surat Rural District (Admin)
├── Mandavi (District Manager)
│   ├── Tadkeshvar
│   ├── Umarpada
│   ├── Junkhvav
│   └── Mandavi
├── Mangrol (District Manager)
│   ├── Mangrol
│   ├── Kosamba
│   ├── Palod
│   └── Kim
├── Kamrej (District Manager)
│   ├── Kamrej
│   ├── Olpad
│   └── Kadodara
└── Bardoli (District Manager)
    ├── Bardoli Town
    ├── Palsana
    ├── Bardoli Rural
    ├── Mahuva
    ├── Anaval
    └── Madhi
```

---

## Authentication & Authorization Strategy

### Using better-auth Organization Plugin

The organization plugin is the **primary mechanism** for hierarchical RBAC.

### Implementation Approach

* Organizations represent:

  * Surat Rural District (Root)
  * Districts
  * Subdistricts

### Custom Roles

| Role                  | Scope                          |
| --------------------- | ------------------------------ |
| `district_admin`      | Entire Surat Rural             |
| `district_manager`    | Mandavi/Mangrol/Kamrej/Bardoli |
| `subdistrict_manager` | Individual subdistrict         |

---

### Key Requirements

* Scope queries by organization membership
* Strict permission validation before CRUD
* Cascading permission inheritance
* Integrate with **JStack middleware**
* Maintain full type safety across stack

---

## JStack Project Structure

### Backend (`src/server/`)

#### Core Files

* `jstack.ts`

  * JStack initialization
  * Middleware setup (DB + Auth context)

* `index.ts`

  * Root router
  * Merges feature routers

#### Routers (`src/server/routers/`)

* Feature-based routers
* Example: personnel-router, dashboard-router

#### Patterns

* Define procedures with:

  ```ts
  j.procedure.input().query()
  j.procedure.input().mutation()
  ```

* Middleware handles:

  * Authentication
  * Authorization
  * Organization scope injection

* Export `AppRouter` for frontend typing

---

### Frontend (`src/app/`)

* Next.js 15 App Router
* Uses JStack client
* Fully typed API communication
* Imports `AppRouter` type

---

### Shared (`src/lib/`)

* Database schema (Drizzle)
* Shared types
* Utility helpers
* Permission helpers
* Organization hierarchy helpers

---

## Dashboard & UI Requirements

### Subdistrict Manager Dashboard

**Primary View:** Live personnel distribution monitoring
**Reference:** [https://suratpolice.vercel.app](https://suratpolice.vercel.app)

#### Features

* Real-time wearable health metrics
* Personnel distribution maps
* Device status indicators
* Health anomaly alerts

---

### District Manager Dashboard

* Aggregated subdistrict overview
* Drill-down into subdistrict dashboards
* District analytics
* Example:

  * Bardoli manager monitors 6 subdistricts

---

### District Admin Dashboard

* Full system overview
* Cross-district analytics
* Global personnel monitoring
* Full management control

---

## Core Functional Requirements

1. Real-time wearable monitoring
2. Hierarchical RBAC enforcement
3. Personnel management workflows
4. Interactive dashboards
5. Strict data segregation

---

## Development Priorities

### Phase 1 — Foundation (Current Focus)

* [ ] Implement better-auth org plugin inside JStack middleware
* [ ] Create organization hierarchy (4 districts, 17 subdistricts)
* [ ] Implement RBAC permission system
* [ ] Authentication flow
* [ ] Drizzle schema for:

  * Organizations
  * Memberships
  * Roles
  * Personnel

---

### Phase 2 — Dashboard Development

* [ ] Subdistrict dashboard
* [ ] District aggregated dashboard
* [ ] Admin overview dashboard
* [ ] JStack routers for dashboard APIs

---

### Phase 3 — Live Monitoring

* [ ] Wearable device integration
* [ ] Real-time ingestion pipeline
* [ ] Alerts & notifications
* [ ] WebSocket / SSE live streaming

---

## Security Considerations

* All JStack procedures must validate organization membership
* Row-level security enforcement
* Administrative audit logging
* Secure session handling via better-auth
* Cloudflare Workers edge security
* Organization-based query filtering

---

## Database Architecture (Planned)

### Core Entities

* Users
* Organizations
* Organization Memberships
* Roles
* Personnel
* Wearable Devices
* Health Metrics
* Alerts
* Audit Logs

---

## Real-Time Monitoring Architecture (Planned)

* Device → Ingestion Service
* Stream Processing Layer
* Health Threshold Engine
* Notification Service
* Live Dashboard Streaming

---

## Notes

* Built using JStack full-stack architecture
* Server code located in `src/server/`
* Frontend located in `src/app/`
* All routers must be manually registered in:

  ```
  src/server/index.ts
  ```
* Wearable integration specifications pending
* UI reference:
  [https://suratpolice.vercel.app](https://suratpolice.vercel.app)

