import { z } from "zod";
import {
    createProjectSchema,
    projectColumnSchema,
    projectDeletionSchema,
    projectSchema,
} from "../schemas/project";
import type { CreateProjectInput, Project, ProjectColumn, ProjectDeletion } from "../schemas/project";
import {
    projectColumnOptionsSchema,
    type ProjectColumnOption,
} from "../schemas/project-column-options";
import { API_BASE_PATH } from "./api";
import { notifyProjectChanged } from "../realtime/project-realtime";

export async function getProject(id: string): Promise<Project> {
    const response = await fetch(`${API_BASE_PATH}/projects/${id}`, {
        credentials: "include",
        cache: "no-store",
    });
    if (!response.ok) throw new Error("N\u00e3o foi poss\u00edvel atualizar o projeto.");
    return projectSchema.parse(await response.json());
}

export async function createProject(data: CreateProjectInput) {
    const body = createProjectSchema.parse(data);

    const response = await fetch(`${API_BASE_PATH}/projects`, {
        method: "POST",
        credentials: "include",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
    });

    if (!response.ok) {
        const error: unknown = await response.json();
        const message =
            typeof error === "object" &&
            error !== null &&
            "message" in error &&
            typeof error.message === "string"
                ? error.message
                : "Não foi possível criar o projeto";
        throw new Error(message);
    }

    const result: unknown = await response.json();

    return projectSchema.parse(result);
}

export async function createProjectColumn(
    projectId: string,
    column: { name: string; iconOptionId?: string | null; colorOptionId: string },
): Promise<ProjectColumn> {
    const response = await fetch(`${API_BASE_PATH}/projects/${projectId}/columns`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(column),
    });

    if (!response.ok) {
        const error: unknown = await response.json();
        const message =
            typeof error === "object" &&
            error !== null &&
            "message" in error &&
            typeof error.message === "string"
                ? error.message
                : "Não foi possível adicionar a coluna";
        throw new Error(message);
    }

    const result = projectColumnSchema.parse(await response.json());
    notifyProjectChanged(projectId);
    return result;
}

export async function renameProjectColumn(
    projectId: string,
    columnId: string,
    column: { name: string; iconOptionId?: string | null; colorOptionId: string },
): Promise<ProjectColumn> {
    const response = await fetch(
        `${API_BASE_PATH}/projects/${projectId}/columns/${columnId}`,
        {
            method: "PATCH",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(column),
        },
    );

    if (!response.ok) {
        const error: unknown = await response.json();
        const message =
            typeof error === "object" &&
            error !== null &&
            "message" in error &&
            typeof error.message === "string"
                ? error.message
                : "Não foi possível renomear a coluna";
        throw new Error(message);
    }

    const result = projectColumnSchema.parse(await response.json());
    notifyProjectChanged(projectId);
    return result;
}

export async function setProjectColumnArchived(
    projectId: string,
    columnId: string,
    archived: boolean,
): Promise<ProjectColumn> {
    const response = await fetch(
        `${API_BASE_PATH}/projects/${projectId}/columns/${columnId}/archive`,
        {
            method: "PATCH",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ archived }),
        },
    );

    if (!response.ok) {
        const error: unknown = await response.json();
        const message =
            typeof error === "object" &&
            error !== null &&
            "message" in error &&
            typeof error.message === "string"
                ? error.message
                : archived
                  ? "Não foi possível arquivar a coluna"
                  : "Não foi possível restaurar a coluna";
        throw new Error(message);
    }

    const result = projectColumnSchema.parse(await response.json());
    notifyProjectChanged(projectId);
    return result;
}

export async function deleteProjectColumn(
    projectId: string,
    columnId: string,
    options: { strategy?: "move" | "archive"; targetColumnId?: string; expectedTaskCount: number },
): Promise<{ columns: ProjectColumn[]; affectedTaskCount: number; taskChanges: { id: string; status: string; position: number; archivedAt: Date | null; updatedAt: Date }[] }> {
    const response = await fetch(
        `${API_BASE_PATH}/projects/${projectId}/columns/${columnId}`,
        {
            method: "DELETE",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(options),
        },
    );

    if (!response.ok) {
        const error: unknown = await response.json();
        const message =
            typeof error === "object" &&
            error !== null &&
            "message" in error &&
            typeof error.message === "string"
                ? error.message
                : "Não foi possível excluir a coluna";
        throw new Error(message);
    }

    const result = z.object({
        columns: projectColumnSchema.array(),
        affectedTaskCount: z.number().int().nonnegative(),
        taskChanges: z.array(z.object({
            id: z.string(),
            status: z.string(),
            position: z.number().int(),
            archivedAt: z.coerce.date().nullable(),
            updatedAt: z.coerce.date(),
        })),
    }).parse(await response.json());
    notifyProjectChanged(projectId);
    return result;
}

export async function getProjectColumnOptions(): Promise<ProjectColumnOption[]> {
    const response = await fetch(`${API_BASE_PATH}/projects/column-options`, {
        credentials: "include",
        cache: "no-store",
    });
    if (!response.ok) {
        throw new Error("Não foi possível carregar as opções das colunas.");
    }
    return projectColumnOptionsSchema.parse(await response.json());
}

