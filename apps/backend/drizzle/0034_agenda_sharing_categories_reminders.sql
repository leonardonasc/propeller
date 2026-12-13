ALTER TABLE "calendar_events"
  ADD COLUMN "project_id" text REFERENCES "projects"("id") ON DELETE CASCADE,
  ADD COLUMN "visibility" text NOT NULL DEFAULT 'personal';

ALTER TABLE "calendar_events"
  ADD CONSTRAINT "calendar_events_visibility_check"
  CHECK (("visibility" = 'personal' AND "project_id" IS NULL) OR ("visibility" = 'shared' AND "project_id" IS NOT NULL));

CREATE INDEX "calendar_events_project_starts_idx" ON "calendar_events" USING btree ("project_id", "starts_at");

CREATE TABLE "calendar_categories" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "name" text NOT NULL,
  "color" text NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX "calendar_categories_user_name_unique" ON "calendar_categories" USING btree ("user_id", lower("name"));

CREATE TABLE "calendar_event_categories" (
  "event_id" text NOT NULL REFERENCES "calendar_events"("id") ON DELETE CASCADE,
  "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "category_id" text NOT NULL REFERENCES "calendar_categories"("id") ON DELETE CASCADE
);
CREATE UNIQUE INDEX "calendar_event_categories_event_user_unique" ON "calendar_event_categories" USING btree ("event_id", "user_id");
CREATE INDEX "calendar_event_categories_user_idx" ON "calendar_event_categories" USING btree ("user_id");

CREATE TABLE "calendar_reminders" (
  "id" text PRIMARY KEY NOT NULL,
  "event_id" text NOT NULL REFERENCES "calendar_events"("id") ON DELETE CASCADE,
  "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "minutes_before" integer NOT NULL,
  "scheduled_at" timestamp NOT NULL,
  "delivered_at" timestamp,
  "cancelled_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL,
  CONSTRAINT "calendar_reminders_minutes_check" CHECK ("minutes_before" IN (0, 5, 10, 15, 30, 60, 1440))
);
CREATE UNIQUE INDEX "calendar_reminders_event_user_unique" ON "calendar_reminders" USING btree ("event_id", "user_id");
CREATE INDEX "calendar_reminders_due_idx" ON "calendar_reminders" USING btree ("scheduled_at", "delivered_at", "cancelled_at");

ALTER TABLE "notifications"
  ADD COLUMN "calendar_event_id" text REFERENCES "calendar_events"("id") ON DELETE SET NULL,
  ADD COLUMN "calendar_reminder_id" text REFERENCES "calendar_reminders"("id") ON DELETE SET NULL;
CREATE UNIQUE INDEX "notifications_calendar_reminder_unique" ON "notifications" USING btree ("calendar_reminder_id") WHERE "calendar_reminder_id" IS NOT NULL;
