import { startWorkforceRuntime } from "./workforceRuntime";

let runtime: Awaited<ReturnType<typeof startWorkforceRuntime>> | undefined;

async function shutdown(signal: string) {
  console.info("[WORKFORCE_WORKER] shutting down:", signal);
  await runtime?.stop();
  process.exit(0);
}

async function main() {
  runtime = await startWorkforceRuntime();
  console.info("[WORKFORCE_WORKER] online", runtime.getStatus());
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
