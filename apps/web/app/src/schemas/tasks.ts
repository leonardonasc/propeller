import { z } from 'zod';
import { projectLabelSchema } from './project-labels';

export type TaskPlan = 'free' | 'premium';

export function getTaskDescriptionLimit(plan: TaskPlan): number {
    return plan === 'premium' ? 10000 : 2000;
}

export function createTaskSchemaForPlan(plan: TaskPlan) {
    const descriptionLimit = getTaskDescriptionLimit(plan);

    return z.object({
        title: z.string().min(1, { message: 'O título da tarefa é obrigatório' })
            .max(500, { message: 'O título da tarefa deve ter no máximo 500 caracteres' }),
        description: z.string()
            .max(descriptionLimit, {
                message: `A descrição da tarefa deve ter no máximo ${descriptionLimit} caracteres`,
            })
            .nullable()
            .optional(),
        position: z.number().int().nonnegative().optional(),
        status: z.string().min(1, { message: 'Selecione uma coluna para a tarefa' }),
        priority: z.enum(['low', 'medium', 'high'], { message: 'A prioridade da tarefa deve ser "low", "medium" ou "high"' }),
        dueDate: z.date().optional().nullable().default(new Date()),
        projectId: z.string(),
    });
}

export function updateTaskSchemaForPlan(plan: TaskPlan) {
    return createTaskSchemaForPlan(plan).partial().extend({
        expectedUpdatedAt: z.string().optional(),
        assignedUserIds: z.array(z.string()).optional(),
        completedAt: z.coerce.date().nullable().optional(),
    });
}

export const createTaskSchema = createTaskSchemaForPlan('premium');
export const updateTaskSchema = updateTaskSchemaForPlan('premium');

export const taskSchema = z.object({
    id: z.string(),
    title: z.string(),
    description: z.string().nullable(),
    position: z.number(),
    status: z.string(),
    priority: z.enum(['low', 'medium', 'high']),
    dueDate: z.coerce.date().nullable(),
    archivedAt: z.coerce.date().nullable(),
    completedAt: z.coerce.date().nullable(),
    projectId: z.string(),
    labels: z.array(projectLabelSchema).default([]),
    assignees: z.array(z.object({ id: z.string(), name: z.string(), image: z.string().nullable() })).default([]),
    createdAt: z.coerce.date(),
    updatedAt: z.coerce.date(),
});

export const taskCommentSchema = z.object({
    id: z.string(), taskId: z.string(), userId: z.string(), content: z.string(),
    createdAt: z.coerce.date(),
    author: z.object({ id: z.string(), name: z.string(), image: z.string().nullable() }).nullable().optional(),
});

export const taskActivitySchema = z.object({
    id: z.string(),
    taskId: z.string(),
    userId: z.string(),
    action: z.enum(['created', 'updated']),
    changes: z.array(z.object({
        field: z.enum(['title', 'description', 'priority', 'dueDate', 'status']),
        oldValue: z.string().nullable(),
        newValue: z.string().nullable(),
    })),
    createdAt: z.coerce.date(),
    author: z.object({ id: z.string(), name: z.string(), image: z.string().nullable() }).nullable().optional(),
});

export const tasksSchema = z.array(taskSchema);

export const bulkTaskCompletionSchema = z.object({
    completedAt: z.coerce.date(),
    tasks: z.array(z.object({
        id: z.string(),
        previousStatus: z.string(),
        previousPosition: z.number().int().nonnegative(),
        completedPosition: z.number().int().nonnegative(),
    })),
});


export type TaskComment = z.infer<typeof taskCommentSchema>;
export type TaskActivity = z.infer<typeof taskActivitySchema>;
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type Task = z.infer<typeof taskSchema>;
export type BulkTaskCompletion = z.infer<typeof bulkTaskCompletionSchema>;
