"use client";

export type RealtimeMessage = {
    type: "sync" | "project.changed" | "notifications.changed" | "notifications.sync" | "error";
    projectId?: string;
    eventId?: string;
    sourceId?: string;
    reason?: "change" | "membership";
    scope?: "board" | "labels" | "members" | "comments" | "agenda";
};
type Listener = (message: RealtimeMessage) => void;
type ProjectChange = { reason: "change" | "membership"; scope: "board" | "labels" | "members" | "comments" | "agenda" };

const projectListeners = new Map<string, Set<Listener>>();
const notificationListeners = new Set<Listener>();
const pendingChanges = new Map<string, ProjectChange>();
const pendingEmits = new Map<string, ReturnType<typeof setTimeout>>();
const joinedProjects = new Set<string>();
let socket: WebSocket | null = null;
let sourceId: string | null = null;
let attempts = 0;
let stopped = false;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let connected = false;
let notificationUserId: string | null = null;
const statusListeners = new Set<(value: boolean) => void>();

function setConnected(value: boolean) {
    if (connected === value) return;
    connected = value;
    for (const listener of statusListeners) listener(value);
}

export function subscribeToRealtimeStatus(listener: (value: boolean) => void) {
    statusListeners.add(listener);
    listener(connected);
    return () => {
        statusListeners.delete(listener);
    };
}

function hasListeners() {
    return notificationListeners.size > 0 || projectListeners.size > 0;
}

function dispatch(message: RealtimeMessage) {
    if (message.type === "notifications.changed" || message.type === "notifications.sync") {
        for (const callback of notificationListeners) callback(message);
        return;
    }
    if (message.projectId) {
        for (const callback of projectListeners.get(message.projectId) ?? []) callback(message);
        return;
    }
    for (const callbacks of projectListeners.values()) {
        for (const callback of callbacks) callback(message);
    }
}

function flushProjectChange(projectId: string) {
    if (socket?.readyState !== WebSocket.OPEN || !sourceId || !joinedProjects.has(projectId)) return;
    const change = pendingChanges.get(projectId);
    if (!change) return;
    pendingChanges.delete(projectId);
    socket.send(JSON.stringify({
        type: "project.changed",
        projectId,
        eventId: crypto.randomUUID(),
        sourceId,
        ...change,
    }));
}

function connect() {
    if (stopped || !hasListeners() || socket) return;
    sourceId = crypto.randomUUID();
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const endpoint = process.env.NODE_ENV === "development"
        ? `${protocol}//${window.location.hostname}:3002/api/realtime`
        : `${protocol}//${window.location.host}/api/realtime`;
    let nextSocket: WebSocket;
    try {
        nextSocket = new WebSocket(endpoint);
    } catch {
        scheduleReconnect();
        return;
    }
    socket = nextSocket;
    nextSocket.addEventListener("open", () => {
        if (socket !== nextSocket) return;
        attempts = 0;
        setConnected(true);
        for (const projectId of projectListeners.keys()) {
            nextSocket.send(JSON.stringify({ type: "project.subscribe", projectId }));
        }
    });
    nextSocket.addEventListener("message", (event) => {
        try {
            const message = JSON.parse(String(event.data)) as RealtimeMessage;
            if (message.type === "project.changed" && message.sourceId === sourceId) return;
            if (message.type === "sync" && message.projectId) {
                joinedProjects.add(message.projectId);
                flushProjectChange(message.projectId);
            }
            dispatch(message);
        } catch {
            // Ignore malformed server messages and keep the shared connection alive.
        }
    });
    nextSocket.addEventListener("close", () => {
        if (socket !== nextSocket) return;
        socket = null;
        sourceId = null;
        joinedProjects.clear();
        setConnected(false);
        scheduleReconnect();
    });
    nextSocket.addEventListener("error", () => nextSocket.close());
}

function scheduleReconnect() {
    if (stopped || !hasListeners() || retryTimer) return;
    const delay = Math.min(1000 * 2 ** attempts++, 30_000) + Math.random() * 500;
    retryTimer = setTimeout(() => {
        retryTimer = undefined;
        connect();
    }, delay);
}

function releaseIfUnused() {
    if (hasListeners()) return;
    stopped = true;
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = undefined;
    socket?.close(1000, "Realtime subscriptions closed");
    socket = null;
    sourceId = null;
    joinedProjects.clear();
    setConnected(false);
    for (const timer of pendingEmits.values()) clearTimeout(timer);
    pendingEmits.clear();
    pendingChanges.clear();
    notificationUserId = null;
    stopped = false;
}

export function subscribeToProject(projectId: string, listener: Listener) {
    let listeners = projectListeners.get(projectId);
    if (!listeners) {
        listeners = new Set();
        projectListeners.set(projectId, listeners);
        connect();
        if (socket?.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: "project.subscribe", projectId }));
        }
    }
    listeners.add(listener);
    return () => {
        const current = projectListeners.get(projectId);
        current?.delete(listener);
        if (current?.size) return;
        projectListeners.delete(projectId);
        joinedProjects.delete(projectId);
        if (socket?.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: "project.unsubscribe", projectId }));
        }
        const timer = pendingEmits.get(projectId);
        if (timer) clearTimeout(timer);
        pendingEmits.delete(projectId);
        pendingChanges.delete(projectId);
        releaseIfUnused();
    };
}

export function subscribeToNotifications(userId: string, listener: Listener) {
    if (notificationUserId && notificationUserId !== userId) {
        const previousSocket = socket;
        socket = null;
        sourceId = null;
        joinedProjects.clear();
        setConnected(false);
        previousSocket?.close(1000, "Authenticated user changed");
    }
    notificationUserId = userId;
    notificationListeners.add(listener);
    connect();
    return () => {
        notificationListeners.delete(listener);
        releaseIfUnused();
    };
}

export function notifyProjectChanged(
    projectId: string,
    reason: "change" | "membership" = "change",
    scope: "board" | "labels" | "members" | "comments" = "board",
) {
    const previous = pendingChanges.get(projectId);
    pendingChanges.set(projectId, {
        reason: reason === "membership" || previous?.reason === "membership" ? "membership" : "change",
        scope: scope === "board" ? previous?.scope ?? "board" : scope,
    });
    const existingTimer = pendingEmits.get(projectId);
    if (existingTimer) clearTimeout(existingTimer);
    const timer = setTimeout(() => {
        pendingEmits.delete(projectId);
        flushProjectChange(projectId);
    }, 80);
    pendingEmits.set(projectId, timer);
}

function resyncOnReturn() {
    if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
    dispatch({ type: "notifications.sync" });
    dispatch({ type: "sync" });
}

if (typeof window !== "undefined") {
    window.addEventListener("online", resyncOnReturn);
    document.addEventListener("visibilitychange", resyncOnReturn);
}
