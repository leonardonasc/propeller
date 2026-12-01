CREATE TABLE "project_column_options" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"label" text NOT NULL,
	"value" text NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
INSERT INTO "project_column_options" ("id", "kind", "label", "value", "position") VALUES
	('icon-list', 'icon', 'Lista', 'list', 0),
	('icon-clock', 'icon', 'Relógio', 'clock', 1),
	('icon-circle-check', 'icon', 'Concluído', 'circle-check', 2),
	('icon-circle', 'icon', 'Círculo', 'circle', 3),
	('icon-flag', 'icon', 'Bandeira', 'flag', 4),
	('icon-layers', 'icon', 'Camadas', 'layers', 5),
	('icon-zap', 'icon', 'Raio', 'zap', 6),
	('icon-calendar', 'icon', 'Calendário', 'calendar', 7),
	('color-gray', 'color', 'Cinza', '#94a3b8', 0),
	('color-blue', 'color', 'Azul', '#3b82f6', 1),
	('color-green', 'color', 'Verde', '#22c55e', 2),
	('color-red', 'color', 'Vermelho', '#ef4444', 3),
	('color-orange', 'color', 'Laranja', '#f97316', 4),
	('color-yellow', 'color', 'Amarelo', '#eab308', 5),
	('color-purple', 'color', 'Roxo', '#a855f7', 6),
	('color-cyan', 'color', 'Ciano', '#06b6d4', 7);
--> statement-breakpoint
UPDATE "projects"
SET "columns" = (
	SELECT COALESCE(
		jsonb_agg(
			column_data.value || jsonb_build_object(
				'iconOptionId',
				COALESCE(
					column_data.value->>'iconOptionId',
					CASE column_data.value->>'id'
						WHEN 'todo' THEN 'icon-list'
						WHEN 'in_progress' THEN 'icon-clock'
						WHEN 'completed' THEN 'icon-circle-check'
						ELSE 'icon-circle'
					END
				),
				'colorOptionId',
				COALESCE(
					column_data.value->>'colorOptionId',
					CASE column_data.value->>'id'
						WHEN 'todo' THEN 'color-gray'
						WHEN 'in_progress' THEN 'color-blue'
						WHEN 'completed' THEN 'color-green'
						ELSE 'color-gray'
					END
				)
			)
			ORDER BY column_data.ordinality
		),
		'[]'::jsonb
	)
	FROM jsonb_array_elements("projects"."columns") WITH ORDINALITY AS column_data(value, ordinality)
)
WHERE jsonb_typeof("projects"."columns") = 'array';
--> statement-breakpoint
ALTER TABLE "projects" ALTER COLUMN "columns" SET DEFAULT '[{"id":"todo","name":"A fazer","position":0,"isCustom":false,"iconOptionId":"icon-list","colorOptionId":"color-gray"},{"id":"in_progress","name":"Em andamento","position":1,"isCustom":false,"iconOptionId":"icon-clock","colorOptionId":"color-blue"},{"id":"completed","name":"Concluído","position":2,"isCustom":false,"iconOptionId":"icon-circle-check","colorOptionId":"color-green"}]'::jsonb;--> statement-breakpoint
CREATE UNIQUE INDEX "project_column_options_kind_value_unique" ON "project_column_options" USING btree ("kind","value");--> statement-breakpoint
CREATE INDEX "project_column_options_kind_enabled_position_idx" ON "project_column_options" USING btree ("kind","enabled","position");