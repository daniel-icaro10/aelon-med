import "server-only";
import { db } from "./db";
import { decrypt, encrypt } from "./crypto";

export const AGENT_PROFILES = [
  { value: "lite", label: "Lite: mais rápido e econômico" },
  { value: "standard", label: "Standard: equilíbrio (padrão)" },
  { value: "max", label: "Max: análise mais profunda" },
] as const;

export type ManusConfig = {
  apiKey: string | null;
  baseUrl: string;
  agentProfile: string;
  instructions: string;
  webhookToken: string | null;
};

const K = {
  apiKey: "manus.apiKey",
  baseUrl: "manus.baseUrl",
  agentProfile: "manus.agentProfile",
  instructions: "manus.instructions",
  webhookToken: "manus.webhookToken",
} as const;

export const DEFAULT_BASE_URL = "https://api.manus.ai";

export async function getManusConfig(): Promise<ManusConfig> {
  const rows = await db.setting.findMany({ where: { key: { in: Object.values(K) } } });
  const get = (k: string) => rows.find((r) => r.key === k)?.value ?? null;
  const enc = get(K.apiKey);
  let apiKey: string | null = null;
  if (enc) {
    try { apiKey = decrypt(enc); } catch { apiKey = null; }
  }
  return {
    apiKey,
    baseUrl: get(K.baseUrl) || DEFAULT_BASE_URL,
    agentProfile: get(K.agentProfile) || "standard",
    instructions: get(K.instructions) || "",
    webhookToken: get(K.webhookToken),
  };
}

export async function saveManusConfig(input: {
  apiKey?: string | null; // undefined = manter; "" = remover
  baseUrl: string;
  agentProfile: string;
  instructions: string;
  webhookToken?: string | null;
}) {
  const upsert = (key: string, value: string) =>
    db.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
  const ops = [
    upsert(K.baseUrl, input.baseUrl || DEFAULT_BASE_URL),
    upsert(K.agentProfile, input.agentProfile),
    upsert(K.instructions, input.instructions),
  ];
  if (input.apiKey === "") ops.push(db.setting.deleteMany({ where: { key: K.apiKey } }) as never);
  else if (input.apiKey) ops.push(upsert(K.apiKey, encrypt(input.apiKey)));
  if (input.webhookToken) ops.push(upsert(K.webhookToken, input.webhookToken));
  await db.$transaction(ops);
}

export function maskKey(key: string | null) {
  if (!key) return null;
  return key.length <= 8 ? "••••" : `${key.slice(0, 4)}••••••••${key.slice(-4)}`;
}

// ---------- Claude (Anthropic) ----------

export const CLAUDE_MODELS = [
  { value: "claude-opus-5-5", label: "Claude Opus 5.5: análise mais completa (padrão)" },
  { value: "claude-sonnet-5-5", label: "Claude Sonnet 5.5: equilíbrio entre custo e profundidade" },
  { value: "claude-haiku-5-5", label: "Claude Haiku 5.5: mais rápido e econômico" },
] as const;
export const DEFAULT_CLAUDE_MODEL = "claude-opus-5-5";

export const CLAUDE_EFFORTS = [
  { value: "medium", label: "Média: mais rápida" },
  { value: "high", label: "Alta: equilíbrio (padrão)" },
  { value: "xhigh", label: "Muito alta: mais cuidadosa e mais cara" },
] as const;
export const DEFAULT_CLAUDE_EFFORT = "high";

export type ClaudeConfig = {
  apiKey: string | null;
  /** "banco" quando a chave foi cadastrada na tela; "ambiente" quando vem de ANTHROPIC_API_KEY. */
  keySource: "banco" | "ambiente" | null;
  model: string;
  effort: string;
};

const C = { apiKey: "claude.apiKey", model: "claude.model", effort: "claude.effort" } as const;

export async function getClaudeConfig(): Promise<ClaudeConfig> {
  const rows = await db.setting.findMany({ where: { key: { in: Object.values(C) } } });
  const get = (k: string) => rows.find((r) => r.key === k)?.value ?? null;
  let apiKey: string | null = null;
  const enc = get(C.apiKey);
  if (enc) {
    try { apiKey = decrypt(enc); } catch { apiKey = null; }
  }
  const envKey = process.env.ANTHROPIC_API_KEY?.trim() || null;
  const model = get(C.model);
  const effort = get(C.effort);
  return {
    apiKey: apiKey ?? envKey,
    keySource: apiKey ? "banco" : envKey ? "ambiente" : null,
    model: CLAUDE_MODELS.some((m) => m.value === model) ? model! : DEFAULT_CLAUDE_MODEL,
    effort: CLAUDE_EFFORTS.some((e) => e.value === effort) ? effort! : DEFAULT_CLAUDE_EFFORT,
  };
}

export async function saveClaudeConfig(input: { apiKey?: string | null; model: string; effort: string }) {
  const upsert = (key: string, value: string) =>
    db.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
  const ops = [upsert(C.model, input.model), upsert(C.effort, input.effort)];
  if (input.apiKey === "") ops.push(db.setting.deleteMany({ where: { key: C.apiKey } }) as never);
  else if (input.apiKey) ops.push(upsert(C.apiKey, encrypt(input.apiKey)));
  await db.$transaction(ops);
}
