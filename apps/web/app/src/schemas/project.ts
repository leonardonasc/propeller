import { z } from 'zod';
import { taskSchema } from './tasks';

export const createProjectSchema = z.object({
  name: z
    .string()
    .min(1, { message: 'O nome do projeto é obrigatório' })
    .max(20, {
      message: 'O nome do projeto deve ter no máximo 20 caracteres',
    }),

  description: z
    .string()
    .max(100, {
      message: 'A descrição do projeto deve ter no máximo 100 caracteres',
    })
    .optional(),
});

export const projectColumnSchema = z.object({
  id: z.string(),
  name: z.string(),
  position: z.number(),
  isCustom: z.boolean(),
  iconOptionId: z.string().optional(),
  colorOptionId: z.string().optional(),
  archivedAt: z.coerce.date().nullable().optional(),
});

export const updateProjectSchema = createProjectSchema.partial();

export const projectSchema = z.object({
  id: z.string(),
  userId: z.string(),
  accessRole: z.enum(['owner', 'member']).default('owner'),
  ownerPlan: z.enum(['free', 'premium']).default('free'),
  name: z.string(),
  description: z.string().nullable(),
  columns: z.array(projectColumnSchema),
  position: z.number(),
  isPinned: z.boolean().default(false),
  archivedAt: z.coerce.date().nullable(),
  tasks: z.array(taskSchema).optional(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});

export const projectsSchema = z.array(projectSchema);

export const projectDeletionSchema = z.object({
  id: z.string(),
  deletedAt: z.coerce.date(),
});


export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type ProjectColumn = z.infer<typeof projectColumnSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
export type Project = z.infer<typeof projectSchema>;
export type ProjectDeletion = z.infer<typeof projectDeletionSchema>;

export function getProjectLastActivity(project: Project): number {
  return project.tasks?.reduce(
    (latest, task) => Math.max(latest, task.updatedAt.getTime()),
    project.updatedAt.getTime(),
  ) ?? project.updatedAt.getTime();
}
