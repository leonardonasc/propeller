import { upgradeWebSocket } from "@vercel/functions";
import { attachRealtimeConnection } from "../../src/realtime/server-connection";
import { getAuthenticatedUserId } from "../../src/realtime/server-auth";

export const runtime = "nodejs";

export async function GET(request: Request) {
    const requestUrl = new URL(request.url);
    const origin = request.headers.get("origin");
    const cookie = request.headers.get("cookie");
    if (!origin || origin !== requestUrl.origin) return new Response("Invalid origin", { status: 403 });
    if (!cookie) return new Response("Unauthorized", { status: 401 });
    const userId = await getAuthenticatedUserId(cookie);
    if (!userId) return new Response("Unauthorized", { status: 401 });

    return upgradeWebSocket(
        (socket) => attachRealtimeConnection(socket, cookie, userId),
        { maxPayload: 2048 },
    );
}
