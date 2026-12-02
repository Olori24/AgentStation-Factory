import { autonomy } from "./autonomy";
import { processDurableAgents } from "./durableMultiAgent";
import { readWorkforceWorkerConfig, validateWorkforceWorkerConfig } from "./workerConfig";
import { db } from "./db";

export interface WorkforceRuntimeHandle {
  status: {
    mode: "autonomous-goals-and-durable-tasks" | "durable-tasks-only";
    pollMs: number;
    concurrency: number;
    durableStore: true;
  };
  stop: () => Promise<void>;
}

let activeRuntime: WorkforceRuntimeHandle | null = null;

export function getWorkforceRuntimeStatus() {
  return activeRuntime?.status || null;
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
  const processCycle = async () => {
    if (cycleInProgress || stopping) return;
    cycleInProgress = true;
    try {
      const result = await processDurableAgents(config.concurrency);
      if (!result.durable) throw new Error("Durable workforce database is unavailable");
      if (result.claimed > 0) console.info("[WORKFORCE_WORKER] cycle", {
        claimed: result.claimed, completed: result.completed, failed: result.failed,
      });
    } catch (error) {
      console.error("[WORKFORCE_WORKER] cycle failed:", error instanceof Error ? error.message : String(error));
    } finally {
      cycleInProgress = false;
    }
  };

  if (config.autonomyEnabled) await autonomy.start();
  else {
    await processCycle();
    poller = setInterval(() => { void processCycle(); }, config.pollMs);
  }

  const handle: WorkforceRuntimeHandle = {
    status: {
      mode: config.autonomyEnabled ? "autonomous-goals-and-durable-tasks" : "durable-tasks-only",
      pollMs: config.pollMs, concurrency: config.concurrency, durableStore: true,
    },
    stop: async () => {
      if (stopping) return;
      stopping = true;
      if (poller) clearInterval(poller);
      autonomy.stop();
      const deadline = Date.now() + 5000;
      while (cycleInProgress && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 100));
      if (activeRuntime === handle) activeRuntime = null;
    },
  };
  activeRuntime = handle;
  console.info("[WORKFORCE_WORKER] runtime started", handle.status);
  return handle;
}
