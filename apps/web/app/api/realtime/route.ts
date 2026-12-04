import { upgradeWebSocket } from "@vercel/functions";
import type { WebSocketData } from "@vercel/functions";
import type { WebSocket } from "ws";
import { joinProjectRoom, leaveProjectRoom, publishProjectChange } from "../../src/realtime/server-hub";

export const runtime = "nodejs";

async function canAccessProject(projectId: string, cookie: string) {
    const apiUrl = process.env.API_URL;
    if (!apiUrl) return false;
    try {
        const response = await fetch(`${apiUrl.replace(/\/$/, "")}/projects/${encodeURIComponent(projectId)}/members`, {
            headers: { cookie },
            cache: "no-store",
        });
        return response.ok;
    } catch {
        return false;
    }
}

function sendError(socket: WebSocket) {
    if (socket.readyState === 1) socket.send(JSON.stringify({ type: "error", message: "Could not publish project update" }));
}

export async function GET(request: Request) {
    const requestUrl = new URL(request.url);
    const origin = request.headers.get("origin");
    const projectId = requestUrl.searchParams.get("projectId")?.trim();
    const cookie = request.headers.get("cookie");

    if (!origin || origin !== requestUrl.origin) return new Response("Invalid origin", { status: 403 });
    if (!projectId || projectId.length > 128 || !cookie) return new Response("Unauthorized", { status: 401 });
    if (!(await canAccessProject(projectId, cookie))) return new Response("Project access denied", { status: 403 });

    return upgradeWebSocket(async (socket) => {
        socket.on("message", async (data: WebSocketData) => {
            try {
                const rawMessage = data.toString();
                if (rawMessage.length > 2048) return;
                const message = JSON.parse(rawMessage) as { type?: string; eventId?: string; sourceId?: string; reason?: string; scope?: string };
                if (message.type !== "project.changed" || !message.eventId || !message.sourceId) return;
                if (!/^[\w-]{1,64}$/.test(message.eventId) || !/^[\w-]{1,64}$/.test(message.sourceId)) return;
                await publishProjectChange(projectId, {
                    eventId: message.eventId,
                    sourceId: message.sourceId,
                    reason: message.reason === "membership" ? "membership" : "change",
                    scope: message.scope === "labels" || message.scope === "members" ? message.scope : "board",
                });
            } catch {
                sendError(socket);
            }
        });
        socket.on("close", () => { void leaveProjectRoom(projectId, socket); });
        socket.on("error", () => { void leaveProjectRoom(projectId, socket); });
        try {
            await joinProjectRoom(projectId, socket, cookie);
        } catch {
            socket.close(1011, "Realtime connection failed");
        }
    }, { maxPayload: 2048 });
}
