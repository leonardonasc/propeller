import type { WebSocket } from "ws";
import {
    joinNotificationRoom,
    joinProjectRoom,
    leaveNotificationRoom,
    leaveProjectRoom,
    publishProjectChange,
} from "./server-hub";
import { getAuthenticatedUserId } from "./server-auth";

function sendError(socket: WebSocket, message: string, projectId?: string) {
    if (socket.readyState === 1) {
        socket.send(JSON.stringify({ type: "error", message, ...(projectId ? { projectId } : {}) }));
    }
}

export async function attachRealtimeConnection(socket: WebSocket, cookie: string, userId: string) {
    const joinedProjects = new Set<string>();

    socket.on("message", async (data) => {
        try {
            const rawMessage = data.toString();
            if (rawMessage.length > 2048) return;
            const message = JSON.parse(rawMessage) as {
                type?: string;
                projectId?: string;
                eventId?: string;
                sourceId?: string;
                reason?: string;
                scope?: string;
            };
            if (message.type === "project.subscribe") {
                const projectId = message.projectId?.trim();
                if (!projectId || projectId.length > 128) return;
                if (joinedProjects.has(projectId)) return;
                if (joinedProjects.size >= 8) {
                    sendError(socket, "Too many project subscriptions", projectId);
                    return;
                }
                await joinProjectRoom(projectId, socket, cookie);
                joinedProjects.add(projectId);
                return;
            }
            if (message.type === "project.unsubscribe") {
                const projectId = message.projectId?.trim();
                if (!projectId || !joinedProjects.delete(projectId)) return;
                await leaveProjectRoom(projectId, socket);
                return;
            }
            if (message.type !== "project.changed" || !joinedProjects.has(message.projectId ?? "") || !message.eventId || !message.sourceId) return;
            if (!/^[\w-]{1,64}$/.test(message.eventId) || !/^[\w-]{1,64}$/.test(message.sourceId)) return;
            const scope = message.scope === "labels" || message.scope === "members" || message.scope === "comments" || message.scope === "agenda"
                ? message.scope
                : "board";
            await publishProjectChange(message.projectId!, {
                eventId: message.eventId,
                sourceId: message.sourceId,
                reason: message.reason === "membership" ? "membership" : "change",
                scope,
            });
        } catch {
            sendError(socket, "Could not publish realtime update");
        }
    });

    const leaveAll = async () => {
        await Promise.all([
            ...[...joinedProjects].map((projectId) => leaveProjectRoom(projectId, socket)),
            leaveNotificationRoom(userId, socket),
        ]);
        joinedProjects.clear();
    };
    socket.on("close", () => { void leaveAll(); });
    socket.on("error", () => { void leaveAll(); });
    try {
        await joinNotificationRoom(userId, socket);
    } catch {
        socket.close(1011, "Realtime connection failed");
    }
}
