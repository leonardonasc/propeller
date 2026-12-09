import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

class TestSocket {
    readyState = 1;
    messages = [];

    send(raw) {
        this.messages.push(JSON.parse(raw));
    }

    close() {
        this.readyState = 3;
    }
}

const waitFor = async (predicate, timeoutMs = 5000) => {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        if (predicate()) return;
        await new Promise((resolve) => setTimeout(resolve, 25));
    }
    assert.fail("Timed out waiting for a Redis Pub/Sub message");
};

const runtimeEnv = globalThis.process?.env;

test("distributes one project event across isolated web instances and deduplicates it", {
    skip: !runtimeEnv?.REDIS_URL && !runtimeEnv?.UPSTASH_REDIS_URL,
}, async () => {
    const projectId = `realtime-test-${randomUUID()}`;
    const firstInstance = await import("../app/src/realtime/server-hub.ts?instance=first");
    const secondInstance = await import("../app/src/realtime/server-hub.ts?instance=second");
    const userA = new TestSocket();
    const userB = new TestSocket();
    const otherProjectSocket = new TestSocket();

    try {
        await Promise.all([
            firstInstance.joinProjectRoom(projectId, userA, "session=user-a", async () => true),
            secondInstance.joinProjectRoom(projectId, userB, "session=user-b", async () => true),
            secondInstance.joinProjectRoom(`${projectId}-other`, otherProjectSocket, "session=user-c", async () => true),
        ]);
        assert.ok(userA.messages.some((message) => message.type === "sync"));
        assert.ok(userB.messages.some((message) => message.type === "sync"));

        const event = {
            eventId: randomUUID(),
            sourceId: "test-client-a",
            reason: "change",
            scope: "board",
        };
        await firstInstance.publishProjectChange(projectId, event);
        await waitFor(() => userB.messages.some((message) => message.eventId === event.eventId));
        await firstInstance.publishProjectChange(projectId, event);
        await new Promise((resolve) => setTimeout(resolve, 100));

        assert.equal(userA.messages.filter((message) => message.eventId === event.eventId).length, 1);
        assert.equal(userB.messages.filter((message) => message.eventId === event.eventId).length, 1);
        assert.equal(otherProjectSocket.messages.some((message) => message.eventId === event.eventId), false);
    } finally {
        await Promise.all([firstInstance.closeRealtimeHub(), secondInstance.closeRealtimeHub()]);
    }
});

test("delivers notification changes only to sockets authenticated as that user", {
    skip: !runtimeEnv?.REDIS_URL && !runtimeEnv?.UPSTASH_REDIS_URL,
}, async () => {
    const userId = `notification-test-${randomUUID()}`;
    const otherUserId = `notification-test-${randomUUID()}`;
    const firstInstance = await import("../app/src/realtime/server-hub.ts?notifications=first");
    const secondInstance = await import("../app/src/realtime/server-hub.ts?notifications=second");
    const sameUserFirstInstance = new TestSocket();
    const sameUserSecondInstance = new TestSocket();
    const otherUser = new TestSocket();

    try {
        await Promise.all([
            firstInstance.joinNotificationRoom(userId, sameUserFirstInstance),
            secondInstance.joinNotificationRoom(userId, sameUserSecondInstance),
            secondInstance.joinNotificationRoom(otherUserId, otherUser),
        ]);
        await firstInstance.publishNotificationChange(userId, randomUUID());
        await waitFor(() => sameUserSecondInstance.messages.some((message) => message.type === "notifications.changed"));
        assert.equal(sameUserFirstInstance.messages.some((message) => message.type === "notifications.changed"), true);
        assert.equal(otherUser.messages.some((message) => message.type === "notifications.changed"), false);
    } finally {
        await Promise.all([firstInstance.closeRealtimeHub(), secondInstance.closeRealtimeHub()]);
    }
});

test("does not subscribe a socket when the project access check fails", async () => {
    const isolatedInstance = await import(`../app/src/realtime/server-hub.ts?denied=${randomUUID()}`);
    const socket = new TestSocket();
    await assert.rejects(
        isolatedInstance.joinProjectRoom("private-project", socket, "session=unauthorized", async () => false),
        /Project access denied/,
    );
    assert.equal(socket.messages.length, 0);
    await isolatedInstance.closeRealtimeHub();
});
