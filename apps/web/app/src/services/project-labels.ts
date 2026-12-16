import {
    createProjectLabelSchema,
    projectLabelsSchema,
    projectLabelSchema,
    updateProjectLabelSchema,
} from "../schemas/project-labels";
import type {
    CreateProjectLabelInput,
    ProjectLabel,
    UpdateProjectLabelInput,
} from "../schemas/project-labels";
import { API_BASE_PATH } from "./api";
import { notifyProjectChanged } from "../realtime/project-realtime";

export const projectLabelsQueryKey = (projectId: string, userId: string | null) =>
    ["users", userId, "projects", projectId, "labels"] as const;

async function getErrorMessage(response: Response, fallback: string) {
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

export async function getProjectLabels(projectId: string): Promise<ProjectLabel[]> {
    const response = await fetch(
        `${API_BASE_PATH}/projects/${projectId}/labels`,
        { credentials: "include", cache: "no-store" },
    );
    if (!response.ok) {
        throw new Error(await getErrorMessage(response, "Não foi possível carregar as etiquetas."));
    }
    return projectLabelsSchema.parse(await response.json());
}

export async function createProjectLabel(
    projectId: string,
    input: CreateProjectLabelInput,
): Promise<ProjectLabel> {
    const body = createProjectLabelSchema.parse(input);
    const response = await fetch(
        `${API_BASE_PATH}/projects/${projectId}/labels`,
        {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
        },
    );
    if (!response.ok) {
        throw new Error(await getErrorMessage(response, "Não foi possível criar a etiqueta."));
    }
    const label = projectLabelSchema.parse(await response.json());
    notifyProjectChanged(projectId, "change", "labels");
    return label;
}

export async function updateProjectLabel(
    projectId: string,
    labelId: string,
    input: UpdateProjectLabelInput,
): Promise<ProjectLabel> {
    const body = updateProjectLabelSchema.parse(input);
    const response = await fetch(
        `${API_BASE_PATH}/projects/${projectId}/labels/${labelId}`,
        {
            method: "PATCH",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
        },
    );
    if (!response.ok) {
        throw new Error(await getErrorMessage(response, "Não foi possível atualizar a etiqueta."));
    }
    const label = projectLabelSchema.parse(await response.json());
    notifyProjectChanged(projectId, "change", "labels");
    return label;
}

export async function deleteProjectLabel(
    projectId: string,
    labelId: string,
): Promise<void> {
    const response = await fetch(
        `${API_BASE_PATH}/projects/${projectId}/labels/${labelId}`,
        { method: "DELETE", credentials: "include" },
    );
    if (!response.ok) {
        throw new Error(await getErrorMessage(response, "Não foi possível excluir a etiqueta."));
    }
    notifyProjectChanged(projectId, "change", "labels");
}
