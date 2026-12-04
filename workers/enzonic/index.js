import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const PORT = Number(process.env.PORT || process.env.SERVER_PORT || 3000);
const TOKEN = process.env.WORKER_API_TOKEN || (() => {
  try { return fs.readFileSync(path.join(process.cwd(), "WORKER_API_TOKEN"), "utf8").trim(); }
  catch { return ""; }
})();
const jobs = new Map();
const requests = new Map();
const nonces = new Map();
const MAX_BODY = 64 * 1024;
const MAX_JOBS = 100;
const MAX_NONCES = 10000;
const MAX_CONCURRENT_JOBS = 2;
let activeJobs = 0;

function send(res, status, value) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
  });
  res.end(JSON.stringify(value));
}

function authorized(req, rawBody) {
  if (!TOKEN) return false;
  const timestamp = req.headers["x-agentstation-timestamp"];
  const nonce = req.headers["x-agentstation-nonce"];
  const signature = req.headers["x-agentstation-signature"];
  if (typeof timestamp !== "string" || typeof nonce !== "string" || typeof signature !== "string") return false;
  const time = Number(timestamp);
  if (!Number.isSafeInteger(time) || Math.abs(Date.now() - time) > 5 * 60 * 1000) return false;
  if (!/^[a-f0-9-]{36}$/i.test(nonce) || nonces.has(nonce) || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = crypto.createHmac("sha256", TOKEN).update(timestamp + "." + nonce + "." + rawBody).digest();
  const supplied = Buffer.from(signature, "hex");
  if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) return false;
  nonces.set(nonce, Date.now());
  if (nonces.size > MAX_NONCES) {
    const cutoff = Date.now() - 10 * 60 * 1000;
    for (const [key, value] of nonces) if (value < cutoff) nonces.delete(key);
    while (nonces.size > MAX_NONCES) nonces.delete(nonces.keys().next().value);
  }
  return true;
}

async function runTask(job) {
  job.status = "running";
  job.progress = 10;
  job.startedAt = new Date().toISOString();
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error("AI provider is not configured on the Enzonic worker");
    const prompt = [
      "You are an AI task worker. Complete the user's task accurately. Do not claim actions you did not perform.",
      "Return a concise, useful result.",
      "Task: " + job.task,
      job.context ? "Context: " + job.context : "",
    ].filter(Boolean).join("\n\n");
    job.progress = 30;
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent", {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.2, maxOutputTokens: 2048 } }),
      signal: AbortSignal.timeout(60000),
    });
    if (!response.ok) throw new Error("AI provider request failed with HTTP " + response.status);
    const data = await response.json();
    const result = data?.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("").trim();
    if (!result) throw new Error("AI provider returned an empty result");
    job.progress = 100;
    job.status = "completed";
    job.result = result.slice(0, 12000);
    job.completedAt = new Date().toISOString();
  } catch (error) {
    job.status = "failed";
    job.error = error instanceof Error ? error.message.slice(0, 500) : "Worker execution failed";
    job.completedAt = new Date().toISOString();
  }
}

function pumpQueue() {
  if (activeJobs >= MAX_CONCURRENT_JOBS) return;
  const next = [...jobs.values()].find(job => job.status === "queued");
  if (!next) return;
  activeJobs++;
  void runTask(next).finally(() => {
    activeJobs--;
    pumpQueue();
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://localhost");
  if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/health")) {
    return send(res, 200, { service: "AgentStation Enzonic AI Worker", status: "online", mode: "authenticated-ai-worker" });
  }
  if (req.method === "GET" && url.pathname === "/ready") {
    const configured = { authentication: Boolean(TOKEN), aiProvider: Boolean(process.env.GEMINI_API_KEY) };
    const ready = Object.values(configured).every(Boolean);
    return send(res, ready ? 200 : 503, { service: "AgentStation Enzonic AI Worker", status: ready ? "ready" : "configuration_required", configured });
  }
  if (!["GET", "POST"].includes(req.method || "")) return send(res, 405, { error: "Method not allowed" });
  let rawBody = "";
  if (req.method === "POST") {
    const chunks = [];
    let bodyBytes = 0;
    for await (const chunk of req) {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      bodyBytes += bytes.length;
      if (bodyBytes > MAX_BODY) return send(res, 413, { error: "Payload too large" });
      chunks.push(bytes);
    }
    rawBody = Buffer.concat(chunks, bodyBytes).toString("utf8");
  }
  if (!authorized(req, rawBody)) return send(res, 401, { error: "Unauthorized" });

  if (req.method === "POST" && url.pathname === "/api/jobs") {
    let input;
    try { input = JSON.parse(rawBody || "{}"); } catch { return send(res, 400, { error: "Invalid JSON" }); }
    const requestId = typeof input.requestId === "string" ? input.requestId.slice(0, 200) : "";
    const task = typeof input.task === "string" ? input.task.trim() : "";
    const context = typeof input.context === "string" ? input.context : "";
    if (!requestId || !task || task.length > 5000 || context.length > 10000) return send(res, 400, { error: "Invalid task request" });
    const existing = requests.get(requestId);
    if (existing) return send(res, 202, { jobId: existing, status: jobs.get(existing)?.status || "queued", deduplicated: true });
    if (jobs.size >= MAX_JOBS) {
      for (const [id, job] of jobs) {
        if (job.status === "completed" || job.status === "failed") {
          jobs.delete(id);
          requests.delete(job.requestId);
        }
      }
      if (jobs.size >= MAX_JOBS) return send(res, 503, { error: "Worker queue is full" });
    }
    const jobId = crypto.randomUUID();
    const job = { id: jobId, requestId, task, context, status: "queued", progress: 0, createdAt: new Date().toISOString() };
    jobs.set(jobId, job);
    requests.set(requestId, jobId);
    setImmediate(pumpQueue);
    return send(res, 202, { jobId, status: job.status, deduplicated: false });
  }

  const match = url.pathname.match(/^\/api\/jobs\/([a-f0-9-]{36})$/i);
  if (req.method === "GET" && match) {
    const job = jobs.get(match[1]);
    if (!job) return send(res, 404, { error: "Job not found" });
    return send(res, 200, { jobId: job.id, status: job.status, progress: job.progress, result: job.result, error: job.error });
  }
  return send(res, 404, { error: "Not found" });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log("[Enzonic Worker] Listening on port " + PORT);
});
