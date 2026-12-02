import crypto from "crypto";
import { workforceChat } from "./workforceProvider";
import type { AgentTask } from "./multiAgent";
import { instantiateObjectiveTemplate } from "./objectiveTemplates";
import { GoogleGenAI } from "@google/genai";
import { generateBusinessResearchMission } from "./businessResearch";
import { db as appDb } from "./db";

type Sql = { query: <T = any>(text: string, params?: any[]) => Promise<T[]> };
let sql: Sql | null = null;
let initialized = false;

async function getSql(): Promise<Sql | null> {
  if (initialized) return sql;
  initialized = true;
  const url = (process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.NEON_DATABASE_URL || "").trim();
  if (!url) return null;
  try {
    const m = await import("@neondatabase/serverless");
    sql = m.neon(url) as unknown as Sql;
    return sql;
  } catch (error) {
    console.warn("[DURABLE-MULTI-AGENT] Neon unavailable:", (error as Error).message);
    return null;
  }
}

const MAX_TASKS = 8;
const MAX_WORKERS = Number(process.env.MULTI_AGENT_MAX_CONCURRENCY || 4);
const TIMEOUT_MS = Number(process.env.MULTI_AGENT_TIMEOUT_MS || 45000);
const STALE_MS = Math.max(TIMEOUT_MS * 2, 90000);

