import { relations, sql } from "drizzle-orm";
import {
    AnyPgColumn,
    boolean,
    doublePrecision,
    index,
    integer,
    pgEnum,
    pgTable,
    primaryKey,
    serial,
    text,
    timestamp,
    uniqueIndex,
    varchar,
} from "drizzle-orm/pg-core";

export const userStatusEnum = pgEnum("user_status", [
    "ACTIVE",
    "INACTIVE",
    "ARCHIVE",
    "PENDING",
]);
export const tokenPurposeEnum = pgEnum("token_purpose", [
    "PASSWORD_RESET",
    "INVITE",
]);
export const transferStatusEnum = pgEnum("transfer_status", [
    "PENDING",
    "APPROVED",
    "REJECTED",
]);
export const approvalLevelEnum = pgEnum("approval_level", [
    "STATION",
    "SUBDISTRICT",
    "DISTRICT",
]);
export const alertSeverityEnum = pgEnum("alert_severity", [
    "LOW",
    "MEDIUM",
    "HIGH",
]);
export const approvalStatusEnum = pgEnum("approval_status", [
    "PENDING",
    "APPROVED",
    "REJECTED",
]);

export const personnelStatusEnum = pgEnum("personnel_status", [
    "online",
    "offline",
]);
export const deviceConnectionStatusEnum = pgEnum("device_connection_status", [
    "online",
    "offline",
]);
export const uiAlertTypeEnum = pgEnum("ui_alert_type", [
    "critical",
    "warning",
    "info",
]);
export const transferFlowStatusEnum = pgEnum("transfer_flow_status", [
    "pending_district",
    "pending_rural_admin",
    "approved",
    "denied",
]);
export const transferReviewStatusEnum = pgEnum("transfer_review_status", [
    "pending",
    "approved",
    "denied",
    "not_required",
]);

export const states = pgTable("states", {
    stateId: serial("state_id").primaryKey(),
    name: varchar("name", { length: 128 }).notNull(),
});

export const districts = pgTable("districts", {
    districtId: serial("district_id").primaryKey(),
    stateId: integer("state_id")
        .notNull()
        .references(() => states.stateId, { onDelete: "restrict" }),
    name: varchar("name", { length: 128 }).notNull(),
});

