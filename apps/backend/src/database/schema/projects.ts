import { pgTable, text, timestamp, jsonb, integer, boolean } from 'drizzle-orm/pg-core';
import { user } from './auth.js';
import { relations } from 'drizzle-orm';
import { tasks } from './tasks.js';
import { projectInvitations, projectMembers } from './project-members.js';

export type ProjectColumn = {
    id: string;
    name: string;
    position: number;
    isCustom: boolean;
    iconOptionId?: string;
    colorOptionId?: string;
    archivedAt?: string | null;
};

export const DEFAULT_PROJECT_COLUMNS: ProjectColumn[] = [
    { id: 'todo', name: 'A fazer', position: 0, isCustom: false, iconOptionId: 'icon-list', colorOptionId: 'color-gray' },
    { id: 'in_progress', name: 'Em andamento', position: 1, isCustom: false, iconOptionId: 'icon-clock', colorOptionId: 'color-blue' },
    { id: 'completed', name: 'Concluído', position: 2, isCustom: false, iconOptionId: 'icon-circle-check', colorOptionId: 'color-green' },
];

export const projects = pgTable('projects', {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull().references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    columns: jsonb('columns').$type<ProjectColumn[]>().notNull().default(DEFAULT_PROJECT_COLUMNS),
    position: integer('position').notNull().default(0),
    isPinned: boolean('is_pinned').notNull().default(false),
    createdAt: timestamp('created_at')
        .defaultNow()
        .notNull(),

    updatedAt: timestamp('updated_at')
        .defaultNow()
        .notNull(),
    archivedAt: timestamp('archived_at'),
    deletedAt: timestamp('deleted_at'),
});

export const projectsRelations = relations(projects, ({ one, many }) => ({
  user: one(user, {
    fields: [projects.userId],
    references: [user.id],
  }),
  tasks: many(tasks),
  members: many(projectMembers),
  invitations: many(projectInvitations),
}))
