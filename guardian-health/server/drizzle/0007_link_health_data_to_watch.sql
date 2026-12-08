-- Hard-link every health record to the watch that produced it.
--
-- Until now a reading only carried `user_id`; which watch it came from had to be
-- re-derived by joining `user_devices` on the assignment interval. That is lossy
-- (a packet whose MAC had no `devices` row left no trace at all) and ambiguous
-- at a handover instant, so a watch reassigned between officers could not be
-- split per officer. `device_id` is now stamped on the row at write time, and
-- `session_id` (one continuous wear session, sent by the mobile app) gives a
-- natural per-officer segment key for a shared watch.

ALTER TABLE "devices" ADD COLUMN IF NOT EXISTS "name" varchar(128);--> statement-breakpoint
ALTER TABLE "health_alerts" ADD COLUMN IF NOT EXISTS "device_id" integer;--> statement-breakpoint
ALTER TABLE "health_latest" ADD COLUMN IF NOT EXISTS "device_id" integer;--> statement-breakpoint
ALTER TABLE "health_latest" ADD COLUMN IF NOT EXISTS "session_id" varchar(128);--> statement-breakpoint
ALTER TABLE "health_logs" ADD COLUMN IF NOT EXISTS "device_id" integer;--> statement-breakpoint
ALTER TABLE "health_logs" ADD COLUMN IF NOT EXISTS "session_id" varchar(128);--> statement-breakpoint

DO $$ BEGIN
    ALTER TABLE "health_alerts" ADD CONSTRAINT "health_alerts_device_id_devices_device_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("device_id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "health_latest" ADD CONSTRAINT "health_latest_device_id_devices_device_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("device_id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "health_logs" ADD CONSTRAINT "health_logs_device_id_devices_device_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("device_id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

-- Backfill historic rows from the assignment timeline. This is the same lossy
-- inference the stats endpoint used to do at read time, but it only runs once
-- and every row written from here on is stamped directly. `removed_at` is
-- compared strictly so a reading landing exactly on a handover belongs to the
-- incoming assignment only, never to both.
UPDATE "health_logs" hl
SET "device_id" = (
    SELECT ud."device_id"
    FROM "user_devices" ud
    WHERE ud."user_id" = hl."user_id"
      AND ud."assigned_at" <= hl."timestamp"
      AND (ud."removed_at" IS NULL OR ud."removed_at" > hl."timestamp")
    ORDER BY ud."assigned_at" DESC, ud."user_device_id" DESC
    LIMIT 1
)
WHERE hl."device_id" IS NULL
  AND EXISTS (
      SELECT 1 FROM "user_devices" ud
      WHERE ud."user_id" = hl."user_id"
      AND ud."assigned_at" <= hl."timestamp"
      AND (ud."removed_at" IS NULL OR ud."removed_at" > hl."timestamp")
  );--> statement-breakpoint

UPDATE "health_alerts" ha
SET "device_id" = (
    SELECT ud."device_id"
    FROM "user_devices" ud
    WHERE ud."user_id" = ha."user_id"
      AND ud."assigned_at" <= ha."created_at"
      AND (ud."removed_at" IS NULL OR ud."removed_at" > ha."created_at")
    ORDER BY ud."assigned_at" DESC, ud."user_device_id" DESC
    LIMIT 1
)
WHERE ha."device_id" IS NULL
  AND EXISTS (
      SELECT 1 FROM "user_devices" ud
      WHERE ud."user_id" = ha."user_id"
      AND ud."assigned_at" <= ha."created_at"
      AND (ud."removed_at" IS NULL OR ud."removed_at" > ha."created_at")
  );--> statement-breakpoint

UPDATE "health_latest" hla
SET "device_id" = (
    SELECT ud."device_id"
    FROM "user_devices" ud
    WHERE ud."user_id" = hla."user_id"
      AND ud."removed_at" IS NULL
    ORDER BY ud."assigned_at" DESC, ud."user_device_id" DESC
    LIMIT 1
)
WHERE hla."device_id" IS NULL
  AND EXISTS (
      SELECT 1 FROM "user_devices" ud
      WHERE ud."user_id" = hla."user_id"
      AND ud."removed_at" IS NULL
  );--> statement-breakpoint

-- The unique indexes below encode "one open assignment per officer, one open
-- assignment per watch". Existing data may already violate that (nothing
-- enforced it), so close the stale duplicates first, keeping the newest.
UPDATE "user_devices" ud
SET "removed_at" = now()
WHERE ud."removed_at" IS NULL
  AND EXISTS (
      SELECT 1 FROM "user_devices" newer
      WHERE newer."user_id" = ud."user_id"
        AND newer."removed_at" IS NULL
        AND (newer."assigned_at", newer."user_device_id") > (ud."assigned_at", ud."user_device_id")
  );--> statement-breakpoint

UPDATE "user_devices" ud
SET "removed_at" = now()
WHERE ud."removed_at" IS NULL
  AND EXISTS (
      SELECT 1 FROM "user_devices" newer
      WHERE newer."device_id" = ud."device_id"
        AND newer."removed_at" IS NULL
        AND (newer."assigned_at", newer."user_device_id") > (ud."assigned_at", ud."user_device_id")
  );--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "health_logs_user_timestamp_idx" ON "health_logs" USING btree ("user_id","timestamp");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "health_logs_device_timestamp_idx" ON "health_logs" USING btree ("device_id","timestamp");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "health_logs_session_idx" ON "health_logs" USING btree ("session_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "user_devices_active_user_unique" ON "user_devices" USING btree ("user_id") WHERE "user_devices"."removed_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "user_devices_active_device_unique" ON "user_devices" USING btree ("device_id") WHERE "user_devices"."removed_at" is null;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "user_devices_user_assigned_idx" ON "user_devices" USING btree ("user_id","assigned_at");