export async function reorderProjectColumns(
    projectId: string,
    ids: string[],
): Promise<ProjectColumn[]> {
    const response = await fetch(
        `${API_BASE_PATH}/projects/${projectId}/columns/order`,
        {
            method: "PATCH",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ids }),
        },
    );

    if (!response.ok) {
        const error: unknown = await response.json();
        const message =
            typeof error === "object" &&
            error !== null &&
            "message" in error &&
            typeof error.message === "string"
                ? error.message
                : "Não foi possível reordenar as colunas";
        throw new Error(message);
    }

    const result = projectColumnSchema.array().parse(await response.json());
    notifyProjectChanged(projectId);
    return result;
}

export async function updateProject(id: string, data: Partial<CreateProjectInput>) {
    const response = await fetch(`${API_BASE_PATH}/projects/${id}`, {
        method: "PATCH",
        credentials: "include",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify(data),
    });

    if (!response.ok) {
        throw new Error("Não foi possível atualizar o projeto");
    }

    const result: unknown = await response.json();

    const project = projectSchema.parse(result);
    notifyProjectChanged(id);
    return project;
}

export async function deleteProject(id: string): Promise<ProjectDeletion> {
    const response = await fetch(`${API_BASE_PATH}/projects/${id}`, {
        method: "DELETE",
        credentials: "include",
    });

    if (!response.ok) {
        const result: unknown = await response.json();
        const message =
            typeof result === "object" &&
            result !== null &&
            "message" in result &&
            typeof result.message === "string"
                ? result.message
                : "Não foi possível excluir o projeto.";
        throw new Error(message);
    }
    return projectDeletionSchema.parse(await response.json());
}

export async function deleteProjects(
    ids: string[],
    archived?: boolean,
): Promise<ProjectDeletion[]> {
    const response = await fetch(`${API_BASE_PATH}/projects/bulk-delete`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            ids,
            ...(archived === undefined ? {} : { archived }),
        }),
    });

    if (!response.ok) {
        const result: unknown = await response.json();
        const message =
            typeof result === "object" &&
            result !== null &&
            "message" in result &&
            typeof result.message === "string"
                ? result.message
                : "Não foi possível excluir os projetos.";
        throw new Error(message);
    }

    return projectDeletionSchema.array().parse(await response.json());
}

export async function restoreProjects(projects: ProjectDeletion[]) {
    const response = await fetch(`${API_BASE_PATH}/projects/restore`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            projects: projects.map(({ id, deletedAt }) => ({
                id,
                deletedAt: deletedAt.toISOString(),
            })),
        }),
    });

    if (!response.ok) {
        const result: unknown = await response.json();
        const message =
            typeof result === "object" &&
            result !== null &&
            "message" in result &&
            typeof result.message === "string"
                ? result.message
                : "Não foi possível restaurar os projetos.";
        throw new Error(message);
    }
}

export async function setProjectsArchived(
    ids: string[],
    sourceArchived: boolean | undefined,
    archived: boolean,
) {
    const response = await fetch(`${API_BASE_PATH}/projects/bulk-archive`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            ids,
            ...(sourceArchived === undefined ? {} : { sourceArchived }),
            archived,
        }),
    });

    if (!response.ok) {
        const result: unknown = await response.json();
        const message =
            typeof result === "object" &&
            result !== null &&
            "message" in result &&
            typeof result.message === "string"
                ? result.message
                : "Não foi possível atualizar os projetos.";
        throw new Error(message);
    }
}

export async function setProjectArchived(id: string, archived: boolean) {
    const response = await fetch(`${API_BASE_PATH}/projects/${id}`, { method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ archivedAt: archived ? new Date().toISOString() : null }) });
    if (!response.ok) {
        const result: unknown = await response.json();
        const message =
            typeof result === "object" &&
            result !== null &&
            "message" in result &&
            typeof result.message === "string"
                ? result.message
                : "Não foi possível atualizar o arquivamento do projeto.";
        throw new Error(message);
    }
}

export async function setProjectPinned(id: string, isPinned: boolean) {
    const response = await fetch(`${API_BASE_PATH}/projects/${id}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPinned }),
    });
    if (!response.ok) {
        const result: unknown = await response.json();
        const message =
            typeof result === "object" &&
            result !== null &&
            "message" in result &&
            typeof result.message === "string"
                ? result.message
                : "Não foi possível fixar o projeto.";
        throw new Error(message);
    }
    return projectSchema.parse(await response.json());
}

export async function reorderProjects(ids: string[], archived: boolean) {
    const response = await fetch(`${API_BASE_PATH}/projects/order`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids, archived }),
    });

    if (!response.ok) {
        const result: unknown = await response.json();
        const message =
            typeof result === "object" &&
            result !== null &&
            "message" in result &&
            typeof result.message === "string"
                ? result.message
                : "Não foi possível salvar a ordem dos projetos.";
        throw new Error(message);
    }
}
