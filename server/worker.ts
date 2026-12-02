import { autonomy } from "./autonomy";
import { processDurableAgents } from "./durableMultiAgent";
import { readWorkforceWorkerConfig, validateWorkforceWorkerConfig } from "./workerConfig";

const config = readWorkforceWorkerConfig(process.env);
let poller: NodeJS.Timeout | undefined;
let cycleInProgress = false;
let stopping = false;

async function processCycle() {
  if (cycleInProgress || stopping) return;
  cycleInProgress = true;
  try {
    const result = await processDurableAgents(config.concurrency);
    if (!result.durable) throw new Error("Durable workforce database is unavailable");
    if (result.claimed > 0) {
      console.info("[WORKFORCE_WORKER] cycle", {
        claimed: result.claimed,
        completed: result.completed,
        failed: result.failed,
      });
    }
  } catch (error) {
    console.error("[WORKFORCE_WORKER] cycle failed:", error instanceof Error ? error.message : String(error));
  } finally {
    cycleInProgress = false;
  }
}

async function shutdown(signal: string) {
  if (stopping) return;
  stopping = true;
  console.info("[WORKFORCE_WORKER] shutting down:", signal);
  if (poller) clearInterval(poller);
  autonomy.stop();
  // Allow an in-flight durable task to finish or expire its database lease.
  const deadline = Date.now() + 5000;
  while (cycleInProgress && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  process.exit(0);
}

async function main() {
  validateWorkforceWorkerConfig(config);
  const autonomyStatus = await autonomy.status();
  if (!autonomyStatus.durableStore) {
    throw new Error("PostgreSQL connectivity check failed; refusing to start a non-durable worker");
  }

  console.info("[WORKFORCE_WORKER] online", {
    mode: config.autonomyEnabled ? "autonomous-goals-and-durable-tasks" : "durable-tasks-only",
    pollMs: config.pollMs,
    concurrency: config.concurrency,
    durableStore: true,
  });

  if (config.autonomyEnabled) {
    await autonomy.start();
  } else {
    await processCycle();
    poller = setInterval(() => { void processCycle(); }, config.pollMs);
  }
}

process.once("SIGTERM", () => { void shutdown("SIGTERM"); });
process.once("SIGINT", () => { void shutdown("SIGINT"); });
process.on("uncaughtException", (error) => {
  console.error("[WORKFORCE_WORKER] uncaught exception:", error);
  process.exit(1);
});
process.on("unhandledRejection", (reason) => {
  console.error("[WORKFORCE_WORKER] unhandled rejection:", reason);
  process.exit(1);
});

main().catch((error) => {
  console.error("[WORKFORCE_WORKER] startup failed:", error instanceof Error ? error.message : String(error));
  process.exit(1);
});
