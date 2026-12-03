export interface WorkforceWorkerConfig {
  enabled: boolean;
  autonomyEnabled: boolean;
  databaseConfigured: boolean;
  providerConfigured: boolean;
  pollMs: number;
  concurrency: number;
}

function boundedInteger(value: string | undefined, fallback: number, min: number, max: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(min, Math.min(max, Math.floor(parsed))) : fallback;
}

export function readWorkforceWorkerConfig(env: Record<string, string | undefined>): WorkforceWorkerConfig {
  return {
    enabled: env.WORKFORCE_WORKER_ENABLED === "true",
    autonomyEnabled: env.AUTONOMY_ENABLED === "true",
    databaseConfigured: Boolean((env.DATABASE_URL || env.POSTGRES_URL || env.NEON_DATABASE_URL || "").trim()),
    providerConfigured: Boolean((env.AGENTIC_API_KEY || env.GEMINI_API_KEY || "").trim()),
    pollMs: boundedInteger(env.WORKER_POLL_MS, 5000, 1000, 60000),
    concurrency: boundedInteger(env.MULTI_AGENT_MAX_CONCURRENCY, 4, 1, 8),
  };
}

export function validateWorkforceWorkerConfig(config: WorkforceWorkerConfig): void {
  if (!config.enabled) throw new Error("WORKFORCE_WORKER_ENABLED must be true for the dedicated worker process");
  if (!config.databaseConfigured) throw new Error("A PostgreSQL DATABASE_URL is required for durable workforce execution");
  if (!config.providerConfigured) throw new Error("AGENTIC_API_KEY or GEMINI_API_KEY is required before the worker can execute AI tasks");
}
