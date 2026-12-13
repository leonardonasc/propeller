CREATE TABLE "calendar_categories" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"color" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "calendar_event_categories" (
	"event_id" text NOT NULL,
	"user_id" text NOT NULL,
	"category_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "calendar_reminders" (
	"id" text PRIMARY KEY NOT NULL,
	"event_id" text NOT NULL,
	"user_id" text NOT NULL,
	"minutes_before" integer NOT NULL,
	"scheduled_at" timestamp NOT NULL,
	"delivered_at" timestamp,
	"cancelled_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "calendar_reminders_minutes_check" CHECK ("calendar_reminders"."minutes_before" in (0, 5, 10, 15, 30, 60, 1440))
);
--> statement-breakpoint
ALTER TABLE "calendar_events" ADD COLUMN "project_id" text;--> statement-breakpoint
ALTER TABLE "calendar_events" ADD COLUMN "visibility" text DEFAULT 'personal' NOT NULL;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "calendar_event_id" text;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "calendar_reminder_id" text;--> statement-breakpoint
ALTER TABLE "calendar_categories" ADD CONSTRAINT "calendar_categories_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_event_categories" ADD CONSTRAINT "calendar_event_categories_event_id_calendar_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."calendar_events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_event_categories" ADD CONSTRAINT "calendar_event_categories_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_event_categories" ADD CONSTRAINT "calendar_event_categories_category_id_calendar_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."calendar_categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_reminders" ADD CONSTRAINT "calendar_reminders_event_id_calendar_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."calendar_events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_reminders" ADD CONSTRAINT "calendar_reminders_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "calendar_categories_user_name_unique" ON "calendar_categories" USING btree ("user_id",lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "calendar_event_categories_event_user_unique" ON "calendar_event_categories" USING btree ("event_id","user_id");--> statement-breakpoint
CREATE INDEX "calendar_event_categories_user_idx" ON "calendar_event_categories" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "calendar_reminders_event_user_unique" ON "calendar_reminders" USING btree ("event_id","user_id");--> statement-breakpoint
CREATE INDEX "calendar_reminders_due_idx" ON "calendar_reminders" USING btree ("scheduled_at","delivered_at","cancelled_at");--> statement-breakpoint
ALTER TABLE "calendar_events" ADD CONSTRAINT "calendar_events_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_calendar_event_id_calendar_events_id_fk" FOREIGN KEY ("calendar_event_id") REFERENCES "public"."calendar_events"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_calendar_reminder_id_calendar_reminders_id_fk" FOREIGN KEY ("calendar_reminder_id") REFERENCES "public"."calendar_reminders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "calendar_events_project_starts_idx" ON "calendar_events" USING btree ("project_id","starts_at");--> statement-breakpoint
CREATE UNIQUE INDEX "notifications_calendar_reminder_unique" ON "notifications" USING btree ("calendar_reminder_id") WHERE "notifications"."calendar_reminder_id" is not null;--> statement-breakpoint
ALTER TABLE "calendar_events" ADD CONSTRAINT "calendar_events_visibility_check" CHECK (("calendar_events"."visibility" = 'personal' and "calendar_events"."project_id" is null) or ("calendar_events"."visibility" = 'shared' and "calendar_events"."project_id" is not null));