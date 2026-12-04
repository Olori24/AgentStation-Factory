import crypto from "crypto";

const DEFAULT_BASE_URL = "https://api.agentrouter.to/api/agentic-api";

export interface AgentRouterChatOptions {
  model?: string;
  temperature?: number;
  maxTokens?: number;
  system?: string;
  user: string;
}

export interface AgentRouterChatResult {
  text: string;
  raw: any;
  requestId: string;
  provider?: string;
  model?: string;
}

function getAgentRouterConfig() {
  const apiKey = process.env.AGENTIC_API_KEY?.trim();
  const baseUrl = (process.env.AGENTIC_API_BASE_URL || DEFAULT_BASE_URL).replace(/\/$/, "");
  return { apiKey, baseUrl };
}

function getRoarConfig() {
  const apiKey = process.env.ROAR_API_KEY?.trim();
  const baseUrl = (process.env.ROAR_BASE_URL || "").trim().replace(/\/$/, "");
  return { apiKey, baseUrl };
}

async function request(path: string, init: RequestInit = {}) {
  const { apiKey, baseUrl } = getAgentRouterConfig();
  if (!apiKey) throw new Error("AGENTIC_API_KEY is not configured");

  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });

  const text = await response.text();
  let body: any = {};
  try { body = text ? JSON.parse(text) : {}; } catch { body = { raw: text }; }

  if (!response.ok) {
    const message = body?.error?.message || body?.message || body?.error || `AgentRouter HTTP ${response.status}`;
    throw new Error(String(message));
  }

  return body;
}

export function isAgentRouterConfigured() {
  const agentRouter = getAgentRouterConfig();
  const roar = getRoarConfig();
  return Boolean(agentRouter.apiKey || (roar.apiKey && roar.baseUrl));
}

export function getAgentRouterConfigStatus() {
  const agentRouter = getAgentRouterConfig();
  const roar = getRoarConfig();
  const useRoar = !agentRouter.apiKey && Boolean(roar.apiKey && roar.baseUrl);
  const apiKey = useRoar ? roar.apiKey : agentRouter.apiKey;
  return {
    configured: Boolean(apiKey && (useRoar ? roar.baseUrl : agentRouter.baseUrl)),
    provider: useRoar ? "roar-ai" : "agentrouter",
    baseUrl: useRoar ? roar.baseUrl : agentRouter.baseUrl,
    keyPresent: Boolean(apiKey),
    keyPrefix: apiKey ? apiKey.slice(0, 8) + "…" : null,
  };
}

async function roarChat(options: AgentRouterChatOptions): Promise<AgentRouterChatResult> {
  const { apiKey, baseUrl } = getRoarConfig();
  if (!apiKey || !baseUrl) {
    throw new Error("Roar AI gateway credentials are not available to this app");
  }

  const model = options.model || process.env.AGENTIC_MODEL || "qwen3.8-flash";
  const requestId = crypto.randomUUID();
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "X-Request-Id": requestId,
    },
    body: JSON.stringify({
      model,
      messages: [
        ...(options.system ? [{ role: "system", content: options.system }] : []),
        { role: "user", content: options.user },
      ],
      temperature: options.temperature ?? 0.2,
      max_tokens: options.maxTokens ?? 4000,
    }),
    signal: AbortSignal.timeout(60000),
  });

  const text = await response.text();
  let body: any = {};
  try { body = text ? JSON.parse(text) : {}; } catch { body = { raw: text }; }
  if (!response.ok) {
    const message = body?.error?.message || body?.message || `Roar AI gateway HTTP ${response.status}`;
    throw new Error(String(message).slice(0, 500));
  }

  const content = body?.choices?.[0]?.message?.content ?? body?.output_text ?? body?.text ?? "";
  const resultText = Array.isArray(content)
    ? content.map((part: any) => typeof part?.text === "string" ? part.text : "").join("")
    : String(content);
  if (!resultText.trim()) throw new Error("Roar AI gateway returned no text content");

  return {
    text: resultText,
    raw: body,
    requestId: String(body?.id || requestId),
    provider: body?.provider || "roar-ai",
    model: body?.model || model,
  };
}

export async function agentRouterChat(options: AgentRouterChatOptions): Promise<AgentRouterChatResult> {
  const { apiKey } = getAgentRouterConfig();
  if (!apiKey) return roarChat(options);

  const requestId = crypto.randomUUID();
  const model = options.model || process.env.AGENTIC_MODEL;
  const input = {
    ...(model ? { model } : {}),
    messages: [
      ...(options.system ? [{ role: "system", content: options.system }] : []),
      { role: "user", content: options.user },
    ],
    temperature: options.temperature ?? 0.2,
    max_tokens: options.maxTokens ?? 4000,
    requestId,
  };

  const recommendation = await request("/domains/models/capabilities/chat-complete/recommend", {
    method: "POST",
    body: JSON.stringify({
      agentName: "AgentStation",
      optimizationPreferences: ["cost", "quality"],
      tracking: true,
      input,
    }),
  });

  if (recommendation?.canExecuteNow === false) {
    throw new Error(
      `AgentRouter route unavailable: ${(recommendation?.blockingRequirements || []).join(", ") || "no executable route"}`
    );
  }

  const body = await request("/domains/models/capabilities/chat-complete/execute", {
    method: "POST",
    body: JSON.stringify({
      ...input,
      routeKey: recommendation?.recommendedRouteKey,
      provider: recommendation?.recommendedProvider,
      allowFallback: true,
    }),
  });

  const text =
    body?.choices?.[0]?.message?.content ??
    body?.output_text ??
    body?.text ??
    body?.result?.text ??
    body?.result?.output_text ??
    "";

  if (!String(text).trim()) throw new Error("AgentRouter returned no text content");

  return {
    text: String(text),
    raw: body,
    requestId,
    provider: body?.provider || body?.route?.provider || recommendation?.recommendedProvider,
    model: body?.model || model,
  };
}

export async function agentRouterWallet() {
  return request("/wallet");
}

export async function agentRouterUsage(limit = 20) {
  return request(`/usage?limit=${Math.max(1, Math.min(100, limit))}`);
}
