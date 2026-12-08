ALTER TABLE "personnel" ADD COLUMN "dob" varchar(64);--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "address" text;--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "emergency_contact" varchar(24);--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "emergency_contact_2" varchar(24);--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "has_high_bp" boolean DEFAULT false;--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "has_diabetes" boolean DEFAULT false;--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "other_disease" text;--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "gender" varchar(16);--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "email" varchar(320);--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "phone" varchar(24);--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "height" integer;--> statement-breakpoint
ALTER TABLE "personnel" ADD COLUMN "weight" integer;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "dob" varchar(64);--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "address" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "emergency_contact_2" varchar(24);--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "has_high_bp" boolean DEFAULT false;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "has_diabetes" boolean DEFAULT false;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "other_disease" text;