-- Rename DISTRICT_ADMIN -> DIVISION_HEAD and add the TRAFFIC / LCB / SOG roles.
-- Renaming the existing row keeps every user_roles reference intact, so no user
-- loses their role assignment. Guarded so re-running is a no-op.
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM "roles" WHERE "role_name" = 'DISTRICT_ADMIN')
       AND NOT EXISTS (SELECT 1 FROM "roles" WHERE "role_name" = 'DIVISION_HEAD') THEN
        UPDATE "roles" SET "role_name" = 'DIVISION_HEAD' WHERE "role_name" = 'DISTRICT_ADMIN';
    END IF;
END $$;--> statement-breakpoint
-- `rank` is a free-text display label that defaulted to the role name on create.
UPDATE "users" SET "rank" = 'DIVISION_HEAD' WHERE "rank" = 'DISTRICT_ADMIN';--> statement-breakpoint
INSERT INTO "roles" ("role_name") VALUES ('TRAFFIC'), ('LCB'), ('SOG')
    ON CONFLICT ("role_name") DO NOTHING;
