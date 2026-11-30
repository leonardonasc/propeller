// apps/web/app/src/services/tasks.ts

import { bulkTaskCompletionSchema, taskCommentSchema, tasksSchema } from "../schemas/tasks";
import type { BulkTaskCompletion, CreateTaskInput, TaskComment, UpdateTaskInput } from "../schemas/tasks";
import { API_BASE_PATH } from "./api";

export const taskQueryKey = (projectId: string) =>
    ["projects", projectId, "tasks"] as const;

async function throwTaskRequestError(response: Response, fallback: string): Promise<never> {
    const result: unknown = await response.json();
    const message =
        typeof result === "object" &&
        result !== null &&
        "message" in result &&
        typeof result.message === "string"
            ? result.message
            : fallback;
    throw new Error(message);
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
    return bulkTaskCompletionSchema.parse(await response.json());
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

    return response.json();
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
export async function getTask(projectId: string, taskId: string) {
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

    return response.json();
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
        throw new Error("Failed to update task");
    }
    return response.json();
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

}

export async function getTaskComments(projectId: string, taskId: string): Promise<TaskComment[]> {
    const response = await fetch(`${API_BASE_PATH}/projects/${projectId}/tasks/${taskId}/comments`, { credentials: "include", cache: "no-store" });
    if (!response.ok) throw new Error("Não foi possível carregar os comentários");
    return taskCommentSchema.array().parse(await response.json());
}

export async function createTaskComment(projectId: string, taskId: string, content: string): Promise<TaskComment> {
    const response = await fetch(`${API_BASE_PATH}/projects/${projectId}/tasks/${taskId}/comments`, {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content }),
    });
    if (!response.ok) throw new Error("Não foi possível adicionar o comentário");
    return taskCommentSchema.parse(await response.json());
}

export async function updateTaskComment(projectId: string, taskId: string, commentId: string, content: string): Promise<TaskComment> {
    const response = await fetch(`${API_BASE_PATH}/projects/${projectId}/tasks/${taskId}/comments/${commentId}`, {
        method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content }),
    });
    if (!response.ok) throw new Error("Não foi possível editar o comentário");
    return taskCommentSchema.parse(await response.json());
}

export async function deleteTaskComment(projectId: string, taskId: string, commentId: string) {
    const response = await fetch(`${API_BASE_PATH}/projects/${projectId}/tasks/${taskId}/comments/${commentId}`, { method: "DELETE", credentials: "include" });
    if (!response.ok) throw new Error("Não foi possível excluir o comentário");
}
