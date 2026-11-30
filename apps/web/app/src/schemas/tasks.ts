import { z } from 'zod';

export const createTaskSchema = z.object({
    title: z.string().min(1, { message: 'O título da tarefa é obrigatório' })
        .max(50, { message: 'O título da tarefa deve ter no máximo 50 caracteres' }),
    description: z.string()
        .max(200, { message: 'A descrição da tarefa deve ter no máximo 200 caracteres' })
        .nullable()
        .optional(),
    position: z.number().int().nonnegative().optional(),
    status: z.string().min(1, { message: 'Selecione uma coluna para a tarefa' }),
    priority: z.enum(['low', 'medium', 'high'], { message: 'A prioridade da tarefa deve ser "low", "medium" ou "high"' }),
    dueDate: z.date().optional().nullable().default(new Date()),
    projectId: z.string(),
});

export const updateTaskSchema = createTaskSchema.partial();

export const taskSchema = z.object({
    id: z.string(),
    title: z.string(),
    description: z.string().nullable(),
    position: z.number(),
    status: z.string(),
    priority: z.enum(['low', 'medium', 'high']),
    dueDate: z.coerce.date().nullable(),
    projectId: z.string(),
    createdAt: z.coerce.date(),
    updatedAt: z.coerce.date(),
});

export const taskCommentSchema = z.object({
    id: z.string(), taskId: z.string(), userId: z.string(), content: z.string(),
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
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type Task = z.infer<typeof taskSchema>;
export type BulkTaskCompletion = z.infer<typeof bulkTaskCompletionSchema>;
