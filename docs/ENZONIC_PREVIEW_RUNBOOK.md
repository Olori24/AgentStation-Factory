# Enzonic Preview: 24/7 Workforce Runbook

## Deployment boundary

- Project: `agentstation-workforce`
- Branch: `fix/mission-integrity-gate` (preview only)
- Production promotion and DNS changes are out of scope.
- AgentStation spend ceiling: USD 100 from the existing Enzonic grant. USD 400 remains reserved for NSOS.
- Do not enable paid provisioning until the remaining grant balance and a hard spend boundary are verified.
- The existing `ENZONIC_CLOUD_MCP_TOKEN` is read-only. Deployment requires a separate, narrowly scoped Enzonic Deploy token stored as GitHub Actions secret `ENZONIC_TOKEN`.

## Hosting requirement

Enzonic's Hobby server mode sleeps after 15 minutes without requests. That is not a 24/7 worker. A plan with always-on server mode is required; current published Starter pricing is USD 5/month. Confirm grant coverage and account limits before enabling it. Never rely on periodic pings as a substitute for an always-on plan.

## Runtime configuration

Set these as encrypted Enzonic project environment variables, not repository files:

| Variable | Required value |
|---|---|
| `NODE_ENV` | `production` |
| `AGENTSTATION_STORAGE` | `postgres` |
| `DATABASE_URL` | Existing approved PostgreSQL connection string |
| `GEMINI_API_KEY` | Existing approved Gemini key |
| `ENCRYPTION_KEY` | Existing high-entropy application encryption key |
| `SESSION_SECRET` | Existing high-entropy session signing secret |
| `AUTH_BOOTSTRAP_TOKEN` | Existing approved bootstrap credential |
| `APP_URL` | Enzonic preview URL |
| `WORKFORCE_WORKER_ENABLED` | `true` |
| `AUTONOMY_ENABLED` | `false` initially |
| `WORKER_POLL_MS` | `5000` |
| `MULTI_AGENT_MAX_CONCURRENCY` | `4` |
| `TERMINAL_EXECUTION_ENABLED` | `false` until an isolated remote sandbox is configured |

Never copy a read-only MCP token into `ENZONIC_TOKEN`. Never print, log or paste secret values into GitHub, build logs or chat.

## Database preflight

The existing Neon database must already contain the migrations required by this revision, including `agentstation_state`, `agent_tasks`, `agent_registry`, `objective_runs` and the autonomy tables. This runbook does not run migrations or mutate database state. If a required table is missing, stop and request explicit database-migration approval.

## Acceptance checks

1. Enzonic preview deployment is READY and reports server mode.
2. `GET /api/health` returns HTTP 200 with `workerReady: true`.
3. The heartbeat timestamp advances across at least three poll intervals.
4. Submit one controlled test mission and verify durable task completion.
5. Close the browser; verify the task completes and its result is still available after reopening.
6. Restart the Enzonic server; verify queued work is recovered and the heartbeat resumes.
7. Observe continuous heartbeat and no unhandled errors for at least 30 minutes.

Do not enable recurring autonomous goals or external publishing until the acceptance checks pass and per-agent model/API spend limits are configured.

## Runtime smoke test

After the encrypted variables are configured and the preview is deployed:

```bash
curl --fail-with-body --silent --show-error "$APP_URL/api/health"
```

Expected response includes `"workerReady": true`, `"runtime": "active"`, `"durableStore": true` and a recent `heartbeatAt`. A plain HTTP 200 without these fields is not proof of a running worker.
