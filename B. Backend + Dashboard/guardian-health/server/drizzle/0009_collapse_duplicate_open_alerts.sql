-- Collapse historic per-cause alert pile-ups.
--
-- The ingest path used to re-raise an alert for the same officer and cause
-- every 30 seconds for as long as the vital stayed out of range, so a single
-- sustained breach left a column of identical unresolved rows — eleven
-- "SpO2 below threshold" cards for one constable, each needing its own resolve.
-- Ingest now keeps one open alert per officer per cause until it is resolved;
-- this closes the backlog that rule was never applied to, keeping the most
-- recent row of each group as the live one.

UPDATE "health_alerts" ha
SET "resolved_at" = now(),
    "resolution_note" = 'Auto-closed by migration 0009: superseded by a newer open alert for the same officer and cause.'
WHERE ha."resolved_at" IS NULL
  AND EXISTS (
      SELECT 1 FROM "health_alerts" newer
      WHERE newer."user_id" = ha."user_id"
        AND newer."alert_type" = ha."alert_type"
        AND newer."resolved_at" IS NULL
        AND (newer."created_at", newer."alert_id") > (ha."created_at", ha."alert_id")
  );--> statement-breakpoint

-- Same shape of duplication on the area-level feed: identical message, same
-- place, still open.
UPDATE "incident_alerts" ia
SET "resolved_at" = now(),
    "resolution_note" = 'Auto-closed by migration 0009: superseded by a newer open alert with the same message.'
WHERE ia."resolved_at" IS NULL
  AND EXISTS (
      SELECT 1 FROM "incident_alerts" newer
      WHERE newer."message" = ia."message"
        AND newer."district_id" IS NOT DISTINCT FROM ia."district_id"
        AND newer."subdistrict_id" IS NOT DISTINCT FROM ia."subdistrict_id"
        AND newer."resolved_at" IS NULL
        AND (newer."created_at", newer."incident_alert_id") > (ia."created_at", ia."incident_alert_id")
  );--> statement-breakpoint

-- Enforce the new rule in the database, not just in application code: one open
-- alert per officer per cause, so a concurrent ingest cannot race past the
-- service-level check and reintroduce the pile-up.
CREATE UNIQUE INDEX IF NOT EXISTS "health_alerts_one_open_per_cause"
    ON "health_alerts" USING btree ("user_id","alert_type")
    WHERE "health_alerts"."resolved_at" is null;