export const users = pgTable(
    "users",
    {
        userId: serial("user_id").primaryKey(),
        badgeId: varchar("badge_id", { length: 64 }),
        karmyogiId: varchar("karmyogi_id", { length: 8 }),
        name: varchar("name", { length: 255 }),
        rank: varchar("rank", { length: 128 }),
        age: integer("age"),
        gender: varchar("gender", { length: 16 }),
        bloodGroup: varchar("blood_group", { length: 8 }),
        height: integer("height"),
        weight: integer("weight"),
        phone: varchar("phone", { length: 24 }),
        emergencyContact: varchar("emergency_contact", { length: 24 }),
        email: varchar("email", { length: 320 }),
        dob: varchar("dob", { length: 64 }),
        address: text("address"),
        emergencyContact2: varchar("emergency_contact_2", { length: 24 }),
        hasHighBp: boolean("has_high_bp").default(false),
        hasDiabetes: boolean("has_diabetes").default(false),
        otherDisease: text("other_disease"),
        passwordHash: text("password_hash"),
        status: userStatusEnum("status").notNull().default("ACTIVE"),
        createdBy: integer("created_by").references((): AnyPgColumn => users.userId, {
            onDelete: "set null",
        }),
        createdAt: timestamp("created_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
    },
    (table) => ({
        badgeUnique: uniqueIndex("users_badge_id_unique").on(table.badgeId),
        emailUnique: uniqueIndex("users_email_unique").on(table.email),
        karmyogiUnique: uniqueIndex("users_karmyogi_id_unique").on(table.karmyogiId),
    }),
);

export const subdistricts = pgTable("subdistricts", {
    subdistrictId: serial("subdistrict_id").primaryKey(),
    districtId: integer("district_id")
        .notNull()
        .references(() => districts.districtId, { onDelete: "restrict" }),
    name: varchar("name", { length: 128 }).notNull(),
    dspId: integer("dsp_id").references(() => users.userId, {
        onDelete: "set null",
    }),
});

export const policeStations = pgTable("police_stations", {
    stationId: serial("station_id").primaryKey(),
    subdistrictId: integer("subdistrict_id")
        .notNull()
        .references(() => subdistricts.subdistrictId, { onDelete: "restrict" }),
    name: varchar("name", { length: 128 }).notNull(),
});

export const roles = pgTable("roles", {
    roleId: serial("role_id").primaryKey(),
    roleName: varchar("role_name", { length: 64 }).notNull().unique(),
});

export const userRoles = pgTable(
    "user_roles",
    {
        userId: integer("user_id")
            .notNull()
            .references(() => users.userId, { onDelete: "cascade" }),
        roleId: integer("role_id")
            .notNull()
            .references(() => roles.roleId, { onDelete: "cascade" }),
    },
    (table) => ({
        pk: primaryKey({ columns: [table.userId, table.roleId] }),
    }),
);

export const authSessions = pgTable("auth_sessions", {
    sessionId: varchar("session_id", { length: 128 }).primaryKey(),
    userId: integer("user_id")
        .notNull()
        .references(() => users.userId, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true })
        .notNull()
        .defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const passwordResetTokens = pgTable(
    "password_reset_tokens",
    {
        tokenId: serial("token_id").primaryKey(),
        userId: integer("user_id")
            .notNull()
            .references(() => users.userId, { onDelete: "cascade" }),
        token: varchar("token", { length: 255 }).notNull(),
        purpose: tokenPurposeEnum("purpose").notNull().default("PASSWORD_RESET"),
        expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
        usedAt: timestamp("used_at", { withTimezone: true }),
        createdAt: timestamp("created_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
    },
    (table) => ({
        tokenUnique: uniqueIndex("password_reset_tokens_token_unique").on(table.token),
    }),
);

export const devices = pgTable("devices", {
    deviceId: serial("device_id").primaryKey(),
    deviceType: varchar("device_type", { length: 64 }).notNull(),
    // serial_no is the watch identity the device reports as `mac_address`.
    serialNo: varchar("serial_no", { length: 128 }).notNull().unique(),
    // Friendly watch label reported as `device_name` (e.g. "SVNIT_CRL_01").
    name: varchar("name", { length: 128 }),
    connectionStatus: deviceConnectionStatusEnum("connection_status")
        .notNull()
        .default("offline"),
    battery: integer("battery").notNull().default(0),
    firmware: varchar("firmware", { length: 32 }).notNull().default("v1.0.0"),
    lastSync: timestamp("last_sync", { withTimezone: true }),
});

export const personnel = pgTable(
    "personnel",
    {
        personnelId: varchar("personnel_id", { length: 64 }).primaryKey(),
        name: varchar("name", { length: 255 }).notNull(),
        badge: varchar("badge", { length: 64 }).notNull(),
        karmyogiId: varchar("karmyogi_id", { length: 8 }),
        districtId: integer("district_id")
            .notNull()
            .references(() => districts.districtId, { onDelete: "restrict" }),
        subdistrictId: integer("subdistrict_id")
            .notNull()
            .references(() => subdistricts.subdistrictId, { onDelete: "restrict" }),
        status: personnelStatusEnum("status").notNull().default("offline"),
        heartRate: integer("heart_rate").notNull().default(0),
        spo2: integer("spo2").notNull().default(0),
        temperature: integer("temperature").notNull().default(0),
        battery: integer("battery").notNull().default(0),
        deviceSerial: varchar("device_serial", { length: 128 }).references(
            () => devices.serialNo,
            { onDelete: "set null" },
        ),
        dob: varchar("dob", { length: 64 }),
        address: text("address"),
        emergencyContact: varchar("emergency_contact", { length: 24 }),
        emergencyContact2: varchar("emergency_contact_2", { length: 24 }),
        hasHighBp: boolean("has_high_bp").default(false),
        hasDiabetes: boolean("has_diabetes").default(false),
        otherDisease: text("other_disease"),
        gender: varchar("gender", { length: 16 }),
        email: varchar("email", { length: 320 }),
        phone: varchar("phone", { length: 24 }),
        height: integer("height"),
        weight: integer("weight"),
        createdAt: timestamp("created_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
        updatedAt: timestamp("updated_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
    },
    (table) => ({
        badgeUnique: uniqueIndex("personnel_badge_unique").on(table.badge),
        karmyogiUnique: uniqueIndex("personnel_karmyogi_unique").on(table.karmyogiId),
    }),
);

export const userPostings = pgTable("user_postings", {
    postingId: serial("posting_id").primaryKey(),
    userId: integer("user_id")
        .notNull()
        .references(() => users.userId, { onDelete: "cascade" }),
    stationId: integer("station_id")
        .notNull()
        .references(() => policeStations.stationId, { onDelete: "restrict" }),
    startDate: timestamp("start_date", { withTimezone: true }).notNull(),
    endDate: timestamp("end_date", { withTimezone: true }),
    isCurrent: boolean("is_current").notNull().default(true),
});

// The watch <-> officer assignment timeline. Two invariants the rest of the app
// already assumes are enforced here: an officer wears at most one watch at a
// time, and a watch is worn by at most one officer at a time.
export const userDevices = pgTable(
    "user_devices",
    {
        userDeviceId: serial("user_device_id").primaryKey(),
        userId: integer("user_id")
            .notNull()
            .references(() => users.userId, { onDelete: "cascade" }),
        deviceId: integer("device_id")
            .notNull()
            .references(() => devices.deviceId, { onDelete: "restrict" }),
        assignedAt: timestamp("assigned_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
        removedAt: timestamp("removed_at", { withTimezone: true }),
    },
    (table) => ({
        activeUserUnique: uniqueIndex("user_devices_active_user_unique")
            .on(table.userId)
            .where(sql`${table.removedAt} is null`),
        activeDeviceUnique: uniqueIndex("user_devices_active_device_unique")
            .on(table.deviceId)
            .where(sql`${table.removedAt} is null`),
        userAssignedIdx: index("user_devices_user_assigned_idx").on(
            table.userId,
            table.assignedAt,
        ),
    }),
);

export const healthLatest = pgTable("health_latest", {
    userId: integer("user_id")
        .primaryKey()
        .references(() => users.userId, { onDelete: "cascade" }),
    // The watch this snapshot came from. Kept on the row itself rather than
    // inferred from user_devices so the attribution survives reassignment.
    deviceId: integer("device_id").references(() => devices.deviceId, {
        onDelete: "set null",
    }),
    sessionId: varchar("session_id", { length: 128 }),
    lastUpdated: timestamp("last_updated", { withTimezone: true })
        .notNull()
        .defaultNow(),
    spo2: integer("spo2"),
    pulse: integer("pulse"),
    temperature: doublePrecision("temperature"),
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    altitude: doublePrecision("altitude"),
    accelX: doublePrecision("accel_x"),
    accelY: doublePrecision("accel_y"),
    accelZ: doublePrecision("accel_z"),
    barometer: doublePrecision("barometer"),
    gyroX: doublePrecision("gyro_x"),
    gyroY: doublePrecision("gyro_y"),
    gyroZ: doublePrecision("gyro_z"),
    magX: doublePrecision("mag_x"),
    magY: doublePrecision("mag_y"),
    magZ: doublePrecision("mag_z"),
    batV: doublePrecision("bat_v"),
    ir: doublePrecision("ir"),
    red: doublePrecision("red"),
});

export const healthLogs = pgTable(
    "health_logs",
    {
    logId: serial("log_id").primaryKey(),
    userId: integer("user_id")
        .notNull()
        .references(() => users.userId, { onDelete: "cascade" }),
    // Which watch produced this reading. Stamped at write time so a watch that
    // is later handed to another officer keeps its readings correctly split.
    deviceId: integer("device_id").references(() => devices.deviceId, {
        onDelete: "set null",
    }),
    // `session_id` from the mobile packet: one continuous wear session, which
    // segments a watch's readings per officer without any interval arithmetic.
    sessionId: varchar("session_id", { length: 128 }),
    timestamp: timestamp("timestamp", { withTimezone: true })
        .notNull()
        .defaultNow(),
    spo2: integer("spo2"),
    pulse: integer("pulse"),
    temperature: doublePrecision("temperature"),
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    altitude: doublePrecision("altitude"),
    accelX: doublePrecision("accel_x"),
    accelY: doublePrecision("accel_y"),
    accelZ: doublePrecision("accel_z"),
    barometer: doublePrecision("barometer"),
    gyroX: doublePrecision("gyro_x"),
    gyroY: doublePrecision("gyro_y"),
    gyroZ: doublePrecision("gyro_z"),
    magX: doublePrecision("mag_x"),
    magY: doublePrecision("mag_y"),
    magZ: doublePrecision("mag_z"),
    batV: doublePrecision("bat_v"),
    ir: doublePrecision("ir"),
    red: doublePrecision("red"),
    },
    (table) => ({
        userTimestampIdx: index("health_logs_user_timestamp_idx").on(
            table.userId,
            table.timestamp,
        ),
        deviceTimestampIdx: index("health_logs_device_timestamp_idx").on(
            table.deviceId,
            table.timestamp,
        ),
        sessionIdx: index("health_logs_session_idx").on(table.sessionId),
    }),
);

export const healthLogArchives = pgTable("health_log_archives", {
    archiveId: serial("archive_id").primaryKey(),
    userId: integer("user_id")
        .notNull()
        .references(() => users.userId, { onDelete: "cascade" }),
    fileUrl: text("file_url").notNull(),
    startTime: timestamp("start_time", { withTimezone: true }).notNull(),
    endTime: timestamp("end_time", { withTimezone: true }).notNull(),
});

export const healthAlerts = pgTable("health_alerts", {
    alertId: serial("alert_id").primaryKey(),
    userId: integer("user_id")
        .notNull()
        .references(() => users.userId, { onDelete: "cascade" }),
    // The watch that raised the alert. Device-scoped alerts (LOW_BATTERY) are
    // only meaningful with this, and it keeps per-watch fault history queryable.
    deviceId: integer("device_id").references(() => devices.deviceId, {
        onDelete: "set null",
    }),
    alertType: varchar("alert_type", { length: 64 }).notNull(),
    severity: alertSeverityEnum("severity").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
        .notNull()
        .defaultNow(),
    // Acknowledgement and resolution are separate facts: the first says someone
    // has eyes on this officer, the second says the situation is over. Both
    // record who, so the feed can be audited after the fact.
    acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
    acknowledgedBy: integer("acknowledged_by").references(() => users.userId, {
        onDelete: "set null",
    }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    resolvedBy: integer("resolved_by").references(() => users.userId, {
        onDelete: "set null",
    }),
    resolutionNote: text("resolution_note"),
});

export const incidentAlerts = pgTable("incident_alerts", {
    incidentAlertId: serial("incident_alert_id").primaryKey(),
    alertType: uiAlertTypeEnum("alert_type").notNull(),
    message: text("message").notNull(),
    districtId: integer("district_id").references(() => districts.districtId, {
        onDelete: "set null",
    }),
    subdistrictId: integer("subdistrict_id").references(
        () => subdistricts.subdistrictId,
        { onDelete: "set null" },
    ),
    createdAt: timestamp("created_at", { withTimezone: true })
        .notNull()
        .defaultNow(),
    acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
    acknowledgedBy: integer("acknowledged_by").references(() => users.userId, {
        onDelete: "set null",
    }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    resolvedBy: integer("resolved_by").references(() => users.userId, {
        onDelete: "set null",
    }),
    resolutionNote: text("resolution_note"),
});

export const activityLogs = pgTable("activity_logs", {
    activityId: serial("activity_id").primaryKey(),
    userId: integer("user_id")
        .notNull()
        .references(() => users.userId, { onDelete: "restrict" }),
    actionType: varchar("action_type", { length: 128 }).notNull(),
    description: text("description"),
    timestamp: timestamp("timestamp", { withTimezone: true })
        .notNull()
        .defaultNow(),
    ipAddress: varchar("ip_address", { length: 64 }),
});

export const transferRequests = pgTable("transfer_requests", {
    transferId: serial("transfer_id").primaryKey(),
    personnelRef: varchar("personnel_ref", { length: 64 })
        .notNull()
        .references(() => personnel.personnelId, { onDelete: "restrict" }),
    officerId: integer("officer_id")
        .notNull()
        .references(() => users.userId, { onDelete: "restrict" }),
    fromStationId: integer("from_station_id")
        .notNull()
        .references(() => policeStations.stationId, { onDelete: "restrict" }),
    toStationId: integer("to_station_id")
        .notNull()
        .references(() => policeStations.stationId, { onDelete: "restrict" }),
    status: transferStatusEnum("status").notNull().default("PENDING"),
    initiatedBy: integer("initiated_by")
        .notNull()
        .references(() => users.userId, { onDelete: "restrict" }),
    reason: text("reason"),
    workflowStatus: transferFlowStatusEnum("workflow_status")
        .notNull()
        .default("pending_district"),
    districtApproval: transferReviewStatusEnum("district_approval")
        .notNull()
        .default("pending"),
    ruralAdminApproval: transferReviewStatusEnum("rural_admin_approval")
        .notNull()
        .default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true })
        .notNull()
        .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
        .notNull()
        .defaultNow(),
});

export const transferApprovals = pgTable("transfer_approvals", {
    approvalId: serial("approval_id").primaryKey(),
    transferId: integer("transfer_id")
        .notNull()
        .references(() => transferRequests.transferId, { onDelete: "cascade" }),
    level: approvalLevelEnum("level").notNull(),
    approverId: integer("approver_id")
        .notNull()
        .references(() => users.userId, { onDelete: "restrict" }),
    status: approvalStatusEnum("status").notNull().default("PENDING"),
    actionTime: timestamp("action_time", { withTimezone: true }),
});

export const geoFences = pgTable("geo_fences", {
    fenceId: serial("fence_id").primaryKey(),
    stationId: integer("station_id")
        .notNull()
        .references(() => policeStations.stationId, { onDelete: "cascade" }),
    latitude: doublePrecision("latitude").notNull(),
    longitude: doublePrecision("longitude").notNull(),
    radius: doublePrecision("radius").notNull(),
});

export const statesRelations = relations(states, ({ many }) => ({
    districts: many(districts),
}));

export const districtsRelations = relations(districts, ({ one, many }) => ({
    state: one(states, {
        fields: [districts.stateId],
        references: [states.stateId],
    }),
    subdistricts: many(subdistricts),
    personnel: many(personnel),
    incidentAlerts: many(incidentAlerts),
}));

export const usersRelations = relations(users, ({ one, many }) => ({
    creator: one(users, {
        fields: [users.createdBy],
        references: [users.userId],
        relationName: "user_creator",
    }),
    createdUsers: many(users, { relationName: "user_creator" }),
    managedSubdistricts: many(subdistricts),
    userRoles: many(userRoles),
    sessions: many(authSessions),
    postings: many(userPostings),
    userDevices: many(userDevices),
    latestHealth: one(healthLatest, {
        fields: [users.userId],
        references: [healthLatest.userId],
    }),
    healthLogs: many(healthLogs),
    healthLogArchives: many(healthLogArchives),
    healthAlerts: many(healthAlerts),
    activityLogs: many(activityLogs),
    initiatedTransfers: many(transferRequests, { relationName: "initiated_by" }),
    officerTransfers: many(transferRequests, { relationName: "officer_transfer" }),
    transferApprovals: many(transferApprovals),
}));

export const subdistrictsRelations = relations(subdistricts, ({ one, many }) => ({
    district: one(districts, {
        fields: [subdistricts.districtId],
        references: [districts.districtId],
    }),
    dsp: one(users, {
        fields: [subdistricts.dspId],
        references: [users.userId],
    }),
    policeStations: many(policeStations),
    personnel: many(personnel),
    incidentAlerts: many(incidentAlerts),
}));

export const policeStationsRelations = relations(
    policeStations,
    ({ one, many }) => ({
        subdistrict: one(subdistricts, {
            fields: [policeStations.subdistrictId],
            references: [subdistricts.subdistrictId],
        }),
        postings: many(userPostings),
        outgoingTransfers: many(transferRequests, {
            relationName: "from_station_transfer",
        }),
        incomingTransfers: many(transferRequests, {
            relationName: "to_station_transfer",
        }),
        geoFences: many(geoFences),
    }),
);

export const rolesRelations = relations(roles, ({ many }) => ({
    userRoles: many(userRoles),
}));

export const userRolesRelations = relations(userRoles, ({ one }) => ({
    user: one(users, {
        fields: [userRoles.userId],
        references: [users.userId],
    }),
    role: one(roles, {
        fields: [userRoles.roleId],
        references: [roles.roleId],
    }),
}));

export const authSessionsRelations = relations(authSessions, ({ one }) => ({
    user: one(users, {
        fields: [authSessions.userId],
        references: [users.userId],
    }),
}));

export const devicesRelations = relations(devices, ({ many }) => ({
    userDevices: many(userDevices),
    personnel: many(personnel),
    healthLogs: many(healthLogs),
    healthLatest: many(healthLatest),
    healthAlerts: many(healthAlerts),
}));

export const personnelRelations = relations(personnel, ({ one, many }) => ({
    district: one(districts, {
        fields: [personnel.districtId],
        references: [districts.districtId],
    }),
    subdistrict: one(subdistricts, {
        fields: [personnel.subdistrictId],
        references: [subdistricts.subdistrictId],
    }),
    device: one(devices, {
        fields: [personnel.deviceSerial],
        references: [devices.serialNo],
    }),
    transferRequests: many(transferRequests),
}));

export const userPostingsRelations = relations(userPostings, ({ one }) => ({
    user: one(users, {
        fields: [userPostings.userId],
        references: [users.userId],
    }),
    station: one(policeStations, {
        fields: [userPostings.stationId],
        references: [policeStations.stationId],
    }),
}));

export const userDevicesRelations = relations(userDevices, ({ one }) => ({
    user: one(users, {
        fields: [userDevices.userId],
        references: [users.userId],
    }),
    device: one(devices, {
        fields: [userDevices.deviceId],
        references: [devices.deviceId],
    }),
}));

export const healthLatestRelations = relations(healthLatest, ({ one }) => ({
    user: one(users, {
        fields: [healthLatest.userId],
        references: [users.userId],
    }),
    device: one(devices, {
        fields: [healthLatest.deviceId],
        references: [devices.deviceId],
    }),
}));

export const healthLogsRelations = relations(healthLogs, ({ one }) => ({
    user: one(users, {
        fields: [healthLogs.userId],
        references: [users.userId],
    }),
    device: one(devices, {
        fields: [healthLogs.deviceId],
        references: [devices.deviceId],
    }),
}));

export const healthLogArchivesRelations = relations(
    healthLogArchives,
    ({ one }) => ({
        user: one(users, {
            fields: [healthLogArchives.userId],
            references: [users.userId],
        }),
    }),
);

export const healthAlertsRelations = relations(healthAlerts, ({ one }) => ({
    user: one(users, {
        fields: [healthAlerts.userId],
        references: [users.userId],
    }),
    device: one(devices, {
        fields: [healthAlerts.deviceId],
        references: [devices.deviceId],
    }),
}));

export const incidentAlertsRelations = relations(incidentAlerts, ({ one }) => ({
    district: one(districts, {
        fields: [incidentAlerts.districtId],
        references: [districts.districtId],
    }),
    subdistrict: one(subdistricts, {
        fields: [incidentAlerts.subdistrictId],
        references: [subdistricts.subdistrictId],
    }),
}));

export const activityLogsRelations = relations(activityLogs, ({ one }) => ({
    user: one(users, {
        fields: [activityLogs.userId],
        references: [users.userId],
    }),
}));

export const transferRequestsRelations = relations(
    transferRequests,
    ({ one, many }) => ({
        personnel: one(personnel, {
            fields: [transferRequests.personnelRef],
            references: [personnel.personnelId],
        }),
        officer: one(users, {
            fields: [transferRequests.officerId],
            references: [users.userId],
            relationName: "officer_transfer",
        }),
        initiator: one(users, {
            fields: [transferRequests.initiatedBy],
            references: [users.userId],
            relationName: "initiated_by",
        }),
        fromStation: one(policeStations, {
            fields: [transferRequests.fromStationId],
            references: [policeStations.stationId],
            relationName: "from_station_transfer",
        }),
        toStation: one(policeStations, {
            fields: [transferRequests.toStationId],
            references: [policeStations.stationId],
            relationName: "to_station_transfer",
        }),
        approvals: many(transferApprovals),
    }),
);

export const transferApprovalsRelations = relations(
    transferApprovals,
    ({ one }) => ({
        transfer: one(transferRequests, {
            fields: [transferApprovals.transferId],
            references: [transferRequests.transferId],
        }),
        approver: one(users, {
            fields: [transferApprovals.approverId],
            references: [users.userId],
        }),
    }),
);

export const geoFencesRelations = relations(geoFences, ({ one }) => ({
    station: one(policeStations, {
        fields: [geoFences.stationId],
        references: [policeStations.stationId],
    }),
}));
