ALTER TABLE "personnel" ADD COLUMN "karmyogi_id" varchar(8);--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "karmyogi_id" varchar(8);--> statement-breakpoint
CREATE UNIQUE INDEX "personnel_karmyogi_unique" ON "personnel" USING btree ("karmyogi_id");--> statement-breakpoint
CREATE UNIQUE INDEX "users_karmyogi_id_unique" ON "users" USING btree ("karmyogi_id");