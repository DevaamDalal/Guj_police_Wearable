# Security Features Documentation

This document outlines the security architecture and features implemented in the Surat Police Health Monitoring System to secure telemetry ingestion, authenticate users, protect infrastructure, and prevent unauthorized access.

---

## 1. Telemetry Ingestion Security (`POST /api/health/ingest`)

### In-Memory JWT Signature Verification
- **Cryptographic Signing:** Telemetry packets sent by mobile clients are authenticated using a HMAC-SHA256 signed JSON Web Token (`auth_token`).
- **Signature Integrity:** The server validates the token signature using the Web Crypto subtle API (`crypto.subtle.sign`) against a shared secret (`INGEST_JWT_SECRET`).
- **Timing-Attack Resistance:** The signature is verified using a timing-safe equality check (`timingSafeEqual`) to prevent side-channel timing analysis.
- **Expiration Enforcement:** The server verifies the `exp` claim in the JWT. Expired tokens are rejected.

### Impersonation & Spoofing Prevention
- **User ID Binding:** The server extracts the `user_id` (or `sub`) from the validated JWT payload and ensures it matches the `user_id` specified in the request body. If there is a mismatch, the server returns a `403 Forbidden` response (`auth_token user mismatch`), blocking spoofing attempts.

### DDoS Mitigation & Resource Protection
- **In-Memory Validation:** By performing cryptographical verification and expiry checks in memory before executing database queries (e.g., selecting the user or checking status), the server rejects unauthorized requests immediately. This prevents database connection pool exhaustion and resource starvation during ingestion flood attacks.
- *Security Hardening Recommendation:* The current ingestion service logs a warning and falls back to the payload `user_id` when the token fails verification or is missing (to support simulation scripts). For absolute DDoS defense, this fallback must be disabled in production:
  ```typescript
  // Hardened check: Reject instantly on invalid or missing token
  if (!packet.auth_token) {
      throw new IngestError(401, "auth_token is required");
  }
  const tokenPayload = await verifyJwt(packet.auth_token);
  // ...
  ```

---

## 2. Authentication & Session Management

### One-Time Password (OTP) Authentication
- **Secure Generation:** OTPs are generated as cryptographically secure random integers between `100000` and `999999`.
- **Short-Lived Expiry:** OTPs are stored in a transient memory store and expire automatically after 5 minutes (300,000 ms).

### Password Hashing & Security
- **Salted Hashing:** User passwords are encrypted using `scryptSync` with a secure random 16-byte salt and derived 64-byte key length.
- **Verification Integrity:** Hash comparisons use `timingSafeEqual` to avoid timing side-channel leaks during login verification.
- **Strength Validation:** Passwords must meet minimum complexity requirements (length $\ge 8$ characters, uppercase, lowercase, numbers, and special characters).

### Session Security
- **HttpOnly Cookies:** User sessions are established using a secure session ID stored in a `Set-Cookie` header configured with `HttpOnly; Path=/; SameSite=Lax; Max-Age=604800` (7 days). This blocks cross-site scripting (XSS) scripts from reading session identifiers.

---

## 3. Network & Infrastructure Hardening (Docker Compose)

### Loki Log Aggregator Isolation
- **No Public Port Exposure:** The Loki container in `docker-compose.yml` and `docker-compose.dev.yml` has its port `3100` mapping removed. It communicates only internally via the Docker virtual network bridge (`http://loki:3100`), preventing external exposure.

### Grafana Loopback Binding
- **Localhost Restricted:** The Grafana host port mapping `3001:3000` is bound strictly to the local loopback interface (`127.0.0.1:3001:3000`). Admin panels are inaccessible via public IPs and require a secure SSH tunnel to access.
- **Custom Admin Credentials:** Default credentials (`admin/admin`) are replaced by injecting variables (`GF_SECURITY_ADMIN_USER` and `GF_SECURITY_ADMIN_PASSWORD`) sourced dynamically via `.env.docker`.

---

## 4. API & Request Hardening

### IP-Based Rate Limiting
- **Brute-Force Mitigation:** Sensitive endpoints (`/api/send-otp`, `/api/verify-otp`, `/api/verify-firebase-token`, `/api/reset-password`, `/api/add-member`) are guarded by rate-limiting middleware.
- **Threshold Rules:** Requests are capped at a maximum of 10 requests per 60 seconds per IP address (resolved using `x-forwarded-for` and `x-real-ip` headers), returning `429 Too Many Requests` on violation.

### CORS & CSRF Controls
- **CSRF Origin Whitelist:** Hono's `csrf` middleware blocks unauthorized cross-site requests by verifying origins against `CORS_ALLOWED_ORIGINS` (e.g., `https://spandan.app`).
- **CORS Header Isolation:** CORS explicitly restricts acceptable request origins, methods, and whitelisted custom headers (`Content-Type`, `x-view-scope`, `X-Security-Token`).

### Hierarchical RBAC & Data Segregation
- **Scoped Dashboard Views:** Access is segregated strictly by organizational tiers (`RURALADMIN`, `DIVISION_HEAD`, and the station-scoped `SUBDISTRICT_OFFICER` / `TRAFFIC` / `LCB` / `SOG`).
- **Strict Query Filtering:** Database queries and exports (e.g., CSV downloads, historical metrics, and maps) are scoped dynamically in `resolveScopedUser` and `scopeOfficerRowsForDashboard` based on the user's assigned district/station posting, preventing vertical/horizontal privilege escalation.
