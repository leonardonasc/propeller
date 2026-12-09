import assert from "node:assert/strict";
import test from "node:test";
import { getAuthenticatedUserId } from "../app/src/realtime/server-auth.ts";

test("resolves the notification user from the authenticated session cookie", async () => {
    let requestUrl;
    let requestInit;
    const userId = await getAuthenticatedUserId(
        "better-auth.session_token=opaque-session",
        "https://api.example.test/",
        async (url, init) => {
            requestUrl = url;
            requestInit = init;
            return Response.json({ id: "authenticated-user" });
        },
    );

    assert.equal(userId, "authenticated-user");
    assert.equal(requestUrl, "https://api.example.test/users/me");
    assert.equal(requestInit.headers.cookie, "better-auth.session_token=opaque-session");
    assert.equal(requestInit.cache, "no-store");
});

test("rejects an invalid or unavailable session without choosing a client user id", async () => {
    let called = false;
    const unavailable = await getAuthenticatedUserId("session=x", "", async () => {
        called = true;
        return Response.json({ id: "attacker-chosen" });
    });
    const invalid = await getAuthenticatedUserId("session=x", "https://api.example.test", async () =>
        Response.json({ id: 42 }),
    );
    const rejected = await getAuthenticatedUserId("session=x", "https://api.example.test", async () =>
        new Response(null, { status: 401 }),
    );

    assert.equal(called, false);
    assert.equal(unavailable, null);
    assert.equal(invalid, null);
    assert.equal(rejected, null);
});
