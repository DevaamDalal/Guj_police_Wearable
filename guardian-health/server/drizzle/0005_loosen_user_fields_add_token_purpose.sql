-- Invited accounts: an admin now creates a user from an email address alone, so
-- badge_id / name / password_hash are filled in later by the officer. Widening
-- these columns to NULL is purely additive and cannot lose data.
DO $$ BEGIN
    CREATE TYPE "public"."token_purpose" AS ENUM('PASSWORD_RESET', 'INVITE');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
ALTER TYPE "public"."user_status" ADD VALUE IF NOT EXISTS 'PENDING';--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "badge_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "name" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "password_reset_tokens" ADD COLUMN IF NOT EXISTS "purpose" "public"."token_purpose" DEFAULT 'PASSWORD_RESET' NOT NULL;