function taskFromRow(row: any): AgentTask {
  return {
    id: String(row.id),
    missionId: row.mission_id || undefined,
    agentId: String(row.agent_id),
    objective: String(row.objective),
    status: row.status,
    result: row.result ?? undefined,
    error: row.error || undefined,
    startedAt: row.started_at ? new Date(row.started_at).toISOString() : undefined,
    finishedAt: row.finished_at ? new Date(row.finished_at).toISOString() : undefined,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export async function listDurableAgents() {
  const db = await getSql();
  if (!db) return null;
  return db.query("SELECT * FROM agent_registry WHERE enabled=true ORDER BY id");
}

export async function listDurableTasks(missionId?: string) {
  const db = await getSql();
  if (!db) return null;
  const rows = missionId
    ? await db.query("SELECT * FROM agent_tasks WHERE mission_id=$1 ORDER BY created_at DESC LIMIT 100", [missionId])
    : await db.query("SELECT * FROM agent_tasks ORDER BY created_at DESC LIMIT 100");
  return rows.map(taskFromRow);
}

export async function enqueueDurableAgents(input: {
  missionId?: string;
  tasks?: Array<{ agentId: string; objective: string; skillIds?: string[] }>;
  templateId?: string;
  variables?: Record<string, unknown>;
}) {
  const expanded = input.templateId
    ? instantiateObjectiveTemplate(String(input.templateId), input.variables || {})
    : null;
  const tasks: Array<{ agentId: string; objective: string; skillIds?: string[] }> = expanded?.tasks || input.tasks || [];
  if (!Array.isArray(tasks) || tasks.length === 0) throw new Error("tasks must contain at least one agent task");
  if (tasks.length > MAX_TASKS) throw new Error("maximum 8 parallel agents per dispatch");

  const db = await getSql();
  if (!db) return null;

  const agents = await db.query(
    "SELECT id, enabled FROM agent_registry WHERE id = ANY($1::text[])",
    [tasks.map(t => t.agentId)],
  );
  const available = new Set(agents.filter((a: any) => a.enabled).map((a: any) => String(a.id)));
  for (const task of tasks) {
    if (!available.has(task.agentId)) throw new Error("Agent unavailable: " + task.agentId);
    if (!String(task.objective || "").trim()) throw new Error("Objective required for " + task.agentId);
  }

  if (input.missionId) {
    const existingRows = await db.query(
      "SELECT * FROM agent_tasks WHERE mission_id=$1 AND agent_id = ANY($2::text[]) ORDER BY created_at DESC",
      [input.missionId, tasks.map((task) => task.agentId)],
    );
    const matched = tasks.map((spec) => existingRows.find((row: any) =>
      String(row.agent_id) === spec.agentId && String(row.objective).trim() === String(spec.objective).trim()
    ));
    if (matched.every(Boolean)) {
      const rows = matched as any[];
      const mapped = rows.map(taskFromRow);
      return {
        objectiveRunId: String(rows[0].objective_run_id),
        count: mapped.length,
        queued: mapped.filter((task) => task.status === "queued").length,
        completed: mapped.filter((task) => task.status === "completed").length,
        failed: mapped.filter((task) => task.status === "failed").length,
        tasks: mapped,
        objective: { templateId: "custom-dispatch", name: "Custom Agent Dispatch", outcome: "Resume the existing durable tasks for this mission." },
      };
    }
    if (matched.some(Boolean)) {
      throw new Error("A partial durable task set already exists for this mission; refusing to create duplicate agent work.");
    }
  }

  const objectiveRunId = "objective-run-" + Date.now() + "-" + crypto.randomBytes(4).toString("hex");
  const outcome = expanded?.outcome || "Execute the supplied agent task set and record evidence.";
  await db.query(
    "INSERT INTO objective_runs (id,template_id,mission_id,status,input,outcome) VALUES ($1,$2,$3,'queued',$4::jsonb,$5)",
    [objectiveRunId, expanded?.templateId || "custom-dispatch", input.missionId || null, JSON.stringify(input.variables || {}), outcome],
  );

  const created: AgentTask[] = [];
  try {
    for (const task of tasks) {
      const id = "agent-task-" + Date.now() + "-" + crypto.randomBytes(4).toString("hex");
      const rows = await db.query(
        "INSERT INTO agent_tasks (id,mission_id,objective_run_id,agent_id,objective,skill_ids,max_attempts,status,created_at) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,'queued',now()) RETURNING *",
        [
          id,
          input.missionId || null,
          objectiveRunId,
          task.agentId,
          String(task.objective).trim(),
          JSON.stringify(task.skillIds || []),
          task.agentId === "researcher" && isBusinessResearchObjective(String(task.objective)) ? 1 : 3,
        ],
      );
      created.push(taskFromRow(rows[0]));
    }
    await db.query("UPDATE objective_runs SET status='running',updated_at=now() WHERE id=$1", [objectiveRunId]);
  } catch (error) {
    await db.query(
      "UPDATE objective_runs SET status='failed',outcome=$2,updated_at=now(),completed_at=now() WHERE id=$1",
      [objectiveRunId, error instanceof Error ? error.message : String(error)],
    );
    throw error;
  }

  return {
    objectiveRunId,
    count: created.length,
    queued: created.length,
    completed: 0,
    failed: 0,
    tasks: created,
    objective: expanded
      ? { templateId: expanded.templateId, name: expanded.name, outcome: expanded.outcome }
      : { templateId: "custom-dispatch", name: "Custom Agent Dispatch", outcome },
  };
}

function isBusinessResearchObjective(objective: string) {
  return /\b(revenue operations|business development|customer acquisition|lead generation|prospecting|sales pipeline|paying customers|prospect research|outreach campaign)\b/i.test(objective) &&
    !/\b(build|create|develop)\b.{0,40}\b(app|software|platform|api|system|dashboard)\b/i.test(objective);
}

async function execute(agent: any, task: AgentTask) {
  try {
    if (agent.id === "researcher" && isBusinessResearchObjective(task.objective)) {
      const apiKey = process.env.GEMINI_API_KEY?.trim();
      if (!apiKey) throw new Error("GEMINI_API_KEY is required for grounded business research");
      const ai = new GoogleGenAI({ apiKey });
      const mission = await Promise.race([
        generateBusinessResearchMission(ai, task.objective),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Grounded business research timeout")), TIMEOUT_MS)),
      ]);
      return { status: "completed" as const, result: mission };
    }

    const result = await Promise.race([
      workforceChat({ model: agent.model || undefined, system: agent.system_prompt, user: task.objective }),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Multi-agent execution timeout")), TIMEOUT_MS)),
    ]);
    return {
      status: "completed" as const,
      result: { text: result.text, provider: result.provider, model: result.model, requestId: result.requestId },
    };
  } catch (error) {
    return { status: "failed" as const, error: error instanceof Error ? error.message : String(error) };
  }
}

async function persistDurableMission(db: Sql, task: AgentTask, status: "completed" | "failed", result?: any, error?: string) {
  if (!task.missionId) return;
  const existing = appDb.getMissionById(task.missionId);
  if (!existing) return;

  const rows = await db.query(
    "SELECT id,agent_id,objective,status,result,error,created_at FROM agent_tasks WHERE mission_id=$1 ORDER BY created_at,agent_id",
    [task.missionId],
  );
  const total = rows.length;
  const completed = rows.filter((row: any) => row.status === "completed").length;
  const failed = rows.filter((row: any) => row.status === "failed").length;
  const terminal = total > 0 && completed + failed === total;
  const businessResearch = rows.length === 1 &&
    String(rows[0].agent_id) === "researcher" &&
    isBusinessResearchObjective(String(rows[0].objective));
  const roleNames: Record<string, string> = {
    researcher: "Hermes — Research",
    architect: "Atlas — Architecture",
    engineer: "Cypher — Engineering",
    qa: "Sentinel — Quality Assurance",
    documenter: "Vesper — Documentation",
  };
  const generatedMission = businessResearch && rows[0].status === "completed"
    ? rows[0].result
    : terminal && failed === 0
      ? {
          missionTitle: "AgentStation AI Workforce Report",
          files: rows.map((row: any) => ({
            name: `${row.agent_id}-report.md`,
            path: `reports/${row.agent_id}-report.md`,
            language: "markdown",
            content: `# ${roleNames[String(row.agent_id)] || row.agent_id}\n\n**Assigned objective:** ${row.objective}\n\n${typeof row.result?.text === "string" ? row.result.text : JSON.stringify(row.result ?? {}, null, 2)}`,
          })),
          logs: rows.map((row: any) => ({
            role: row.agent_id,
            agentName: roleNames[String(row.agent_id)] || row.agent_id,
            type: "status",
            message: `${roleNames[String(row.agent_id)] || row.agent_id} completed its assigned work.`,
          })),
          execution: {
            command: "Not run",
            stdout: "Role-based workforce analysis completed. No code execution or automated tests were claimed by these agent tasks.",
            exitCode: -1,
            testsPassed: 0,
            testsFailed: 0,
            durationMs: 0,
          },
        }
      : null;

  const nextStatus = terminal ? (failed > 0 ? "failed" : "completed") : "running";
  const metadata = {
    ...(existing.metadata || {}),
    durableTaskId: task.id,
    durableTaskIds: rows.map((row: any) => String(row.id)),
    durableTaskStatus: terminal ? nextStatus : "running",
    durableTaskProgress: { total, completed, failed },
    ...(generatedMission ? { generatedMission, durableTaskError: null } : {}),
    ...(failed > 0 ? { durableTaskError: error || rows.find((row: any) => row.status === "failed")?.error || "One or more workforce roles failed" } : {}),
  };
  appDb.upsertMission({
    ...existing,
    status: nextStatus,
    currentStage: terminal
      ? failed > 0 ? "AI workforce completed with failed roles" : businessResearch ? "Grounded business research completed" : "AI workforce mission completed"
      : `AI workforce running — ${completed}/${total} roles completed`,
    progressPercent: terminal ? (failed > 0 ? Math.round((completed / Math.max(total, 1)) * 90) : 90) : Math.round((completed / Math.max(total, 1)) * 85),
    metadata,
  });
  try {
    await appDb.flush();
  } catch (persistError) {
    console.error("[DURABLE-MULTI-AGENT] mission snapshot persistence failed; task results remain in durable task table:", persistError);
  }
}

async function refreshObjectiveRun(db: Sql, objectiveRunId: string) {
  const rows = await db.query(
    "SELECT status, COUNT(*)::int AS count FROM agent_tasks WHERE objective_run_id=$1 GROUP BY status",
    [objectiveRunId],
  );
  const counts = new Map(rows.map((r: any) => [String(r.status), Number(r.count)]));
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  const completed = counts.get("completed") || 0;
  const failed = counts.get("failed") || 0;
  const running = counts.get("running") || 0;
  const queued = counts.get("queued") || 0;
  const status = total > 0 && completed + failed === total ? (failed > 0 ? "failed" : "completed") : "running";
  await db.query(
    "UPDATE objective_runs SET status=$2,updated_at=now(),completed_at=CASE WHEN $2 IN ('completed','failed') THEN now() ELSE completed_at END WHERE id=$1",
    [objectiveRunId, status],
  );
  return { status, total, queued, running, completed, failed };
}

export async function processDurableAgents(maxWorkers = MAX_WORKERS) {
  const db = await getSql();
  if (!db) return { durable: false, claimed: 0, completed: 0, failed: 0 };

  const limit = Math.max(1, Math.min(8, Number(maxWorkers || 4)));
  const recovered = await db.query(
    "UPDATE agent_tasks SET status=CASE WHEN attempt >= max_attempts THEN 'failed' ELSE 'queued' END,started_at=NULL,lease_id=NULL,lease_expires_at=NULL,error=COALESCE(error,'Recovered after worker lease expiry'),finished_at=CASE WHEN attempt >= max_attempts THEN now() ELSE NULL END WHERE status='running' AND ((lease_expires_at IS NOT NULL AND lease_expires_at < now()) OR (lease_expires_at IS NULL AND started_at IS NOT NULL AND started_at < now() - ($1 || ' seconds')::interval)) RETURNING objective_run_id,status",
    [Math.ceil(STALE_MS / 1000)],
  );
  for (const row of recovered) {
    if (row.status === "failed" && row.objective_run_id) await refreshObjectiveRun(db, String(row.objective_run_id));
  }

  const claimed: Array<{ task: AgentTask; leaseId: string; attempt: number; maxAttempts: number }> = [];
  for (let i = 0; i < limit; i++) {
    const leaseId = crypto.randomUUID();
    const rows = await db.query(
      "WITH candidate AS (SELECT c.id FROM agent_tasks c JOIN agent_registry r ON r.id=c.agent_id WHERE c.status='queued' AND r.enabled=true AND (SELECT COUNT(*) FROM agent_tasks a WHERE a.agent_id=c.agent_id AND a.status='running') < r.max_concurrency ORDER BY c.created_at LIMIT 1 FOR UPDATE OF c SKIP LOCKED) UPDATE agent_tasks t SET status='running',started_at=now(),attempt=t.attempt+1,lease_id=$1,lease_expires_at=now()+($2 || ' seconds')::interval,error=NULL FROM candidate WHERE t.id=candidate.id RETURNING t.*",
      [leaseId, Math.ceil((TIMEOUT_MS + 15000) / 1000)],
    );
    if (!rows.length) break;
    claimed.push({ task: taskFromRow(rows[0]), leaseId, attempt: Number(rows[0].attempt || 1), maxAttempts: Number(rows[0].max_attempts || 3) });
  }

  let completed = 0;
  let failed = 0;
  await Promise.all(claimed.map(async ({ task, leaseId, attempt, maxAttempts }) => {
    const rows = await db.query("SELECT * FROM agent_registry WHERE id=$1 AND enabled=true", [task.agentId]);
    if (!rows.length) {
      failed++;
      await db.query("UPDATE agent_tasks SET status='failed',error='Agent definition unavailable',lease_id=NULL,lease_expires_at=NULL,finished_at=now() WHERE id=$1 AND lease_id=$2 AND status='running'", [task.id, leaseId]);
      return;
    }
    const out = await execute(rows[0], task);
    if (out.status === "completed") completed++;
    else if (attempt >= maxAttempts) failed++;
    const nextStatus = out.status === "completed" ? "completed" : attempt >= maxAttempts ? "failed" : "queued";
    await db.query(
      "UPDATE agent_tasks SET status=$1,result=$2::jsonb,error=$3,started_at=CASE WHEN $1='queued' THEN NULL ELSE started_at END,lease_id=NULL,lease_expires_at=NULL,finished_at=CASE WHEN $1 IN ('completed','failed') THEN now() ELSE NULL END WHERE id=$4 AND status='running' AND lease_id=$5",
      [nextStatus, out.result ? JSON.stringify(out.result) : null, out.error || null, task.id, leaseId],
    );
    if (nextStatus === "completed" || nextStatus === "failed") {
      const runRows = await db.query("SELECT objective_run_id FROM agent_tasks WHERE id=$1", [task.id]);
      const objectiveRunId = runRows[0]?.objective_run_id;
      if (objectiveRunId) await refreshObjectiveRun(db, String(objectiveRunId));
      await persistDurableMission(db, task, nextStatus, out.result, out.error);
    }
  }));

  return { durable: true, claimed: claimed.length, completed, failed };
}
