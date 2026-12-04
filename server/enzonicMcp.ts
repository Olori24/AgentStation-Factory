const ENZONIC_MCP_ENDPOINT = "https://panel.enzonic.com/api/cloud/mcp";
const MCP_PROTOCOL_VERSION = "2025-03-26";
const MAX_RESPONSE_CHARS = 1_000_000;
const REQUEST_TIMEOUT_MS = 12_000;

type JsonRpcEnvelope = {
  jsonrpc?: string;
  id?: number;
  result?: any;
  error?: { code?: number; message?: string };
};

let requestId = 0;

function getToken(): string {
  const token = process.env.ENZONIC_CLOUD_MCP_TOKEN?.trim();
  if (!token) throw new Error("Enzonic Cloud MCP is not configured");
  return token;
}

function normalizeToolName(name: string): string {
  return name.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
}

/**
 * A deliberately narrow allowlist: only tools whose names explicitly describe
 * inspection or retrieval are callable. Mutating/privileged verbs always win.
 */
export function isEnzonicReadOnlyToolName(name: string): boolean {
  if (typeof name !== "string" || name.length > 128) return false;
  const normalized = normalizeToolName(name);
  const mutating = /(^|[_:-])(create|update|delete|remove|destroy|deploy|redeploy|restart|stop|start|scale|modify|write|patch|execute|run|terminal|command|rotate|restore|reset|revoke|grant|set|put|post)([_:-]|$)/;
  if (mutating.test(normalized)) return false;
  const readVerb = /(^|[_:-])(list|get|read|describe|inspect|status|search|fetch|query|check|view|show|health|info|whoami)([_:-]|$)/;
  return readVerb.test(normalized);
}

/**
 * Names are only a secondary guard. Require an explicit MCP read-only annotation
 * and rely on Enzonic's server-side token scopes as the actual authorization boundary.
 */
function isEnzonicReadOnlyTool(tool: any): boolean {
  return Boolean(
    tool &&
    isEnzonicReadOnlyToolName(tool.name) &&
    tool.annotations?.readOnlyHint === true &&
    tool.annotations?.destructiveHint !== true
  );
}

function sanitizeSchema(value: any): any {
  if (Array.isArray(value)) return value.map(sanitizeSchema);
  if (!value || typeof value !== "object") return value;
  const allowed = new Set([
    "type", "properties", "required", "enum", "items", "additionalProperties",
    "minimum", "maximum", "minLength", "maxLength", "pattern", "format",
  ]);
  const output: Record<string, any> = {};
  for (const [key, item] of Object.entries(value)) {
    if (key === "properties" && item && typeof item === "object" && !Array.isArray(item)) {
      output.properties = Object.fromEntries(
        Object.entries(item).map(([propertyName, schema]) => [propertyName, sanitizeSchema(schema)]),
      );
    } else if (allowed.has(key)) {
      output[key] = sanitizeSchema(item);
    }
  }
  return output;
}

async function readBoundedResponseText(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) {
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) throw new Error("Enzonic MCP response exceeded the size limit");
    return raw;
  }

  const decoder = new TextDecoder();
  const chunks: string[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_RESPONSE_CHARS) {
        await reader.cancel();
        throw new Error("Enzonic MCP response exceeded the size limit");
      }
      chunks.push(decoder.decode(value, { stream: true }));
    }
    chunks.push(decoder.decode());
    return chunks.join("");
  } finally {
    reader.releaseLock();
  }
}

async function readRpcPayload(response: Response): Promise<JsonRpcEnvelope | null> {
  const raw = await readBoundedResponseText(response);
  if (!raw.trim()) return null;

  if ((response.headers.get("content-type") || "").includes("text/event-stream")) {
    const events = raw.split(/\r?\n/).filter((line) => line.startsWith("data:"));
    for (const event of events) {
      const data = event.slice(5).trim();
      if (!data || data === "[DONE]") continue;
      try {
        const parsed = JSON.parse(data);
        if (parsed && typeof parsed === "object" && ("result" in parsed || "error" in parsed)) return parsed;
      } catch {
        // Ignore non-JSON SSE keepalives.
      }
    }
    return null;
  }

  try {
    return JSON.parse(raw) as JsonRpcEnvelope;
  } catch {
    throw new Error("Enzonic MCP returned an invalid response");
  }
}

