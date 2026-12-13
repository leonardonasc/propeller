import { relations } from 'drizzle-orm';
import { sql } from 'drizzle-orm';
import {
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { user } from './auth.js';
import { projectInvitations } from './project-members.js';
import { calendarEvents, calendarReminders } from './calendar.js';

export const notifications = pgTable(
  'notifications',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    invitationId: text('invitation_id').references(
      () => projectInvitations.id,
      { onDelete: 'cascade' },
    ),
    calendarEventId: text('calendar_event_id').references(
      () => calendarEvents.id,
      { onDelete: 'set null' },
    ),
    calendarReminderId: text('calendar_reminder_id').references(
      () => calendarReminders.id,
      { onDelete: 'set null' },
    ),
    title: text('title').notNull(),
    message: text('message').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    readAt: timestamp('read_at'),
  },
  (table) => [
    index('notifications_user_created_idx').on(table.userId, table.createdAt),
    uniqueIndex('notifications_calendar_reminder_unique')
      .on(table.calendarReminderId)
      .where(sql`${table.calendarReminderId} is not null`),
  ],
);

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(user, { fields: [notifications.userId], references: [user.id] }),
  invitation: one(projectInvitations, {
    fields: [notifications.invitationId],
    references: [projectInvitations.id],
  }),
}));
