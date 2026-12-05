import {
  pgTable,
  text,
  timestamp,
  integer,
  index,
  jsonb,
  primaryKey,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

import { projects } from './projects.js';
import { user } from './auth.js';

export const tasks = pgTable('tasks', {
  id: text('id').primaryKey(),
  projectId: text('project_id')
    .notNull()
    .references(() => projects.id, {
      onDelete: 'cascade',
    }),
  title: text('title').notNull(),
  description: text('description'),
  position: integer('position').notNull().default(0),
  status: text('status').notNull().default('todo'),
  priority: text('priority', {
    enum: ['low', 'medium', 'high'],
  })
    .notNull()
    .default('low'),
  dueDate: timestamp('due_date'),
  archivedAt: timestamp('archived_at'),
  completedAt: timestamp('completed_at', {
    withTimezone: true,
    mode: 'date',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const tasksRelations = relations(tasks, ({ one, many }) => ({
  project: one(projects, {
    fields: [tasks.projectId],
    references: [projects.id],
  }),
  comments: many(taskComments),
  activities: many(taskActivities),
  assignees: many(taskAssignees),
}));

export const taskAssignees = pgTable(
  'task_assignees',
  {
    taskId: text('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.taskId, table.userId] }),
    index('task_assignees_user_id_idx').on(table.userId),
  ],
);

export const taskAssigneesRelations = relations(taskAssignees, ({ one }) => ({
  task: one(tasks, { fields: [taskAssignees.taskId], references: [tasks.id] }),
  user: one(user, { fields: [taskAssignees.userId], references: [user.id] }),
}));

export const taskComments = pgTable(
  'task_comments',
  {
    id: text('id').primaryKey(),
    taskId: text('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    content: text('content').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('task_comments_task_id_idx').on(table.taskId)],
);

export const taskCommentsRelations = relations(taskComments, ({ one }) => ({
  task: one(tasks, { fields: [taskComments.taskId], references: [tasks.id] }),
  author: one(user, { fields: [taskComments.userId], references: [user.id] }),
}));

export type TaskActivityChange = {
  field: 'title' | 'description' | 'priority' | 'dueDate' | 'status';
  oldValue: string | null;
  newValue: string | null;
};

export const taskActivities = pgTable(
  'task_activities',
  {
    id: text('id').primaryKey(),
    taskId: text('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    action: text('action', { enum: ['created', 'updated'] }).notNull(),
    changes: jsonb('changes')
      .$type<TaskActivityChange[]>()
      .notNull()
      .default([]),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('task_activities_task_created_idx').on(table.taskId, table.createdAt),
  ],
);

export const taskActivitiesRelations = relations(taskActivities, ({ one }) => ({
  task: one(tasks, {
    fields: [taskActivities.taskId],
    references: [tasks.id],
  }),
  author: one(user, {
    fields: [taskActivities.userId],
    references: [user.id],
  }),
}));
