"use client";

type RealtimeMessage = { type: "sync" | "project.changed"; sourceId?: string; scope?: "board" | "labels" | "members" };
type Listener = (message: RealtimeMessage) => void;

const sockets = new Map<string, WebSocket>();
const sourceIds = new Map<string, string>();
const listeners = new Map<string, Set<Listener>>();
const pendingEmits = new Map<string, ReturnType<typeof setTimeout>>();
const pendingReasons = new Map<string, "change" | "membership">();
const pendingScopes = new Map<string, "board" | "labels" | "members">();
const stopConnections = new Map<string, () => void>();

export function subscribeToProject(projectId: string, listener: Listener) {
    let projectListeners = listeners.get(projectId);
    if (!projectListeners) {
        projectListeners = new Set();
        listeners.set(projectId, projectListeners);
        stopConnections.set(projectId, connect(projectId));
    }
    projectListeners.add(listener);
    return () => {
        projectListeners?.delete(listener);
        if (projectListeners?.size) return;
        listeners.delete(projectId);
        stopConnections.get(projectId)?.();
        stopConnections.delete(projectId);
        const socket = sockets.get(projectId);
        sockets.delete(projectId);
        sourceIds.delete(projectId);
        const pending = pendingEmits.get(projectId);
        if (pending) clearTimeout(pending);
        pendingEmits.delete(projectId);
        pendingReasons.delete(projectId);
        pendingScopes.delete(projectId);
        socket?.close(1000, "Project view closed");
    };
}

function connect(projectId: string) {
    const sourceId = crypto.randomUUID();
    sourceIds.set(projectId, sourceId);
    let attempts = 0;
    let stopped = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;

    const open = () => {
        if (stopped || !listeners.has(projectId)) return;
        const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
        const url = new URL(`${protocol}//${window.location.host}/api/realtime`);
        url.searchParams.set("projectId", projectId);
        let socket: WebSocket;
        try {
            socket = new WebSocket(url);
        } catch {
            retryTimer = setTimeout(open, Math.min(1000 * 2 ** attempts++, 30000));
            return;
        }
        sockets.set(projectId, socket);
        socket.addEventListener("open", () => { attempts = 0; });
        socket.addEventListener("message", (event) => {
            try {
                const message = JSON.parse(String(event.data)) as RealtimeMessage;
                if (message.type === "project.changed" && message.sourceId === sourceIds.get(projectId)) return;
                for (const callback of listeners.get(projectId) ?? []) callback(message);
            } catch {
                // Ignore malformed server messages and keep the connection alive.
            }
        });
        socket.addEventListener("close", () => {
            if (sockets.get(projectId) === socket) sockets.delete(projectId);
            if (stopped || !listeners.has(projectId)) return;
            const delay = Math.min(1000 * 2 ** attempts++, 30000) + Math.random() * 500;
            retryTimer = setTimeout(open, delay);
        });
        socket.addEventListener("error", () => socket.close());
    };

    open();
    return () => {
        stopped = true;
        if (retryTimer) clearTimeout(retryTimer);
        const socket = sockets.get(projectId);
        sockets.delete(projectId);
        socket?.close(1000, "Project view closed");
    };
}

export function notifyProjectChanged(projectId: string, reason: "change" | "membership" = "change", scope: "board" | "labels" | "members" = "board") {
    if (pendingEmits.has(projectId)) {
        if (reason === "membership") pendingReasons.set(projectId, reason);
        if (scope !== "board") pendingScopes.set(projectId, scope);
        return;
    }
    pendingReasons.set(projectId, reason);
    pendingScopes.set(projectId, scope);
    const timer = setTimeout(() => {
        pendingEmits.delete(projectId);
        const socket = sockets.get(projectId);
        const sourceId = sourceIds.get(projectId);
        if (socket?.readyState !== WebSocket.OPEN || !sourceId) return;
        const eventReason = pendingReasons.get(projectId) ?? "change";
        pendingReasons.delete(projectId);
        const scope = pendingScopes.get(projectId) ?? "board";
        pendingScopes.delete(projectId);
        socket.send(JSON.stringify({ type: "project.changed", eventId: crypto.randomUUID(), sourceId, reason: eventReason, scope }));
    }, 80);
    pendingEmits.set(projectId, timer);
}
