import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readWorkforceWorkerConfig, validateWorkforceWorkerConfig } from "../server/workerConfig";

const validEnv = {
  WORKFORCE_WORKER_ENABLED: "true",
  AUTONOMY_ENABLED: "false",
  DATABASE_URL: "postgres://configured",
  AGENTIC_API_KEY: "configured",
};

describe("workforce worker configuration", () => {
  it("requires explicit enablement, durable storage and a provider key", () => {
    const config = readWorkforceWorkerConfig(validEnv);
    assert.doesNotThrow(() => validateWorkforceWorkerConfig(config));
    assert.throws(() => validateWorkforceWorkerConfig(readWorkforceWorkerConfig({ ...validEnv, WORKFORCE_WORKER_ENABLED: "false" })), /WORKFORCE_WORKER_ENABLED/);
    assert.throws(() => validateWorkforceWorkerConfig(readWorkforceWorkerConfig({ ...validEnv, DATABASE_URL: "" })), /PostgreSQL DATABASE_URL/);
    assert.throws(() => validateWorkforceWorkerConfig(readWorkforceWorkerConfig({ ...validEnv, AGENTIC_API_KEY: "", GEMINI_API_KEY: "" })), /AGENTIC_API_KEY or GEMINI_API_KEY/);
  });

  it("accepts the configured Gemini key when AgentRouter is not configured", () => {
    const geminiOnly = { ...validEnv, AGENTIC_API_KEY: "", GEMINI_API_KEY: "configured" };
    assert.doesNotThrow(() => validateWorkforceWorkerConfig(readWorkforceWorkerConfig(geminiOnly)));
  });

  it("bounds poll interval and concurrency to safe operational limits", () => {
    const config = readWorkforceWorkerConfig({ ...validEnv, WORKER_POLL_MS: "1", MULTI_AGENT_MAX_CONCURRENCY: "500" });
    assert.equal(config.pollMs, 1000);
    assert.equal(config.concurrency, 8);
    const defaults = readWorkforceWorkerConfig(validEnv);
    assert.equal(defaults.pollMs, 5000);
    assert.equal(defaults.concurrency, 4);
  });

  it("keeps recurring autonomous goals opt-in", () => {
    assert.equal(readWorkforceWorkerConfig(validEnv).autonomyEnabled, false);
    assert.equal(readWorkforceWorkerConfig({ ...validEnv, AUTONOMY_ENABLED: "true" }).autonomyEnabled, true);
  });
});
