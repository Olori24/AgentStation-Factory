# Enzonic AI Worker

This is a standalone Node.js worker intended for the Enzonic Node server. It has no npm dependencies and listens on `PORT`, `SERVER_PORT`, or port 3000.

## Required secrets

- `WORKER_API_TOKEN`: a high-entropy shared secret. The worker reads it from the environment or, as a fallback, from a local file named `WORKER_API_TOKEN` in its working directory.
- `GEMINI_API_KEY`: server-side Google AI API key. It is sent in the `x-goog-api-key` header and is never returned by the API.

Never commit either secret or paste it into chat.

## AgentStation configuration

Set these server-side in the AgentStation deployment:

- `ENZONIC_WORKER_URL`: HTTPS base URL of the Enzonic worker without a trailing slash, for example `https://agentstation-enzonic-worker.enzonic.dev`.
- `ENZONIC_WORKER_TOKEN`: the same secret as the worker's `WORKER_API_TOKEN`.

The worker must be exposed through HTTPS. Do not point AgentStation at the current plain-HTTP Enzonic port; task and context payloads must be encrypted in transit. If the Enzonic plan cannot provide TLS directly, put a trusted TLS reverse proxy in front of it before connecting.

The AgentStation job type is `enzonic_ai`. Its payload is `{ "task": "...", "context": "..." }`. It is opt-in and requires all three values above to be configured.

## API

- `GET /health`: public liveness only; does not reveal secrets or queue contents.
- `GET /ready`: public readiness status. Returns HTTP 503 until both authentication and the AI provider are configured; exposes booleans only, never secret values.
- `POST /api/jobs`: authenticated task submission. Requires `requestId`, `task`, and optional `context`. Repeated request IDs return the original job ID while the idempotency record is retained.
- `GET /api/jobs/:jobId`: authenticated job status and result.

Every API request requires an HMAC-SHA256 signature over `timestamp.nonce.rawBody`, with a five-minute timestamp window and one-time nonce. The worker verifies HMAC against the original UTF-8 request bytes and limits request size to 64 KiB, task size to 5,000 characters, context to 10,000 characters, retained jobs to 100, and concurrent model calls to two.

## Reliability boundary

AgentStation's PostgreSQL-backed queue remains the durable source of truth and retries a job after its lease expires. The Enzonic worker's own job and idempotency maps are in memory; they are intentionally a small execution adapter, not a durable queue. A worker restart can lose its local status records, after which AgentStation retries using the same request ID. Do not treat this first bridge as production-grade until a persistent remote job store and live restart/retry tests are added.
