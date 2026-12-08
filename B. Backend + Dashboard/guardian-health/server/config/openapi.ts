export const openApiSpec = {
    openapi: "3.0.3",
    info: {
        title: "Spandan API",
        version: "1.0.0",
        description: "API documentation for Surat Police Health Monitoring System backend.",
    },
    servers: [
        {
            url: "http://localhost:8787",
            description: "Local development",
        },
    ],
    tags: [
        { name: "Health" },
        { name: "Auth" },
        { name: "Meta" },
        { name: "Alerts" },
        { name: "Devices" },
        { name: "Personnel" },
        { name: "Transfers" },
        { name: "Users" },
    ],
    components: {
        securitySchemes: {
            sessionCookie: {
                type: "apiKey",
                in: "cookie",
                name: "session_id",
                description: "Session cookie set by /api/auth/login",
            },
        },
        schemas: {
            ErrorResponse: {
                type: "object",
                properties: {
                    error: { type: "string" },
                },
                required: ["error"],
            },
            Alert: {
                type: "object",
                properties: {
                    id: {
                        type: "string",
                        description: "Prefixed id — `hlth_<n>` (per-officer) or `inc_<n>` (area-level).",
                        example: "hlth_1042",
                    },
                    source: { type: "string", enum: ["health", "incident"] },
                    type: {
                        type: "string",
                        enum: ["critical", "warning", "info"],
                        description: "UI severity bucket, derived from `severity`.",
                    },
                    severity: { type: "string", enum: ["HIGH", "MEDIUM", "LOW"] },
                    status: { type: "string", enum: ["ACTIVE", "ACKNOWLEDGED", "RESOLVED"] },
                    alertType: {
                        type: "string",
                        nullable: true,
                        description: "Machine-readable cause. Null for incident alerts.",
                        example: "HIGH_HEART_RATE",
                    },
                    message: { type: "string" },
                    district: {
                        type: "string",
                        description: "Subdistrict name where known, else district, else 'Unknown'.",
                    },
                    officerId: {
                        type: "string",
                        nullable: true,
                        description: "Set for health alerts; usable at /officer/{id}.",
                    },
                    officerName: { type: "string", nullable: true },
                    officerBadge: { type: "string", nullable: true },
                    deviceSerial: { type: "string", nullable: true },
                    createdAt: { type: "string", format: "date-time" },
                    acknowledgedAt: { type: "string", format: "date-time", nullable: true },
                    acknowledgedByName: { type: "string", nullable: true },
                    resolvedAt: { type: "string", format: "date-time", nullable: true },
                    resolvedByName: { type: "string", nullable: true },
                    resolutionNote: { type: "string", nullable: true },
                },
                required: ["id", "source", "type", "severity", "status", "message", "district", "createdAt"],
            },
            LoginRequest: {
                type: "object",
                properties: {
                    identifier: { type: "string" },
                    password: { type: "string" },
                },
                required: ["identifier", "password"],
            },
            CreatePersonnelRequest: {
                type: "object",
                properties: {
                    name: { type: "string" },
                    badge: { type: "string" },
                    subdistrictId: { type: "string" },
                    deviceId: { type: "string" },
                },
                required: ["name", "badge", "subdistrictId"],
            },
            InitiateTransferRequest: {
                type: "object",
                properties: {
                    personnelId: { type: "string" },
                    toSubdistrictId: { type: "string" },
                    reason: { type: "string" },
                },
                required: ["personnelId", "toSubdistrictId"],
            },
            CreateUserRequest: {
                type: "object",
                properties: {
                    name: { type: "string" },
                    rank: { type: "string" },
                    age: { type: "number" },
                    gender: { type: "string", enum: ["male", "female", "other"] },
                    bloodGroup: { type: "string" },
                    email: { type: "string" },
                    phone: { type: "string" },
                    emergencyContact: { type: "string" },
                    badgeId: { type: "string" },
                    password: { type: "string" },
                    role: {
                        type: "string",
                        enum: ["ruraladmin", "division_head", "subdistrict_officer", "traffic", "lcb", "sog"],
                    },
                    stationId: { type: "string" },
                },
                required: ["name", "badgeId", "password", "role", "stationId"],
            },
            GenericObjectArrayResponse: {
                type: "object",
                additionalProperties: true,
            },
        },
    },
    paths: {
        "/api/health": {
            get: {
                tags: ["Health"],
                summary: "Health check",
                responses: {
                    200: {
                        description: "Service is healthy",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        ok: { type: "boolean" },
                                    },
                                    required: ["ok"],
                                },
                            },
                        },
                    },
                },
            },
        },
        "/api/health/ingest": {
            post: {
                tags: ["Health"],
                summary: "Ingest wearable packet",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                properties: {
                                    user_id: { type: "integer", minimum: 1 },
                                    auth_token: { type: "string" },
                                    timestamp: { type: "string", format: "date-time" },
                                    location: {
                                        type: "object",
                                        properties: {
                                            lat: { type: "number" },
                                            lng: { type: "number" },
                                            alt: { type: "number" },
                                        },
                                    },
                                    pulse: { type: "number" },
                                    heart_rate: { type: "number" },
                                    hr: { type: "number" },
                                    spo2: { type: "number" },
                                    spO2: { type: "number" },
                                    temperature: { type: "number" },
                                    temp: { type: "number" },
                                    battery: { type: "number" },
                                    mac_address: {
                                        type: "string",
                                        description:
                                            "Watch identity. Stored as devices.serial_no and stamped on every reading; an unknown MAC registers a new watch rather than being dropped.",
                                    },
                                    device_name: {
                                        type: "string",
                                        description: "Friendly watch label, e.g. \"SVNIT_CRL_01\".",
                                    },
                                    session_id: {
                                        type: "string",
                                        description:
                                            "One continuous wear session; segments a shared watch's readings per officer.",
                                    },
                                    ai_state: { type: "string" },
                                    app_message: { type: "string" },
                                    ble_samples: {
                                        type: "array",
                                        items: { type: "object", additionalProperties: true },
                                    },
                                },
                                required: ["user_id", "auth_token"],
                            },
                        },
                    },
                },
                responses: {
                    200: {
                        description: "Packet ingested",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        ok: { type: "boolean" },
                                        user_id: { type: "integer" },
                                        device: {
                                            type: "object",
                                            nullable: true,
                                            description: "The watch the reading was recorded against.",
                                            properties: {
                                                device_id: { type: "integer" },
                                                serial_no: { type: "string" },
                                                name: { type: "string", nullable: true },
                                            },
                                        },
                                        session_id: { type: "string", nullable: true },
                                        timestamp: { type: "string", format: "date-time" },
                                        vitals: {
                                            type: "object",
                                            properties: {
                                                pulse: { type: "number", nullable: true },
                                                spo2: { type: "number", nullable: true },
                                                temperature: { type: "number", nullable: true },
                                                battery: { type: "number", nullable: true },
                                            },
                                            required: ["pulse", "spo2", "temperature", "battery"],
                                        },
                                        location: {
                                            type: "object",
                                            properties: {
                                                lat: { type: "number", nullable: true },
                                                lng: { type: "number", nullable: true },
                                                alt: { type: "number", nullable: true },
                                            },
                                            required: ["lat", "lng", "alt"],
                                        },
                                        app_message: { type: "string" },
                                        ai_state: { type: "string" },
                                    },
                                    required: [
                                        "ok",
                                        "user_id",
                                        "timestamp",
                                        "vitals",
                                        "location",
                                        "app_message",
                                        "ai_state",
                                    ],
                                },
                            },
                        },
                    },
                    400: {
                        description: "Validation error",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" },
                            },
                        },
                    },
                    401: {
                        description: "Invalid or missing token",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" },
                            },
                        },
                    },
                    403: {
                        description: "Token user mismatch",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" },
                            },
                        },
                    },
                    404: {
                        description: "User not found or inactive",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" },
                            },
                        },
                    },
                    500: {
                        description: "Internal ingest error",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" },
                            },
                        },
                    },
                },
            },
        },
        "/api/auth/login": {
            post: {
                tags: ["Auth"],
                summary: "Login with badge/email and password",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: { $ref: "#/components/schemas/LoginRequest" },
                        },
                    },
                },
                responses: {
                    200: {
                        description: "Authenticated",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        user: { type: "object", additionalProperties: true },
                                    },
                                    required: ["user"],
                                },
                            },
                        },
                    },
                    400: {
                        description: "Missing credentials",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" },
                            },
                        },
                    },
                    401: {
                        description: "Invalid credentials",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" },
                            },
                        },
                    },
                },
            },
        },
        "/api/auth/me": {
            get: {
                tags: ["Auth"],
                summary: "Get active session user",
                security: [{ sessionCookie: [] }],
                responses: {
                    200: {
                        description: "Current session details",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        user: { nullable: true, type: "object", additionalProperties: true },
                                        sessionUser: {
                                            nullable: true,
                                            type: "object",
                                            additionalProperties: true,
                                        },
                                    },
                                    required: ["user", "sessionUser"],
                                },
                            },
                        },
                    },
                    401: {
                        description: "Unauthorized",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" },
                            },
                        },
                    },
                },
            },
        },
        "/api/auth/logout": {
            post: {
                tags: ["Auth"],
                summary: "Logout and clear session cookie",
                responses: {
                    200: {
                        description: "Logged out",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        ok: { type: "boolean" },
                                    },
                                    required: ["ok"],
                                },
                            },
                        },
                    },
                },
            },
        },
        "/api/meta/districts": {
            get: {
                tags: ["Meta"],
                summary: "List accessible districts for authenticated user",
                security: [{ sessionCookie: [] }],
                responses: {
                    200: {
                        description: "District metadata",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        districts: {
                                            type: "array",
                                            items: { type: "object", additionalProperties: true },
                                        },
                                    },
                                    required: ["districts"],
                                },
                            },
                        },
                    },
                    401: {
                        description: "Unauthorized",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" },
                            },
                        },
                    },
                },
            },
        },
        "/api/alerts": {
            get: {
                tags: ["Alerts"],
                summary: "List alerts in current user scope",
                description:
                    "Returns open alerts plus those resolved in the last 6 hours, worst-first. " +
                    "Ids are prefixed by source: `hlth_` for per-officer health alerts, `inc_` for area-level incidents.",
                security: [{ sessionCookie: [] }],
                responses: {
                    200: {
                        description: "Alerts list with scope counts",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        alerts: {
                                            type: "array",
                                            items: { $ref: "#/components/schemas/Alert" },
                                        },
                                        counts: {
                                            type: "object",
                                            properties: {
                                                active: { type: "integer" },
                                                acknowledged: { type: "integer" },
                                                critical: { type: "integer" },
                                                resolvedRecently: { type: "integer" },
                                            },
                                            required: ["active", "acknowledged", "critical", "resolvedRecently"],
                                        },
                                    },
                                    required: ["alerts", "counts"],
                                },
                            },
                        },
                    },
                    401: {
                        description: "Unauthorized",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" },
                            },
                        },
                    },
                },
            },
        },
        "/api/alerts/{id}/acknowledge": {
            post: {
                tags: ["Alerts"],
                summary: "Acknowledge an alert",
                description:
                    "Marks the alert as seen by the calling user. Idempotent — acknowledging an " +
                    "already-acknowledged alert succeeds and keeps the first acknowledgement.",
                security: [{ sessionCookie: [] }],
                parameters: [
                    {
                        name: "id",
                        in: "path",
                        required: true,
                        schema: { type: "string" },
                        example: "hlth_1042",
                    },
                ],
                responses: {
                    200: {
                        description: "Updated alert",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: { alert: { $ref: "#/components/schemas/Alert" } },
                                    required: ["alert"],
                                },
                            },
                        },
                    },
                    400: {
                        description: "Malformed alert id",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" },
                            },
                        },
                    },
                    401: {
                        description: "Unauthorized",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" },
                            },
                        },
                    },
                    403: {
                        description: "Alert is outside the caller's scope",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" },
                            },
                        },
                    },
                    404: {
                        description: "Alert not found",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" },
                            },
                        },
                    },
                    409: {
                        description: "Alert is already resolved",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" },
                            },
                        },
                    },
                },
            },
        },
        "/api/alerts/{id}/resolve": {
            post: {
                tags: ["Alerts"],
                summary: "Resolve an alert",
                description:
                    "Closes the alert with a mandatory note describing what was done. Resolving " +
                    "implies acknowledgement. Both the actor and the note are written to the activity log.",
                security: [{ sessionCookie: [] }],
                parameters: [
                    {
                        name: "id",
                        in: "path",
                        required: true,
                        schema: { type: "string" },
                        example: "hlth_1042",
                    },
                ],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                properties: {
                                    note: {
                                        type: "string",
                                        minLength: 3,
                                        maxLength: 500,
                                        example: "Officer contacted — confirmed safe",
                                    },
                                },
                                required: ["note"],
                            },
                        },
                    },
                },
                responses: {
                    200: {
                        description: "Updated alert",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: { alert: { $ref: "#/components/schemas/Alert" } },
                                    required: ["alert"],
                                },
                            },
                        },
                    },
                    400: {
                        description: "Malformed alert id or missing/oversized note",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" },
                            },
                        },
                    },
                    401: {
                        description: "Unauthorized",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" },
                            },
                        },
                    },
                    403: {
                        description: "Alert is outside the caller's scope",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" },
                            },
                        },
                    },
                    404: {
                        description: "Alert not found",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" },
                            },
                        },
                    },
                    409: {
                        description: "Alert is already resolved",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" },
                            },
                        },
                    },
                },
            },
        },
        "/api/devices": {
            get: {
                tags: ["Devices"],
                summary: "List devices in current user scope",
                security: [{ sessionCookie: [] }],
                responses: {
                    200: {
                        description: "Devices list",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        devices: {
                                            type: "array",
                                            items: { type: "object", additionalProperties: true },
                                        },
                                    },
                                    required: ["devices"],
                                },
                            },
                        },
                    },
                    401: {
                        description: "Unauthorized",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" },
                            },
                        },
                    },
                },
            },
        },
        "/api/personnel": {
            get: {
                tags: ["Personnel"],
                summary: "List personnel",
                security: [{ sessionCookie: [] }],
                parameters: [
                    {
                        in: "query",
                        name: "search",
                        schema: { type: "string" },
                        required: false,
                        description: "Optional text search",
                    },
                ],
                responses: {
                    200: {
                        description: "Personnel list",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        personnel: {
                                            type: "array",
                                            items: { type: "object", additionalProperties: true },
                                        },
                                    },
                                    required: ["personnel"],
                                },
                            },
                        },
                    },
                },
            },
            post: {
                tags: ["Personnel"],
                summary: "Create personnel",
                security: [{ sessionCookie: [] }],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: { $ref: "#/components/schemas/CreatePersonnelRequest" },
                        },
                    },
                },
                responses: {
                    201: {
                        description: "Personnel created",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        id: { type: "string" },
                                    },
                                    required: ["id"],
                                },
                            },
                        },
                    },
                    400: {
                        description: "Validation error",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" },
                            },
                        },
                    },
                },
            },
        },
        "/api/personnel/export": {
            get: {
                tags: ["Personnel"],
                summary: "Export personnel CSV",
                security: [{ sessionCookie: [] }],
                responses: {
                    200: {
                        description: "CSV file",
                        content: {
                            "text/csv": {
                                schema: {
                                    type: "string",
                                    format: "binary",
                                },
                            },
                        },
                    },
                },
            },
        },
        "/api/personnel/officers": {
            get: {
                tags: ["Personnel"],
                summary: "List officers for personnel page",
                description:
                    "Returns officer details scoped by role. Vitals are currently dummy placeholders until live WebSocket health integration is enabled.",
                security: [{ sessionCookie: [] }],
                responses: {
                    200: {
                        description: "Officer list",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        officers: {
                                            type: "array",
                                            items: { type: "object", additionalProperties: true },
                                        },
                                    },
                                    required: ["officers"],
                                },
                            },
                        },
                    },
                    401: {
                        description: "Unauthorized",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" },
                            },
                        },
                    },
                },
            },
        },
        "/api/personnel/{id}": {
            delete: {
                tags: ["Personnel"],
                summary: "Delete personnel by id",
                security: [{ sessionCookie: [] }],
                parameters: [
                    {
                        in: "path",
                        name: "id",
                        required: true,
                        schema: { type: "string" },
                    },
                ],
                responses: {
                    200: {
                        description: "Deleted",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        ok: { type: "boolean" },
                                    },
                                    required: ["ok"],
                                },
                            },
                        },
                    },
                    400: {
                        description: "Invalid id",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" },
                            },
                        },
                    },
                },
            },
        },
        "/api/transfers": {
            get: {
                tags: ["Transfers"],
                summary: "List transfers",
                security: [{ sessionCookie: [] }],
                responses: {
                    200: {
                        description: "Transfer list",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        transfers: {
                                            type: "array",
                                            items: { type: "object", additionalProperties: true },
                                        },
                                    },
                                    required: ["transfers"],
                                },
                            },
                        },
                    },
                },
            },
        },
        "/api/transfers/export": {
            get: {
                tags: ["Transfers"],
                summary: "Export transfers CSV",
                security: [{ sessionCookie: [] }],
                responses: {
                    200: {
                        description: "CSV file",
                        content: {
                            "text/csv": {
                                schema: {
                                    type: "string",
                                    format: "binary",
                                },
                            },
                        },
                    },
                },
            },
        },
        "/api/transfers/initiate": {
            post: {
                tags: ["Transfers"],
                summary: "Initiate transfer",
                security: [{ sessionCookie: [] }],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: { $ref: "#/components/schemas/InitiateTransferRequest" },
                        },
                    },
                },
                responses: {
                    201: {
                        description: "Transfer initiated",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        id: { type: "number" },
                                        status: { type: "string" },
                                    },
                                    required: ["id", "status"],
                                },
                            },
                        },
                    },
                    400: {
                        description: "Validation error",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" },
                            },
                        },
                    },
                },
            },
        },
        "/api/transfers/{id}/approve": {
            post: {
                tags: ["Transfers"],
                summary: "Approve transfer",
                security: [{ sessionCookie: [] }],
                parameters: [
                    {
                        in: "path",
                        name: "id",
                        required: true,
                        schema: { type: "number" },
                    },
                ],
                responses: {
                    200: {
                        description: "Approved",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        ok: { type: "boolean" },
                                    },
                                    required: ["ok"],
                                },
                            },
                        },
                    },
                    400: {
                        description: "Invalid transfer id",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" },
                            },
                        },
                    },
                },
            },
        },
        "/api/transfers/{id}/deny": {
            post: {
                tags: ["Transfers"],
                summary: "Deny transfer",
                security: [{ sessionCookie: [] }],
                parameters: [
                    {
                        in: "path",
                        name: "id",
                        required: true,
                        schema: { type: "number" },
                    },
                ],
                responses: {
                    200: {
                        description: "Denied",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        ok: { type: "boolean" },
                                    },
                                    required: ["ok"],
                                },
                            },
                        },
                    },
                    400: {
                        description: "Invalid transfer id",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" },
                            },
                        },
                    },
                },
            },
        },
        "/api/users/officers": {
            get: {
                tags: ["Users"],
                summary: "List officers",
                security: [{ sessionCookie: [] }],
                parameters: [
                    {
                        in: "query",
                        name: "stationIds",
                        required: false,
                        schema: { type: "string" },
                        description: "Comma-separated station IDs",
                    },
                ],
                responses: {
                    200: {
                        description: "Officer list",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        officers: {
                                            type: "array",
                                            items: { type: "object", additionalProperties: true },
                                        },
                                    },
                                    required: ["officers"],
                                },
                            },
                        },
                    },
                },
            },
        },
        "/api/users/sample-officers": {
            post: {
                tags: ["Users"],
                summary: "Create sample officers",
                security: [{ sessionCookie: [] }],
                responses: {
                    201: {
                        description: "Sample officers created",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    additionalProperties: true,
                                },
                            },
                        },
                    },
                },
            },
        },
        "/api/users": {
            post: {
                tags: ["Users"],
                summary: "Create user",
                security: [{ sessionCookie: [] }],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: { $ref: "#/components/schemas/CreateUserRequest" },
                        },
                    },
                },
                responses: {
                    201: {
                        description: "User created",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        id: { type: "string" },
                                    },
                                    required: ["id"],
                                },
                            },
                        },
                    },
                    400: {
                        description: "Validation error",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" },
                            },
                        },
                    },
                },
            },
        },
    },
};