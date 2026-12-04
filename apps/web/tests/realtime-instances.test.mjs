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
            firstInstance.joinProjectRoom(projectId, userA, "session=user-a"),
            secondInstance.joinProjectRoom(projectId, userB, "session=user-b"),
            secondInstance.joinProjectRoom(`${projectId}-other`, otherProjectSocket, "session=user-c"),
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
