import { createServer } from "node:http";
import { WebSocketServer } from "ws";
import { attachRealtimeConnection } from "../app/src/realtime/server-connection";
import { getAuthenticatedUserId } from "../app/src/realtime/server-auth";
import { closeRealtimeHub } from "../app/src/realtime/server-hub";

const port = Number(process.env.REALTIME_DEV_PORT ?? 3002);
const allowedOrigins = new Set(
    (process.env.REALTIME_DEV_ORIGINS ?? "http://localhost:3001,http://127.0.0.1:3001")
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean),
);
const server = createServer((_request, response) => {
    response.writeHead(404).end();
});
const sockets = new WebSocketServer({ noServer: true, maxPayload: 2048 });

server.on("upgrade", (request, networkSocket, head) => {
    const origin = request.headers.origin;
    const cookie = request.headers.cookie;
    const pathname = new URL(request.url ?? "/", "http://localhost").pathname;
    if (pathname !== "/api/realtime" || !origin || !allowedOrigins.has(origin) || !cookie) {
        networkSocket.write("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
        networkSocket.destroy();
        return;
    }
    void getAuthenticatedUserId(cookie).then((userId) => {
        if (networkSocket.destroyed) return;
        if (!userId) {
            networkSocket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
            networkSocket.destroy();
            return;
        }
        sockets.handleUpgrade(request, networkSocket, head, (socket) => {
            void attachRealtimeConnection(socket, cookie, userId);
        });
    }).catch(() => {
        networkSocket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
        networkSocket.destroy();
    });
});

server.listen(port, "127.0.0.1", () => {
    process.stdout.write(`Local realtime WebSocket listening on 127.0.0.1:${port}\n`);
});

async function stop() {
    await closeRealtimeHub();
    sockets.close();
    server.close();
}

process.once("SIGINT", () => { void stop().finally(() => process.exit(0)); });
process.once("SIGTERM", () => { void stop().finally(() => process.exit(0)); });
