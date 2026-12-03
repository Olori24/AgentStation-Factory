import crypto from "crypto";
import { GoogleGenAI } from "@google/genai";
import { agentRouterChat, isAgentRouterConfigured } from "./agentRouter";

export interface WorkforceChatOptions {
  model?: string;
  temperature?: number;
  maxTokens?: number;
  system?: string;
  user: string;
}

export async function workforceChat(options: WorkforceChatOptions) {
  if (isAgentRouterConfigured()) return agentRouterChat(options);

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new Error("No workforce AI provider is configured");

  const requestedModel = options.model && /^gemini-/i.test(options.model) ? options.model : undefined;
  const model = requestedModel || process.env.GEMINI_WORKFORCE_MODEL || "gemini-3.8-flash";
  const ai = new GoogleGenAI({ apiKey });
  const prompt = options.system
    ? `${options.system}\n\nUSER TASK:\n${options.user}`
    : options.user;
  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      temperature: options.temperature ?? 0.2,
      maxOutputTokens: options.maxTokens ?? 4000,
    },
  });
  const text = String(response?.text || "").trim();
  if (!text) throw new Error("Gemini returned no text content for the workforce task");

  return {
    text,
    raw: response,
    requestId: crypto.randomUUID(),
    provider: "google-gemini",
    model,
  };
}
