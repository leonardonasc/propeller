import Redis from "ioredis";
import type { WebSocket } from "ws";

type ProjectChange = {
    eventId: string;
    sourceId: string;
    reason: "change" | "membership";
    scope: "board" | "labels" | "members" | "comments" | "agenda";
};
type ProjectSocket = { cookie: string; pendingAccessCheck: boolean };

const projectSockets = new Map<string, Map<WebSocket, ProjectSocket>>();
const notificationSockets = new Map<string, Set<WebSocket>>();
const subscribedChannels = new Set<string>();
let publisher: Redis | null = null;
let subscriber: Redis | null = null;
let subscriberReady: Promise<void> | null = null;
let subscriberHasConnected = false;

function getRedisUrl() {
    return process.env.REDIS_URL ?? process.env.UPSTASH_REDIS_URL;
}

function getPublisher() {
    if (publisher) return publisher;
    const url = getRedisUrl();
    if (!url) throw new Error("REDIS_URL is required for realtime events.");
    publisher = new Redis(url, { maxRetriesPerRequest: 2, retryStrategy: (count) => Math.min(count * 250, 5000) });
    publisher.on("error", () => undefined);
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

function send(socket: WebSocket, message: Record<string, unknown>) {
    if (socket.readyState === 1) socket.send(JSON.stringify(message));
}

function sendSyncForChannel(channel: string) {
    if (channel.startsWith("project:")) {
        const projectId = channel.slice("project:".length);
        for (const socket of projectSockets.get(projectId)?.keys() ?? []) send(socket, { type: "sync", projectId });
    } else if (channel.startsWith("notifications:")) {
        const userId = channel.slice("notifications:".length);
        for (const socket of notificationSockets.get(userId) ?? []) send(socket, { type: "notifications.sync" });
    }
}

function ensureSubscriber() {
    if (subscriberReady) return subscriberReady;
    const url = getRedisUrl();
    if (!url) throw new Error("REDIS_URL is required for realtime events.");
    const current = new Redis(url, { lazyConnect: true, maxRetriesPerRequest: null, retryStrategy: (count) => Math.min(count * 250, 5000) });
    subscriber = current;
    current.on("error", () => undefined);
    current.on("ready", () => {
        if (subscriberHasConnected) {
            for (const channel of subscribedChannels) sendSyncForChannel(channel);
        }
        subscriberHasConnected = true;
    });
    current.on("message", (channel, rawMessage) => handleMessage(channel, rawMessage));
    subscriberReady = current.connect().then(async () => {
        if (subscribedChannels.size) await current.subscribe(...subscribedChannels);
    }).then(() => undefined).catch((error) => {
        subscriberReady = null;
        subscriber = null;
        current.disconnect();
        throw error;
    });
    return subscriberReady;
}

function handleMessage(channel: string, rawMessage: string) {
    try {
        const payload = JSON.parse(rawMessage) as Record<string, unknown>;
        if (channel.startsWith("project:")) {
            const projectId = channel.slice("project:".length);
            const eventId = typeof payload.eventId === "string" ? payload.eventId : "";
            const sourceId = typeof payload.sourceId === "string" ? payload.sourceId : "";
            if (!eventId) return;
            const scope = payload.scope === "labels" || payload.scope === "members" || payload.scope === "comments" || payload.scope === "agenda"
                ? payload.scope
                : "board";
            if (payload.reason === "membership") {
                for (const [client, clientState] of projectSockets.get(projectId) ?? []) {
                    clientState.pendingAccessCheck = true;
                    void canAccessProject(projectId, clientState.cookie).then((allowed) => {
                        const current = projectSockets.get(projectId);
                        const state = current?.get(client);
                        if (!state) return;
                        state.pendingAccessCheck = false;
                        if (!allowed) {
                            client.close(1008, "Project access revoked");
                            current?.delete(client);
                            return;
                        }
                        send(client, { type: "project.changed", projectId, eventId, sourceId, reason: "membership", scope: "members" });
                    });
                }
                return;
            }
            for (const [client, state] of projectSockets.get(projectId) ?? []) {
                if (!state.pendingAccessCheck) send(client, { type: "project.changed", projectId, eventId, sourceId, reason: "change", scope });
            }
            return;
        }
        if (channel.startsWith("notifications:")) {
            const userId = channel.slice("notifications:".length);
            for (const client of notificationSockets.get(userId) ?? []) {
                send(client, { type: "notifications.changed", eventId: typeof payload.eventId === "string" ? payload.eventId : undefined });
            }
        }
    } catch {
        // Ignore malformed messages and keep the shared Redis subscriber alive.
    }
}

async function subscribeChannel(channel: string) {
    await ensureSubscriber();
    if (subscribedChannels.has(channel)) return;
    subscribedChannels.add(channel);
    await subscriber?.subscribe(channel);
}

async function unsubscribeChannelIfUnused(channel: string) {
    const isUsed = channel.startsWith("project:")
        ? (projectSockets.get(channel.slice("project:".length))?.size ?? 0) > 0
        : (notificationSockets.get(channel.slice("notifications:".length))?.size ?? 0) > 0;
    if (isUsed || !subscribedChannels.has(channel)) return;
    subscribedChannels.delete(channel);
    await subscriber?.unsubscribe(channel).catch(() => undefined);
}

export async function joinProjectRoom(
    projectId: string,
    socket: WebSocket,
    cookie: string,
    accessValidator = canAccessProject,
) {
    if (socket.readyState !== 1) return;
    if (!(await accessValidator(projectId, cookie))) throw new Error("Project access denied.");
    let clients = projectSockets.get(projectId);
    if (!clients) {
        clients = new Map();
        projectSockets.set(projectId, clients);
    }
    clients.set(socket, { cookie, pendingAccessCheck: false });
    const channel = `project:${projectId}`;
    try {
        await subscribeChannel(channel);
        if (clients.has(socket)) send(socket, { type: "sync", projectId });
    } catch (error) {
        clients.delete(socket);
        if (!clients.size) projectSockets.delete(projectId);
        throw error;
    }
}

export async function leaveProjectRoom(projectId: string, socket: WebSocket) {
    const clients = projectSockets.get(projectId);
    clients?.delete(socket);
    if (!clients?.size) projectSockets.delete(projectId);
    await unsubscribeChannelIfUnused(`project:${projectId}`);
}

export async function joinNotificationRoom(userId: string, socket: WebSocket) {
    if (socket.readyState !== 1) return;
    let clients = notificationSockets.get(userId);
    if (!clients) {
        clients = new Set();
        notificationSockets.set(userId, clients);
    }
    clients.add(socket);
    const channel = `notifications:${userId}`;
    try {
        await subscribeChannel(channel);
        if (clients.has(socket)) send(socket, { type: "notifications.sync" });
    } catch (error) {
        clients.delete(socket);
        if (!clients.size) notificationSockets.delete(userId);
        throw error;
    }
}

export async function leaveNotificationRoom(userId: string, socket: WebSocket) {
    const clients = notificationSockets.get(userId);
    clients?.delete(socket);
    if (!clients?.size) notificationSockets.delete(userId);
    await unsubscribeChannelIfUnused(`notifications:${userId}`);
}

export async function publishProjectChange(projectId: string, message: ProjectChange) {
    const redis = getPublisher();
    const isNewEvent = await redis.set(`project-event:${projectId}:${message.eventId}`, "1", "EX", 120, "NX");
    if (isNewEvent !== "OK") return;
    await redis.publish(`project:${projectId}`, JSON.stringify(message));
}

export async function publishNotificationChange(userId: string, eventId = crypto.randomUUID()) {
    await getPublisher().publish(`notifications:${userId}`, JSON.stringify({ eventId }));
}

export async function closeRealtimeHub() {
    for (const clients of projectSockets.values()) {
        for (const client of clients.keys()) client.close(1001, "Realtime hub stopped");
    }
    for (const clients of notificationSockets.values()) {
        for (const client of clients) client.close(1001, "Realtime hub stopped");
    }
    projectSockets.clear();
    notificationSockets.clear();
    subscribedChannels.clear();
    if (subscriber) {
        const current = subscriber;
        subscriber = null;
        subscriberReady = null;
        subscriberHasConnected = false;
        await current.quit().catch(() => current.disconnect());
    }
    if (publisher) {
        const current = publisher;
        publisher = null;
        await current.quit().catch(() => current.disconnect());
    }
}
