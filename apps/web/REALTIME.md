# Project board realtime

The project workspace uses a same-origin WebSocket route on Vercel Functions. The route checks the browser origin and forwards the Better Auth session cookie to the API's project-members endpoint before accepting a connection. It publishes opaque change notifications through Upstash Redis; clients refetch the latest authorized project and task data after a notification or reconnect.

Configure these variables for the web deployment:

- `API_URL`: the Nest API origin used by the existing Next.js rewrites.
- `REDIS_URL`: the Upstash Redis connection URL using the Redis protocol (`rediss://...`).

The socket sends no task or project contents. Redis event IDs are deduplicated for two minutes. The client reconnects with exponential backoff and refreshes state after each connection. Membership-removal notifications cause each connected function instance to recheck project access and close revoked connections.

Vercel's `upgradeWebSocket` runtime is required for the route. The ordinary `next dev` server does not implement this upgrade API; use `vercel dev` with the same environment variables when exercising the realtime transport locally.
