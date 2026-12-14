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
