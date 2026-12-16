// apps/web/app/src/services/tasks.ts

import { z } from "zod";
import { bulkTaskCompletionSchema, taskActivitySchema, taskCommentSchema, tasksSchema, taskSchema } from "../schemas/tasks";
import type { BulkTaskCompletion, CreateTaskInput, Task, TaskActivity, TaskComment, UpdateTaskInput } from "../schemas/tasks";
import { projectLabelsSchema } from "../schemas/project-labels";
import type { ProjectLabel } from "../schemas/project-labels";
import { API_BASE_PATH } from "./api";
import { notifyProjectChanged } from "../realtime/project-realtime";

export const taskQueryKey = (projectId: string, userId: string | null) =>
    ["users", userId, "projects", projectId, "tasks"] as const;

export const taskTimelineQueryPrefix = (projectId: string, userId: string | null) =>
    ["users", userId, "projects", projectId, "task-timeline"] as const;

export const taskCommentsQueryKey = (projectId: string, taskId: string, userId: string | null) =>
    [...taskTimelineQueryPrefix(projectId, userId), taskId, "comments"] as const;

export const taskActivitiesQueryKey = (projectId: string, taskId: string, userId: string | null) =>
    [...taskTimelineQueryPrefix(projectId, userId), taskId, "activities"] as const;

export class TaskConflictError extends Error {}

async function getTaskRequestErrorMessage(response: Response, fallback: string): Promise<string> {
    const result: unknown = await response.json();
    return (
        typeof result === "object" &&
        result !== null &&
        "message" in result &&
        typeof result.message === "string"
            ? result.message
            : fallback
    );
}

async function throwTaskRequestError(response: Response, fallback: string): Promise<never> {
    throw new Error(await getTaskRequestErrorMessage(response, fallback));
}

export async function completeAllTasks(
    projectId: string,
    columnId: string,
): Promise<BulkTaskCompletion> {
    const response = await fetch(
        `${API_BASE_PATH}/projects/${projectId}/tasks/complete-all?columnId=${encodeURIComponent(columnId)}`,
        {
            method: "POST",
            credentials: "include",
        },
    );
    if (!response.ok) {
        return throwTaskRequestError(response, "Não foi possível concluir as tarefas.");
    }
    const result = bulkTaskCompletionSchema.parse(await response.json());
    notifyProjectChanged(projectId);
    return result;
}

export async function undoCompleteAllTasks(
    projectId: string,
    completion: BulkTaskCompletion,
): Promise<void> {
    const response = await fetch(
        `${API_BASE_PATH}/projects/${projectId}/tasks/complete-all/undo`,
        {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                completedAt: completion.completedAt.toISOString(),
                tasks: completion.tasks.map(({ id, previousStatus, previousPosition }) => ({
                    id,
                    previousStatus,
                    previousPosition,
                })),
            }),
        },
    );
    if (!response.ok) {
        return throwTaskRequestError(response, "Não foi possível desfazer a conclusão.");
    }
    notifyProjectChanged(projectId);
}

export async function createTask(projectId: string, data: CreateTaskInput) {
    const response = await fetch(`${API_BASE_PATH}/projects/${projectId}/tasks`, {
        method: "POST",
        credentials: "include",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify(data),
    });

    if (!response.ok) {
        throw new Error("Failed to create task");
    }

    const task = taskSchema.parse(await response.json());
    notifyProjectChanged(projectId);
    return task;
}
export async function getTasks(projectId: string) {
    const response = await fetch(`${API_BASE_PATH}/projects/${projectId}/tasks`, {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        headers: {
            "Content-Type": "application/json",
        },
    });

    if (!response.ok) {
        throw new Error("Failed to fetch tasks");
    }

    return tasksSchema.parse(await response.json());
}
export async function getTask(projectId: string, taskId: string): Promise<Task> {
    const response = await fetch(`${API_BASE_PATH}/projects/${projectId}/tasks/${taskId}`, {
        method: "GET",
        credentials: "include",
        headers: {
            "Content-Type": "application/json",
        },
    });

    if (!response.ok) {
        throw new Error("Failed to fetch task");
    }

    return taskSchema.parse(await response.json());
}

export async function getTaskLabels(projectId: string, taskId: string): Promise<ProjectLabel[]> {
    const response = await fetch(
        `${API_BASE_PATH}/projects/${projectId}/tasks/${taskId}/labels`,
        { credentials: "include", cache: "no-store" },
    );
    if (!response.ok) {
        return throwTaskRequestError(response, "Não foi possível carregar as etiquetas da tarefa.");
    }
    return projectLabelsSchema.parse(await response.json());
}

async function changeTaskLabel(
    projectId: string,
    taskId: string,
    labelId: string,
    method: "POST" | "DELETE",
): Promise<ProjectLabel[]> {
    const response = await fetch(
        `${API_BASE_PATH}/projects/${projectId}/tasks/${taskId}/labels/${labelId}`,
        { method, credentials: "include" },
    );
    if (!response.ok) {
        return throwTaskRequestError(response, "Não foi possível atualizar as etiquetas da tarefa.");
    }
    const labels = projectLabelsSchema.parse(await response.json());
    notifyProjectChanged(projectId);
    return labels;
}

