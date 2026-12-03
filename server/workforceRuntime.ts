import { autonomy } from "./autonomy";
import { processDurableAgents } from "./durableMultiAgent";
import { readWorkforceWorkerConfig, validateWorkforceWorkerConfig } from "./workerConfig";
import { db } from "./db";

export interface WorkforceRuntimeStatus {
  mode: "autonomous-goals-and-durable-tasks" | "durable-tasks-only";
  pollMs: number;
  concurrency: number;
  durableStore: true;
  workerActive: boolean;
  cycleInProgress: boolean;
  cycles: number;
  claimed: number;
  completed: number;
  failed: number;
  lastCycleAt: string | null;
  lastSuccessfulCycleAt: string | null;
  lastCycleError: string | null;
}

export interface WorkforceRuntimeHandle {
  getStatus: () => WorkforceRuntimeStatus;
  stop: () => Promise<void>;
}

let activeRuntime: WorkforceRuntimeHandle | null = null;

export function getWorkforceRuntimeStatus(): WorkforceRuntimeStatus | null {
  return activeRuntime?.getStatus() || null;
}

export async function startWorkforceRuntime(): Promise<WorkforceRuntimeHandle> {
  if (activeRuntime) return activeRuntime;
  const config = readWorkforceWorkerConfig(process.env);
  validateWorkforceWorkerConfig(config);
  await db.ready();
  const health = await autonomy.status();
  if (!health.durableStore) throw new Error("PostgreSQL connectivity check failed; refusing to start a non-durable workforce runtime");

  let poller: NodeJS.Timeout | undefined;
  let cycleInProgress = false;
  let stopping = false;
  let cycles = 0;
  let claimed = 0;
  let completed = 0;
  let failed = 0;
  let lastCycleAt: string | null = null;
  let lastSuccessfulCycleAt: string | null = null;
  let lastCycleError: string | null = null;

  const processCycle = async () => {
    if (cycleInProgress || stopping) return;
    cycleInProgress = true;
    lastCycleAt = new Date().toISOString();
    try {
      const result = await processDurableAgents(config.concurrency);
      if (!result.durable) throw new Error("Durable workforce database is unavailable");
      cycles++;
      claimed += result.claimed;
      completed += result.completed;
      failed += result.failed;
      lastSuccessfulCycleAt = new Date().toISOString();
      lastCycleError = null;
      if (result.claimed > 0) console.info("[WORKFORCE_WORKER] cycle", {
        claimed: result.claimed, completed: result.completed, failed: result.failed,
      });
    } catch (error) {
      lastCycleError = error instanceof Error ? error.message : String(error);
      console.error("[WORKFORCE_WORKER] cycle failed:", lastCycleError);
    } finally {
      cycleInProgress = false;
    }
  };

  const refreshAutonomyHealth = async () => {
    if (stopping) return;
    try {
      const status = await autonomy.status();
      lastCycleAt = status.lastTickAt || lastCycleAt;
      lastSuccessfulCycleAt = status.lastTickAt || lastSuccessfulCycleAt;
      lastCycleError = status.lastTickError;
      if (status.lastTickAt) cycles = Math.max(cycles, 1);
    } catch (error) {
      lastCycleError = error instanceof Error ? error.message : String(error);
    }
  };

  if (config.autonomyEnabled) {
    await autonomy.start();
    await refreshAutonomyHealth();
    poller = setInterval(() => { void refreshAutonomyHealth(); }, config.pollMs);
  } else {
    await processCycle();
    poller = setInterval(() => { void processCycle(); }, config.pollMs);
  }

  const handle: WorkforceRuntimeHandle = {
    getStatus: () => ({
      mode: config.autonomyEnabled ? "autonomous-goals-and-durable-tasks" : "durable-tasks-only",
      pollMs: config.pollMs,
      concurrency: config.concurrency,
      durableStore: true,
      workerActive: !stopping,
      cycleInProgress,
      cycles,
      claimed,
      completed,
      failed,
      lastCycleAt,
      lastSuccessfulCycleAt,
      lastCycleError,
    }),
    stop: async () => {
      if (stopping) return;
      stopping = true;
      if (poller) clearInterval(poller);
      await autonomy.stop();
      const deadline = Date.now() + 10000;
      while (cycleInProgress && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 100));
      if (activeRuntime === handle) activeRuntime = null;
    },
  };
  activeRuntime = handle;
  console.info("[WORKFORCE_WORKER] runtime started", handle.getStatus());
  return handle;
}