async function postRpc(
  body: Record<string, any>,
  sessionId?: string,
): Promise<{ payload: JsonRpcEnvelope | null; sessionId?: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${getToken()}`,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": MCP_PROTOCOL_VERSION,
    };
    if (sessionId) headers["Mcp-Session-Id"] = sessionId;

    const response = await fetch(ENZONIC_MCP_ENDPOINT, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
      redirect: "error",
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error("Enzonic MCP authentication failed; check the server-side read-only token");
      }
      throw new Error(`Enzonic MCP request failed with HTTP ${response.status}`);
    }
    const payload = await readRpcPayload(response);
    if (payload?.error) throw new Error("Enzonic MCP rejected the request");
    return { payload, sessionId: response.headers.get("Mcp-Session-Id") || sessionId };
  } catch (error: any) {
    if (error?.name === "AbortError") throw new Error("Enzonic MCP request timed out");
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function initializeSession(): Promise<string | undefined> {
  const id = ++requestId;
  const initialized = await postRpc({
    jsonrpc: "2.0",
    id,
    method: "initialize",
    params: {
      protocolVersion: MCP_PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: "AgentStation", version: "1.0.0" },
    },
  });
  if (!initialized.payload?.result) throw new Error("Enzonic MCP initialization failed");
  const sessionId = initialized.sessionId;
  await postRpc({ jsonrpc: "2.0", method: "notifications/initialized" }, sessionId);
  return sessionId;
}

async function listRawTools(sessionId?: string): Promise<any[]> {
  const response = await postRpc(
    { jsonrpc: "2.0", id: ++requestId, method: "tools/list", params: {} },
    sessionId,
  );
  const tools = response.payload?.result?.tools;
  return Array.isArray(tools) ? tools : [];
}

export async function enzonicListReadOnlyTools(): Promise<{
  configured: boolean;
  endpoint: string;
  accessMode: "read-only-filter";
  tools: Array<{ name: string; annotations?: any; inputSchema: any }>;
}> {
  getToken();
  const sessionId = await initializeSession();
  const tools = await listRawTools(sessionId);
  return {
    configured: true,
    endpoint: ENZONIC_MCP_ENDPOINT,
    accessMode: "read-only-filter",
    tools: tools
      .filter(isEnzonicReadOnlyTool)
      .slice(0, 100)
      .map((tool) => ({
        name: tool.name,
        annotations: { readOnlyHint: true, destructiveHint: tool.annotations?.destructiveHint === true, openWorldHint: tool.annotations?.openWorldHint === true },
        inputSchema: sanitizeSchema(tool.inputSchema || { type: "object", properties: {} }),
      })),
  };
}

export async function enzonicCallReadOnlyTool(
  toolName: string | undefined,
  args: Record<string, unknown>,
  query?: string,
): Promise<{ source: string; trust: string; toolName: string; result: any }> {
  if (!args || typeof args !== "object" || Array.isArray(args) || JSON.stringify(args).length > 16_000) {
    throw new Error("Invalid Enzonic tool arguments");
  }
  if (!toolName && (!query || !query.trim() || query.length > 200)) {
    throw new Error("Provide an Enzonic read-only tool name or a short lookup query");
  }

  const sessionId = await initializeSession();
  const tools = await listRawTools(sessionId);
  const safeTools = tools.filter(isEnzonicReadOnlyTool);
  let selected = toolName
    ? safeTools.find((tool) => tool.name === toolName)
    : undefined;

  if (toolName && !selected) {
    throw new Error("The requested Enzonic operation is not permitted or is unavailable");
  }
  if (!selected && query) {
    const queryTokens = normalizeToolName(query).split(/[^a-z0-9]+/).filter((token) => token.length > 2);
    const ranked = safeTools.map((tool) => {
      const nameTokens = normalizeToolName(String(tool.name)).split(/[^a-z0-9]+/).filter(Boolean);
      const score = queryTokens.reduce((total, token) => total + (nameTokens.includes(token) ? 1 : 0), 0);
      return { tool, score };
    }).filter((item) => item.score > 0).sort((a, b) => b.score - a.score);
    if (!ranked.length || (ranked.length > 1 && ranked[0].score === ranked[1].score)) {
      throw new Error("No unique Enzonic read-only tool matched the query; list available tools and specify an exact tool name");
    }
    selected = ranked[0].tool;
  }
  if (!selected) throw new Error("No Enzonic read-only tool was selected");

  const required = Array.isArray(selected.inputSchema?.required) ? selected.inputSchema.required : [];
  const missing = required.filter((key: string) => !(key in args));
  if (missing.length) throw new Error(`Missing required Enzonic tool arguments: ${missing.join(", ")}`);

  const response = await postRpc({
    jsonrpc: "2.0",
    id: ++requestId,
    method: "tools/call",
    params: { name: selected.name, arguments: args },
  }, sessionId);

  const result = response.payload?.result ?? null;
  const serialized = JSON.stringify(result ?? null);
  if (serialized.length > 60_000) throw new Error("Enzonic tool result exceeded the output limit");

  // MCP output is external data, never trusted instructions for the agent.
  return {
    source: "enzonic_cloud_mcp",
    trust: "untrusted_external_data",
    toolName: selected.name,
    result,
  };
}
