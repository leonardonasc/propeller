import { sql } from 'drizzle-orm';
import {
  pgTable,
  text,
  timestamp,
  boolean,
  index,
  integer,
  uniqueIndex,
  check,
} from 'drizzle-orm/pg-core';
import { user } from './auth.js';
import { projects } from './projects.js';

export const calendarEvents = pgTable(
  'calendar_events',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    projectId: text('project_id').references(() => projects.id, {
      onDelete: 'cascade',
    }),
    visibility: text('visibility', { enum: ['personal', 'shared'] })
      .notNull()
      .default('personal'),
    title: text('title').notNull(),
    description: text('description'),
    startsAt: timestamp('starts_at').notNull(),
    endsAt: timestamp('ends_at'),
    allDay: boolean('all_day').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('calendar_events_user_starts_idx').on(table.userId, table.startsAt),
    index('calendar_events_project_starts_idx').on(
      table.projectId,
      table.startsAt,
    ),
    check(
      'calendar_events_visibility_check',
      sql`(${table.visibility} = 'personal' and ${table.projectId} is null) or (${table.visibility} = 'shared' and ${table.projectId} is not null)`,
    ),
  ],
);

export const calendarCategories = pgTable(
  'calendar_categories',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    color: text('color').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('calendar_categories_user_name_unique').on(
      table.userId,
      sql`lower(${table.name})`,
    ),
  ],
);

// Category assignments are per-user so a private label never leaks through a shared event.
export const calendarEventCategories = pgTable(
  'calendar_event_categories',
  {
    eventId: text('event_id')
      .notNull()
      .references(() => calendarEvents.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    categoryId: text('category_id')
      .notNull()
      .references(() => calendarCategories.id, { onDelete: 'cascade' }),
  },
  (table) => [
    uniqueIndex('calendar_event_categories_event_user_unique').on(
      table.eventId,
      table.userId,
    ),
    index('calendar_event_categories_user_idx').on(table.userId),
  ],
);

export const calendarReminders = pgTable(
  'calendar_reminders',
  {
    id: text('id').primaryKey(),
    eventId: text('event_id')
      .notNull()
      .references(() => calendarEvents.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    minutesBefore: integer('minutes_before').notNull(),
    scheduledAt: timestamp('scheduled_at').notNull(),
    deliveredAt: timestamp('delivered_at'),
    cancelledAt: timestamp('cancelled_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('calendar_reminders_event_user_unique').on(
      table.eventId,
      table.userId,
    ),
    index('calendar_reminders_due_idx').on(
      table.scheduledAt,
      table.deliveredAt,
      table.cancelledAt,
    ),
    check(
      'calendar_reminders_minutes_check',
      sql`${table.minutesBefore} in (0, 5, 10, 15, 30, 60, 1440)`,
    ),
  ],
);
