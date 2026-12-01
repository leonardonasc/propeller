import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export type ProjectColumnOptionKind = 'icon' | 'color';

export const projectColumnOptions = pgTable(
  'project_column_options',
  {
    id: text('id').primaryKey(),
    kind: text('kind', { enum: ['icon', 'color'] })
      .$type<ProjectColumnOptionKind>()
      .notNull(),
    label: text('label').notNull(),
    value: text('value').notNull(),
    enabled: boolean('enabled').notNull().default(true),
    position: integer('position').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('project_column_options_kind_value_unique').on(
      table.kind,
      table.value,
    ),
    index('project_column_options_kind_enabled_position_idx').on(
      table.kind,
      table.enabled,
      table.position,
    ),
  ],
);
