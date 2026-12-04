# Project board realtime

The project workspace uses a same-origin WebSocket route on Vercel Functions. The route checks the browser origin and forwards the Better Auth session cookie to the API's project-members endpoint before accepting a connection. It publishes opaque change notifications through Upstash Redis; clients refetch the latest authorized project and task data after a notification or reconnect.

The PostgreSQL database and existing NestJS REST API remain the source of truth. The browser sends a small event only after an existing REST mutation succeeds; the event carries no task or project data. A receiving client refetches through the same authorized REST API.

Configure these variables for the web deployment:

- `API_URL`: the Nest API origin used by the existing Next.js rewrites.
- `REDIS_URL` (or `UPSTASH_REDIS_URL`): the Upstash Redis connection URL using the Redis protocol (`rediss://...`). Add it only to the web app's local environment and Vercel project settings; do not expose it with a `NEXT_PUBLIC_` prefix.

Create an Upstash Redis database on the Free plan, select a region near the Vercel deployment, and copy its `rediss://` connection URL into `REDIS_URL`. Keep the database on Free; adding a payment method or changing its plan can enable billing. The current Free quota is 500,000 commands/month, 250 MB, and 10 GB monthly bandwidth. Pub/Sub, de-duplication, and reconnect resyncs use this quota, so monitor usage in Upstash and do not upgrade automatically.

The socket validates the session cookie and project membership against NestJS before joining a project-specific Redis channel. Membership-removal notifications cause each connected function instance to recheck project access and close revoked connections. Redis event IDs are deduplicated for two minutes. The client reconnects with exponential backoff and refreshes state on connection and when a Redis subscriber reconnects, recovering the latest persisted state after missed Pub/Sub messages.

Vercel's WebSocket runtime must be enabled for the deployment (WebSockets are generally available on Vercel Functions with Fluid Compute). The web route runs on the Node.js runtime and uses `@vercel/functions`, `ws`, and `ioredis`; NestJS continues to serve the existing REST API. Bun remains the repo package manager and lockfile owner. The ordinary `next dev` server does not implement Vercel's WebSocket upgrade API; use `vercel dev` with the same environment variables for local transport checks.

To exercise Pub/Sub fan-out across two isolated web-instance states, set `REDIS_URL` and run:

```sh
node --experimental-strip-types --test apps/web/tests/realtime-instances.test.mjs
```

The integration test creates two independent hub module instances, connects two simulated project users through separate local sockets, checks cross-instance delivery and project isolation, and verifies duplicate-event suppression. To check real accounts end to end, deploy the route, connect two separately authenticated browsers to the same project, make a change through the existing REST UI, and confirm the second browser refreshes. Vercel chooses function instances, so that live check needs deployment logs or tracing to confirm the two sockets landed on different instances.
