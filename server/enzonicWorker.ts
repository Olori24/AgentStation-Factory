import crypto from "crypto";

type Progress = (pct: number, message?: string) => void;

function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is not configured`);
  return value;
}

function signedHeaders(token: string, body: string): Record<string, string> {
  const timestamp = String(Date.now());
  const nonce = crypto.randomUUID();
  const signature = crypto.createHmac("sha256", token)
    .update(timestamp + "." + nonce + "." + body)
    .digest("hex");
  return {
    "content-type": "application/json",
    "x-agentstation-timestamp": timestamp,
    "x-agentstation-nonce": nonce,
    "x-agentstation-signature": signature,
  };
}

async function request(url: string, token: string, method: "GET" | "POST", body?: string): Promise<any> {
  const payload = body ?? "";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(url, {
      method,
      headers: signedHeaders(token, payload),
      body: method === "POST" ? payload : undefined,
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Enzonic worker returned HTTP ${response.status}`);
    return await response.json();
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw new Error("Enzonic worker request timed out");
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export async function executeEnzonicTask(job: { id: string; payload: any }, updateProgress: Progress) {
  const workerUrl = new URL(requiredEnv("ENZONIC_WORKER_URL"));
  if (workerUrl.protocol !== "https:") throw new Error("ENZONIC_WORKER_URL must use HTTPS; plaintext worker traffic is disabled");
  const baseUrl = workerUrl.toString().replace(/\/+$/, "");
  const token = requiredEnv("ENZONIC_WORKER_TOKEN");
  const task = typeof job.payload?.task === "string" ? job.payload.task.trim() : "";
  const context = typeof job.payload?.context === "string" ? job.payload.context : "";
  if (!task || task.length > 5000 || context.length > 10000) {
    throw new Error("Task must contain 1–5000 characters and context must not exceed 10000 characters");
  }

  const body = JSON.stringify({ requestId: job.id, task, context });
  updateProgress(10, "Submitting task to the authenticated Enzonic worker");
  const accepted = await request(`${baseUrl}/api/jobs`, token, "POST", body);
  if (typeof accepted.jobId !== "string" || !accepted.jobId) throw new Error("Enzonic worker did not return a job ID");

  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 1000));
    const status = await request(`${baseUrl}/api/jobs/${encodeURIComponent(accepted.jobId)}`, token, "GET");
    if (status.status === "completed") {
      updateProgress(100, "Enzonic AI task completed");
      return { provider: "enzonic", remoteJobId: accepted.jobId, result: status.result };
    }
    if (status.status === "failed") throw new Error(typeof status.error === "string" ? status.error.slice(0, 500) : "Enzonic AI task failed");
    updateProgress(Math.min(90, Number(status.progress) || 15), "Enzonic worker is processing the task");
  }
  throw new Error("Enzonic worker task exceeded the 90-second execution window");
}