export function addTaskLabel(
    projectId: string,
    taskId: string,
    labelId: string,
): Promise<ProjectLabel[]> {
    return changeTaskLabel(projectId, taskId, labelId, "POST");
}

export function removeTaskLabel(
    projectId: string,
    taskId: string,
    labelId: string,
): Promise<ProjectLabel[]> {
    return changeTaskLabel(projectId, taskId, labelId, "DELETE");
}
export async function updateTask(
    projectId: string,
    taskId: string,
    data: UpdateTaskInput,
) {
    const response = await fetch(`${API_BASE_PATH}/projects/${projectId}/tasks/${taskId}`, {
        method: "PATCH",
        credentials: "include",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify(data),
    });

    if (!response.ok) {
        const message = await getTaskRequestErrorMessage(
            response,
            "Não foi possível atualizar a tarefa.",
        );
        if (response.status === 409) {
            throw new TaskConflictError(message);
        }
        throw new Error(message);
    }
    const payload: unknown = await response.json();
    const updatedTask = taskSchema.parse(payload);
    const responseIncludesLabels =
        typeof payload === "object" &&
        payload !== null &&
        "labels" in payload &&
        Array.isArray(payload.labels);

    notifyProjectChanged(projectId);

    if (!responseIncludesLabels) {
        return {
            ...updatedTask,
            labels: await getTaskLabels(projectId, taskId),
        };
    }

    return updatedTask;
}

export async function setTaskArchived(
    projectId: string,
    taskId: string,
    archived: boolean,
    targetColumnId?: string,
): Promise<Task> {
    const response = await fetch(
        `${API_BASE_PATH}/projects/${projectId}/tasks/${taskId}/archive`,
        {
            method: "PATCH",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ archived, ...(targetColumnId ? { targetColumnId } : {}) }),
        },
    );
    if (!response.ok) {
        return throwTaskRequestError(
            response,
            archived
                ? "Não foi possível arquivar a tarefa."
                : "Não foi possível restaurar a tarefa.",
        );
    }
    const task = taskSchema.parse(await response.json());
    notifyProjectChanged(projectId);
    return task;
}

export async function archiveTasksInColumn(
    projectId: string,
    columnId: string,
): Promise<{ count: number; taskIds: string[] }> {
    const response = await fetch(`${API_BASE_PATH}/projects/${projectId}/tasks/archive-column`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ columnId }),
    });
    if (!response.ok) {
        return throwTaskRequestError(response, "NÃ£o foi possÃ­vel arquivar as tarefas da coluna.");
    }
    const result = z.object({ count: z.number().int().nonnegative(), taskIds: z.array(z.string()) }).parse(await response.json());
    notifyProjectChanged(projectId);
    return result;
}

export async function deleteTask(projectId: string, taskId: string) {
    const response = await fetch(`${API_BASE_PATH}/projects/${projectId}/tasks/${taskId}`, {
        method: "DELETE",
        credentials: "include",
        headers: {
            "Content-Type": "application/json",
        },
    });

    if (!response.ok) {
        throw new Error("Failed to delete task");
    }
    notifyProjectChanged(projectId);

}

export async function getTaskComments(projectId: string, taskId: string): Promise<TaskComment[]> {
    const response = await fetch(`${API_BASE_PATH}/projects/${projectId}/tasks/${taskId}/comments`, { credentials: "include", cache: "no-store" });
    if (!response.ok) throw new Error("Não foi possível carregar os comentários");
    return taskCommentSchema.array().parse(await response.json());
}

export async function getTaskActivities(projectId: string, taskId: string): Promise<TaskActivity[]> {
    const response = await fetch(`${API_BASE_PATH}/projects/${projectId}/tasks/${taskId}/activities`, {
        credentials: "include",
        cache: "no-store",
    });
    if (!response.ok) throw new Error("Não foi possível carregar o histórico de atividades.");
    return taskActivitySchema.array().parse(await response.json());
}

export async function createTaskComment(projectId: string, taskId: string, content: string): Promise<TaskComment> {
    const response = await fetch(`${API_BASE_PATH}/projects/${projectId}/tasks/${taskId}/comments`, {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content }),
    });
    if (!response.ok) throw new Error("Não foi possível adicionar o comentário");
    const comment = taskCommentSchema.parse(await response.json());
    notifyProjectChanged(projectId, "change", "comments");
    return comment;
}

export async function updateTaskComment(projectId: string, taskId: string, commentId: string, content: string): Promise<TaskComment> {
    const response = await fetch(`${API_BASE_PATH}/projects/${projectId}/tasks/${taskId}/comments/${commentId}`, {
        method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content }),
    });
    if (!response.ok) throw new Error("Não foi possível editar o comentário");
    const comment = taskCommentSchema.parse(await response.json());
    notifyProjectChanged(projectId, "change", "comments");
    return comment;
}

export async function deleteTaskComment(projectId: string, taskId: string, commentId: string) {
    const response = await fetch(`${API_BASE_PATH}/projects/${projectId}/tasks/${taskId}/comments/${commentId}`, { method: "DELETE", credentials: "include" });
    if (response.ok) notifyProjectChanged(projectId, "change", "comments");
    if (!response.ok) throw new Error("Não foi possível excluir o comentário");
}
