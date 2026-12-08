-- Give alerts a real lifecycle: ACTIVE -> ACKNOWLEDGED -> RESOLVED.
--
-- Until now the only state an alert carried was `resolved_at`, and nothing in
-- the app ever wrote to it: the "Acknowledge" button lived entirely in React
-- state, so an alert acknowledged by one officer stayed screaming at everyone
-- else and came back on reload. Acknowledgement and resolution are separate
-- facts (someone has eyes on it vs. the situation is over), so both get their
-- own timestamp, actor, and — for resolution — a required note explaining what
-- was done. That note is the audit trail a control room needs when asked why a
-- critical vitals alert was closed.

ALTER TABLE "health_alerts" ADD COLUMN IF NOT EXISTS "acknowledged_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "health_alerts" ADD COLUMN IF NOT EXISTS "acknowledged_by" integer;--> statement-breakpoint
ALTER TABLE "health_alerts" ADD COLUMN IF NOT EXISTS "resolved_by" integer;--> statement-breakpoint
ALTER TABLE "health_alerts" ADD COLUMN IF NOT EXISTS "resolution_note" text;--> statement-breakpoint

ALTER TABLE "incident_alerts" ADD COLUMN IF NOT EXISTS "acknowledged_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "incident_alerts" ADD COLUMN IF NOT EXISTS "acknowledged_by" integer;--> statement-breakpoint
ALTER TABLE "incident_alerts" ADD COLUMN IF NOT EXISTS "resolved_by" integer;--> statement-breakpoint
ALTER TABLE "incident_alerts" ADD COLUMN IF NOT EXISTS "resolution_note" text;--> statement-breakpoint

DO $$ BEGIN
    ALTER TABLE "health_alerts" ADD CONSTRAINT "health_alerts_acknowledged_by_users_user_id_fk" FOREIGN KEY ("acknowledged_by") REFERENCES "public"."users"("user_id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "health_alerts" ADD CONSTRAINT "health_alerts_resolved_by_users_user_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "public"."users"("user_id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "incident_alerts" ADD CONSTRAINT "incident_alerts_acknowledged_by_users_user_id_fk" FOREIGN KEY ("acknowledged_by") REFERENCES "public"."users"("user_id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "incident_alerts" ADD CONSTRAINT "incident_alerts_resolved_by_users_user_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "public"."users"("user_id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

-- An alert that is resolved is implicitly acknowledged. Historic rows that were
-- resolved by the seed / test scripts would otherwise show as "never seen".
UPDATE "health_alerts" SET "acknowledged_at" = "resolved_at"
WHERE "resolved_at" IS NOT NULL AND "acknowledged_at" IS NULL;--> statement-breakpoint
UPDATE "incident_alerts" SET "acknowledged_at" = "resolved_at"
WHERE "resolved_at" IS NOT NULL AND "acknowledged_at" IS NULL;--> statement-breakpoint

-- Every officer-level vitals breach used to be written twice: once to
-- `health_alerts` and once to `incident_alerts` with the same rendered message.
-- The feed merged both lists, so every alert appeared as two identical cards
-- that had to be resolved separately. The ingest path no longer writes the
-- incident copy; close the historic duplicates so they stop showing up.
UPDATE "incident_alerts" ia
SET "resolved_at" = now(),
    "resolution_note" = 'Auto-closed by migration 0008: duplicate of the health_alerts row for the same vitals breach.'
WHERE ia."resolved_at" IS NULL
  AND ia."message" ~ '^(Abnormal heart rate detected|SpO2 below threshold|Temperature critical|Device battery critical|High stress index) — ';--> statement-breakpoint

-- The feed only ever reads open alerts, newest first.
CREATE INDEX IF NOT EXISTS "health_alerts_open_idx" ON "health_alerts" USING btree ("created_at") WHERE "health_alerts"."resolved_at" is null;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "incident_alerts_open_idx" ON "incident_alerts" USING btree ("created_at") WHERE "incident_alerts"."resolved_at" is null;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "health_alerts_user_type_created_idx" ON "health_alerts" USING btree ("user_id","alert_type","created_at");
