CREATE TYPE "public"."alert_severity" AS ENUM('LOW', 'MEDIUM', 'HIGH');--> statement-breakpoint
CREATE TYPE "public"."approval_level" AS ENUM('STATION', 'SUBDISTRICT', 'DISTRICT');--> statement-breakpoint
CREATE TYPE "public"."approval_status" AS ENUM('PENDING', 'APPROVED', 'REJECTED');--> statement-breakpoint
CREATE TYPE "public"."device_connection_status" AS ENUM('online', 'offline');--> statement-breakpoint
CREATE TYPE "public"."personnel_status" AS ENUM('online', 'offline');--> statement-breakpoint
CREATE TYPE "public"."transfer_flow_status" AS ENUM('pending_district', 'pending_rural_admin', 'approved', 'denied');--> statement-breakpoint
CREATE TYPE "public"."transfer_review_status" AS ENUM('pending', 'approved', 'denied', 'not_required');--> statement-breakpoint
CREATE TYPE "public"."transfer_status" AS ENUM('PENDING', 'APPROVED', 'REJECTED');--> statement-breakpoint
CREATE TYPE "public"."ui_alert_type" AS ENUM('critical', 'warning', 'info');--> statement-breakpoint
CREATE TYPE "public"."user_status" AS ENUM('ACTIVE', 'INACTIVE', 'ARCHIVE');--> statement-breakpoint
CREATE TABLE "activity_logs" (
	"activity_id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"action_type" varchar(128) NOT NULL,
	"description" text,
	"timestamp" timestamp with time zone DEFAULT now() NOT NULL,
	"ip_address" varchar(64)
);
--> statement-breakpoint
CREATE TABLE "auth_sessions" (
	"session_id" varchar(128) PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "devices" (
	"device_id" serial PRIMARY KEY NOT NULL,
	"device_type" varchar(64) NOT NULL,
	"serial_no" varchar(128) NOT NULL,
	"connection_status" "device_connection_status" DEFAULT 'offline' NOT NULL,
	"battery" integer DEFAULT 0 NOT NULL,
	"firmware" varchar(32) DEFAULT 'v1.0.0' NOT NULL,
	"last_sync" timestamp with time zone,
	CONSTRAINT "devices_serial_no_unique" UNIQUE("serial_no")
);
--> statement-breakpoint
CREATE TABLE "districts" (
	"district_id" serial PRIMARY KEY NOT NULL,
	"state_id" integer NOT NULL,
	"name" varchar(128) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "geo_fences" (
	"fence_id" serial PRIMARY KEY NOT NULL,
	"station_id" integer NOT NULL,
	"latitude" double precision NOT NULL,
	"longitude" double precision NOT NULL,
	"radius" double precision NOT NULL
);
--> statement-breakpoint
CREATE TABLE "health_alerts" (
	"alert_id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"alert_type" varchar(64) NOT NULL,
	"severity" "alert_severity" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "health_latest" (
	"user_id" integer PRIMARY KEY NOT NULL,
	"last_updated" timestamp with time zone DEFAULT now() NOT NULL,
	"spo2" integer,
	"pulse" integer,
	"temperature" double precision,
	"latitude" double precision,
	"longitude" double precision,
	"altitude" double precision
);
--> statement-breakpoint
CREATE TABLE "health_log_archives" (
	"archive_id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"file_url" text NOT NULL,
	"start_time" timestamp with time zone NOT NULL,
	"end_time" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "health_logs" (
	"log_id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"timestamp" timestamp with time zone DEFAULT now() NOT NULL,
	"spo2" integer,
	"pulse" integer,
	"temperature" double precision,
	"latitude" double precision,
	"longitude" double precision,
	"altitude" double precision,
	"accel_x" double precision,
	"accel_y" double precision,
	"accel_z" double precision,
	"barometer" double precision
);
--> statement-breakpoint
CREATE TABLE "incident_alerts" (
	"incident_alert_id" serial PRIMARY KEY NOT NULL,
	"alert_type" "ui_alert_type" NOT NULL,
	"message" text NOT NULL,
	"district_id" integer,
	"subdistrict_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "password_reset_tokens" (
	"token_id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"token" varchar(255) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "personnel" (
	"personnel_id" varchar(64) PRIMARY KEY NOT NULL,
	"name" varchar(255) NOT NULL,
	"badge" varchar(64) NOT NULL,
	"district_id" integer NOT NULL,
	"subdistrict_id" integer NOT NULL,
	"status" "personnel_status" DEFAULT 'offline' NOT NULL,
	"heart_rate" integer DEFAULT 0 NOT NULL,
	"spo2" integer DEFAULT 0 NOT NULL,
	"temperature" integer DEFAULT 0 NOT NULL,
	"battery" integer DEFAULT 0 NOT NULL,
	"device_serial" varchar(128),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "police_stations" (
	"station_id" serial PRIMARY KEY NOT NULL,
	"subdistrict_id" integer NOT NULL,
	"name" varchar(128) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "roles" (
	"role_id" serial PRIMARY KEY NOT NULL,
	"role_name" varchar(64) NOT NULL,
	CONSTRAINT "roles_role_name_unique" UNIQUE("role_name")
);
--> statement-breakpoint
CREATE TABLE "states" (
	"state_id" serial PRIMARY KEY NOT NULL,
	"name" varchar(128) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "subdistricts" (
	"subdistrict_id" serial PRIMARY KEY NOT NULL,
	"district_id" integer NOT NULL,
	"name" varchar(128) NOT NULL,
	"dsp_id" integer
);
--> statement-breakpoint
CREATE TABLE "transfer_approvals" (
	"approval_id" serial PRIMARY KEY NOT NULL,
	"transfer_id" integer NOT NULL,
	"level" "approval_level" NOT NULL,
	"approver_id" integer NOT NULL,
	"status" "approval_status" DEFAULT 'PENDING' NOT NULL,
	"action_time" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "transfer_requests" (
	"transfer_id" serial PRIMARY KEY NOT NULL,
	"personnel_ref" varchar(64) NOT NULL,
	"officer_id" integer NOT NULL,
	"from_station_id" integer NOT NULL,
	"to_station_id" integer NOT NULL,
	"status" "transfer_status" DEFAULT 'PENDING' NOT NULL,
	"initiated_by" integer NOT NULL,
	"reason" text,
	"workflow_status" "transfer_flow_status" DEFAULT 'pending_district' NOT NULL,
	"district_approval" "transfer_review_status" DEFAULT 'pending' NOT NULL,
	"rural_admin_approval" "transfer_review_status" DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_devices" (
	"user_device_id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"device_id" integer NOT NULL,
	"assigned_at" timestamp with time zone DEFAULT now() NOT NULL,
	"removed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "user_postings" (
	"posting_id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"station_id" integer NOT NULL,
	"start_date" timestamp with time zone NOT NULL,
	"end_date" timestamp with time zone,
	"is_current" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_roles" (
	"user_id" integer NOT NULL,
	"role_id" integer NOT NULL,
	CONSTRAINT "user_roles_user_id_role_id_pk" PRIMARY KEY("user_id","role_id")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"user_id" serial PRIMARY KEY NOT NULL,
	"badge_id" varchar(64) NOT NULL,
	"name" varchar(255) NOT NULL,
	"rank" varchar(128),
	"age" integer,
	"gender" varchar(16),
	"blood_group" varchar(8),
	"height" integer,
	"weight" integer,
	"phone" varchar(24),
	"emergency_contact" varchar(24),
	"email" varchar(320),
	"password_hash" text NOT NULL,
	"status" "user_status" DEFAULT 'ACTIVE' NOT NULL,
	"created_by" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "activity_logs" ADD CONSTRAINT "activity_logs_user_id_users_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_user_id_users_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "districts" ADD CONSTRAINT "districts_state_id_states_state_id_fk" FOREIGN KEY ("state_id") REFERENCES "public"."states"("state_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "geo_fences" ADD CONSTRAINT "geo_fences_station_id_police_stations_station_id_fk" FOREIGN KEY ("station_id") REFERENCES "public"."police_stations"("station_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "health_alerts" ADD CONSTRAINT "health_alerts_user_id_users_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "health_latest" ADD CONSTRAINT "health_latest_user_id_users_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "health_log_archives" ADD CONSTRAINT "health_log_archives_user_id_users_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "health_logs" ADD CONSTRAINT "health_logs_user_id_users_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incident_alerts" ADD CONSTRAINT "incident_alerts_district_id_districts_district_id_fk" FOREIGN KEY ("district_id") REFERENCES "public"."districts"("district_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incident_alerts" ADD CONSTRAINT "incident_alerts_subdistrict_id_subdistricts_subdistrict_id_fk" FOREIGN KEY ("subdistrict_id") REFERENCES "public"."subdistricts"("subdistrict_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_user_id_users_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personnel" ADD CONSTRAINT "personnel_district_id_districts_district_id_fk" FOREIGN KEY ("district_id") REFERENCES "public"."districts"("district_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personnel" ADD CONSTRAINT "personnel_subdistrict_id_subdistricts_subdistrict_id_fk" FOREIGN KEY ("subdistrict_id") REFERENCES "public"."subdistricts"("subdistrict_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personnel" ADD CONSTRAINT "personnel_device_serial_devices_serial_no_fk" FOREIGN KEY ("device_serial") REFERENCES "public"."devices"("serial_no") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "police_stations" ADD CONSTRAINT "police_stations_subdistrict_id_subdistricts_subdistrict_id_fk" FOREIGN KEY ("subdistrict_id") REFERENCES "public"."subdistricts"("subdistrict_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subdistricts" ADD CONSTRAINT "subdistricts_district_id_districts_district_id_fk" FOREIGN KEY ("district_id") REFERENCES "public"."districts"("district_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subdistricts" ADD CONSTRAINT "subdistricts_dsp_id_users_user_id_fk" FOREIGN KEY ("dsp_id") REFERENCES "public"."users"("user_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfer_approvals" ADD CONSTRAINT "transfer_approvals_transfer_id_transfer_requests_transfer_id_fk" FOREIGN KEY ("transfer_id") REFERENCES "public"."transfer_requests"("transfer_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfer_approvals" ADD CONSTRAINT "transfer_approvals_approver_id_users_user_id_fk" FOREIGN KEY ("approver_id") REFERENCES "public"."users"("user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfer_requests" ADD CONSTRAINT "transfer_requests_personnel_ref_personnel_personnel_id_fk" FOREIGN KEY ("personnel_ref") REFERENCES "public"."personnel"("personnel_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfer_requests" ADD CONSTRAINT "transfer_requests_officer_id_users_user_id_fk" FOREIGN KEY ("officer_id") REFERENCES "public"."users"("user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfer_requests" ADD CONSTRAINT "transfer_requests_from_station_id_police_stations_station_id_fk" FOREIGN KEY ("from_station_id") REFERENCES "public"."police_stations"("station_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfer_requests" ADD CONSTRAINT "transfer_requests_to_station_id_police_stations_station_id_fk" FOREIGN KEY ("to_station_id") REFERENCES "public"."police_stations"("station_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transfer_requests" ADD CONSTRAINT "transfer_requests_initiated_by_users_user_id_fk" FOREIGN KEY ("initiated_by") REFERENCES "public"."users"("user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_devices" ADD CONSTRAINT "user_devices_user_id_users_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_devices" ADD CONSTRAINT "user_devices_device_id_devices_device_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("device_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_postings" ADD CONSTRAINT "user_postings_user_id_users_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_postings" ADD CONSTRAINT "user_postings_station_id_police_stations_station_id_fk" FOREIGN KEY ("station_id") REFERENCES "public"."police_stations"("station_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_users_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_role_id_roles_role_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("role_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_created_by_users_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("user_id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "password_reset_tokens_token_unique" ON "password_reset_tokens" USING btree ("token");--> statement-breakpoint
CREATE UNIQUE INDEX "personnel_badge_unique" ON "personnel" USING btree ("badge");--> statement-breakpoint
CREATE UNIQUE INDEX "users_badge_id_unique" ON "users" USING btree ("badge_id");--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_unique" ON "users" USING btree ("email");