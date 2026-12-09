import {
    projectInvitationResponseSchema,
    projectInvitationSchema,
    projectMembersSchema,
} from "../schemas/project-members";
import type { ProjectInvitation } from "../schemas/project-members";
import { API_BASE_PATH } from "./api";
import { notifyProjectChanged } from "../realtime/project-realtime";

async function responseError(response: Response, fallback: string) {
    const body: unknown = await response.json();
    if (
        typeof body === "object" &&
        body !== null &&
        "message" in body &&
        typeof body.message === "string"
    ) {
        return body.message;
    }
    return fallback;
}

export async function getProjectMembers(projectId: string) {
    const response = await fetch(`${API_BASE_PATH}/projects/${projectId}/members`, {
        credentials: "include",
        cache: "no-store",
    });
    if (!response.ok) {
        throw new Error(await responseError(response, "Não foi possível carregar os membros."));
    }
    return projectMembersSchema.parse(await response.json());
}

export async function inviteProjectMember(projectId: string, email: string) {
    const response = await fetch(`${API_BASE_PATH}/projects/${projectId}/invitations`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
    });
    if (!response.ok) {
        throw new Error(await responseError(response, "Não foi possível enviar o convite."));
    }
    notifyProjectChanged(projectId, "change", "members");
    return projectMembersSchema.shape.invitations.element.parse(await response.json());
}

export async function removeProjectMember(projectId: string, memberId: string) {
    const response = await fetch(`${API_BASE_PATH}/projects/${projectId}/members/${memberId}`, {
        method: "DELETE",
        credentials: "include",
    });
    if (!response.ok) {
        throw new Error(await responseError(response, "Não foi possível remover o membro."));
    }
    notifyProjectChanged(projectId, "membership", "members");
    return response.json() as Promise<{ success: boolean }>;
}

export async function getProjectInvitation(invitationId: string): Promise<ProjectInvitation> {
    const response = await fetch(
        `${API_BASE_PATH}/projects/invitations/${invitationId}`,
        { credentials: "include", cache: "no-store" },
    );
    if (!response.ok) {
        throw new Error(await responseError(response, "Não foi possível carregar o convite."));
    }
    return projectInvitationSchema.parse(await response.json());
}

export async function respondToProjectInvitation(
    invitationId: string,
    response: "accepted" | "declined",
) {
    const result = await fetch(
        `${API_BASE_PATH}/projects/invitations/${invitationId}/respond`,
        {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ response }),
        },
    );
    if (!result.ok) {
        throw new Error(await responseError(result, "Não foi possível responder ao convite."));
    }
    return projectInvitationResponseSchema.parse(await result.json());
}
