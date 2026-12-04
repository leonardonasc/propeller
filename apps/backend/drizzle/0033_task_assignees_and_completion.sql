CREATE TABLE "task_assignees" (
  "task_id" text NOT NULL REFERENCES "tasks"("id") ON DELETE CASCADE,
  "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "created_at" timestamp DEFAULT now() NOT NULL,
  CONSTRAINT "task_assignees_task_id_user_id_pk" PRIMARY KEY("task_id", "user_id")
);
CREATE INDEX "task_assignees_user_id_idx" ON "task_assignees" ("user_id");

-- Keep completed tasks in a valid existing column. Activity history identifies
-- the source column when possible; otherwise use the first non-system column.
UPDATE "tasks" AS t
SET "status" = COALESCE(
  (
    SELECT col.value->>'id'
    FROM "projects" p
    CROSS JOIN LATERAL jsonb_array_elements(p."columns") AS col(value)
    WHERE p."id" = t."project_id"
      AND col.value->>'id' <> 'completed'
      AND col.value->>'name' = (
        SELECT change_item.value->>'oldValue'
        FROM "task_activities" a
        CROSS JOIN LATERAL jsonb_array_elements(a."changes") AS change_item(value)
        WHERE a."task_id" = t."id"
          AND change_item.value->>'field' = 'status'
          AND change_item.value->>'newValue' = 'Concluído'
        ORDER BY a."created_at" DESC
        LIMIT 1
      )
    LIMIT 1
  ),
  (
    SELECT col.value->>'id'
    FROM "projects" p
    CROSS JOIN LATERAL jsonb_array_elements(p."columns") AS col(value)
    WHERE p."id" = t."project_id" AND col.value->>'id' <> 'completed'
    ORDER BY COALESCE((col.value->>'position')::integer, 0)
    LIMIT 1
  ),
  'todo'
),
"completed_at" = COALESCE(t."completed_at", t."updated_at")
WHERE t."status" = 'completed';

UPDATE "projects" AS p
SET "columns" = COALESCE((
  SELECT jsonb_agg(col.value ORDER BY COALESCE((col.value->>'position')::integer, 0))
  FROM jsonb_array_elements(p."columns") AS col(value)
  WHERE NOT (col.value->>'id' = 'completed' AND col.value->>'isCustom' = 'false')
), '[]'::jsonb)
WHERE p."columns" @> '[{"id":"completed","isCustom":false}]'::jsonb;

ALTER TABLE "projects" ALTER COLUMN "columns" SET DEFAULT '[{"id":"todo","name":"A fazer","position":0,"isCustom":false,"iconOptionId":"icon-list","colorOptionId":"color-gray"},{"id":"in_progress","name":"Em andamento","position":1,"isCustom":false,"iconOptionId":"icon-clock","colorOptionId":"color-blue"}]'::jsonb;
