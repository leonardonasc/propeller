import Redis from "ioredis";
import type { WebSocket } from "ws";

type Room = {
    sockets: Map<WebSocket, string>;
    pendingAccessChecks: Set<WebSocket>;
    subscriber: Redis;
    ready: Promise<void>;
    hasConnected: boolean;
};

const rooms = new Map<string, Room>();
let publisher: Redis | null = null;

function getRedisUrl() {
    return process.env.REDIS_URL ?? process.env.UPSTASH_REDIS_URL;
}

function getPublisher() {
    if (publisher) return publisher;
    const url = getRedisUrl();
    if (!url) throw new Error("REDIS_URL is required for realtime events.");
    publisher = new Redis(url, { maxRetriesPerRequest: 2, retryStrategy: (count) => Math.min(count * 250, 5000) });
    return publisher;
}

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

function send(socket: WebSocket, message: Record<string, string>) {
    if (socket.readyState === 1) socket.send(JSON.stringify(message));
}

export async function joinProjectRoom(projectId: string, socket: WebSocket, cookie: string) {
    if (socket.readyState !== 1) return;
    let room = rooms.get(projectId);
    if (!room) {
        const url = getRedisUrl();
        if (!url) throw new Error("REDIS_URL is required for realtime events.");
        const subscriber = new Redis(url, { maxRetriesPerRequest: null, retryStrategy: (count) => Math.min(count * 250, 5000) });
        const nextRoom: Room = { sockets: new Map(), pendingAccessChecks: new Set(), subscriber, ready: Promise.resolve(), hasConnected: false };
        subscriber.on("ready", () => {
            if (!nextRoom.hasConnected) {
                nextRoom.hasConnected = true;
                return;
            }
            for (const client of nextRoom.sockets.keys()) send(client, { type: "sync" });
        });
        nextRoom.ready = subscriber.connect().then(() => subscriber.subscribe(`project:${projectId}`)).then(() => undefined);
        subscriber.on("message", async (channel, rawMessage) => {
            if (channel !== `project:${projectId}`) return;
            try {
                const message = JSON.parse(rawMessage) as { eventId?: string; sourceId?: string; reason?: string; scope?: string };
                if (!message.eventId) return;
                if (message.reason === "membership") {
                    for (const [client, clientCookie] of nextRoom.sockets) {
                        nextRoom.pendingAccessChecks.add(client);
                        void canAccessProject(projectId, clientCookie).then((allowed) => {
                            nextRoom.pendingAccessChecks.delete(client);
                            if (!allowed) {
                                client.close(1008, "Project access revoked");
                                nextRoom.sockets.delete(client);
                            } else {
                                send(client, { type: "project.changed", eventId: message.eventId!, sourceId: message.sourceId ?? "", scope: "members" });
                            }
                        });
                    }
                    return;
                }
                for (const client of nextRoom.sockets.keys()) {
                    if (!nextRoom.pendingAccessChecks.has(client)) send(client, { type: "project.changed", eventId: message.eventId, sourceId: message.sourceId ?? "", scope: message.scope === "labels" || message.scope === "members" ? message.scope : "board" });
                }
            } catch {
                // Ignore malformed messages and keep other room connections alive.
            }
        });
        rooms.set(projectId, nextRoom);
        room = nextRoom;
    }
    room.sockets.set(socket, cookie);
    try {
        await room.ready;
        if (room.sockets.has(socket)) send(socket, { type: "sync" });
    } catch (error) {
        room.sockets.delete(socket);
        throw error;
    }
}

export async function leaveProjectRoom(projectId: string, socket: WebSocket) {
    const room = rooms.get(projectId);
    if (!room) return;
    room.sockets.delete(socket);
    if (room.sockets.size > 0) return;
    rooms.delete(projectId);
    await room.ready.catch(() => undefined);
    await room.subscriber.unsubscribe(`project:${projectId}`).catch(() => undefined);
    await room.subscriber.quit().catch(() => room.subscriber.disconnect());
}

export async function publishProjectChange(
    projectId: string,
    message: { eventId: string; sourceId: string; reason: "change" | "membership"; scope: "board" | "labels" | "members" },
) {
    const redis = getPublisher();
    const isNewEvent = await redis.set(`project-event:${projectId}:${message.eventId}`, "1", "EX", 120, "NX");
    if (isNewEvent !== "OK") return;
    await redis.publish(`project:${projectId}`, JSON.stringify(message));
}

export async function closeRealtimeHub() {
    await Promise.all([...rooms.keys()].map(async (projectId) => {
        const room = rooms.get(projectId);
        if (!room) return;
        rooms.delete(projectId);
        for (const socket of room.sockets.keys()) socket.close(1001, "Realtime hub stopped");
        room.sockets.clear();
        await room.ready.catch(() => undefined);
        await room.subscriber.quit().catch(() => room.subscriber.disconnect());
    }));
    if (publisher) {
        const currentPublisher = publisher;
        publisher = null;
        await currentPublisher.quit().catch(() => currentPublisher.disconnect());
    }
}
