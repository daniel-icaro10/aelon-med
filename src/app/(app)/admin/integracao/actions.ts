"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import {
  AGENT_PROFILES, CLAUDE_EFFORTS, CLAUDE_MODELS, DEFAULT_BASE_URL, DEFAULT_CLAUDE_EFFORT, DEFAULT_CLAUDE_MODEL,
  getClaudeConfig, getManusConfig, saveClaudeConfig, saveManusConfig,
} from "@/lib/settings";
import { testClaude } from "@/lib/claude";
import { testConnection } from "@/lib/manus";
import { randomToken } from "@/lib/crypto";

export type IntegrationState = { ok?: string; error?: string };

export async function saveIntegration(_: IntegrationState, fd: FormData): Promise<IntegrationState> {
  await requireAdmin();
  const apiKeyRaw = String(fd.get("apiKey") ?? "").trim();
  const remove = fd.get("removeKey") === "on";
  const baseUrl = String(fd.get("baseUrl") ?? "").trim() || DEFAULT_BASE_URL;
  const agentProfile = String(fd.get("agentProfile") ?? "standard");
  if (!AGENT_PROFILES.some((p) => p.value === agentProfile)) return { error: "Perfil de agente inválido." };
  try { new URL(baseUrl); } catch { return { error: "URL da API inválida." }; }

  if (apiKeyRaw) {
    const t = await testConnection({ apiKey: apiKeyRaw, baseUrl });
    if (!t.ok) return { error: `A chave não foi aceita pela Manus. ${t.message}` };
  }
  const current = await getManusConfig();
  await saveManusConfig({
    apiKey: remove ? "" : apiKeyRaw || undefined,
    baseUrl,
    agentProfile,
    // As instruções têm formulário próprio (valem para Manus e Claude).
    instructions: current.instructions,
    webhookToken: current.webhookToken ?? randomToken(24),
  });
  revalidatePath("/admin/integracao");
  return { ok: remove ? "Chave removida." : apiKeyRaw ? "Chave validada e configuração salva." : "Configuração salva." };
}

export async function saveInstructions(_: IntegrationState, fd: FormData): Promise<IntegrationState> {
  await requireAdmin();
  const instructions = String(fd.get("instructions") ?? "").slice(0, 4000);
  const current = await getManusConfig();
  await saveManusConfig({ ...current, apiKey: undefined, instructions, webhookToken: current.webhookToken ?? randomToken(24) });
  revalidatePath("/admin/integracao");
  return { ok: "Instruções salvas." };
}

export async function testIntegration(): Promise<IntegrationState> {
  await requireAdmin();
  const cfg = await getManusConfig();
  if (!cfg.apiKey) return { error: "Nenhuma chave cadastrada." };
  const t = await testConnection({ apiKey: cfg.apiKey, baseUrl: cfg.baseUrl });
  return t.ok ? { ok: "Conexão com a Manus funcionando." } : { error: t.message };
}

// ---------- Claude ----------

export async function saveClaudeIntegration(_: IntegrationState, fd: FormData): Promise<IntegrationState> {
  await requireAdmin();
  const apiKeyRaw = String(fd.get("claudeApiKey") ?? "").trim();
  const remove = fd.get("removeClaudeKey") === "on";
  const model = String(fd.get("claudeModel") ?? DEFAULT_CLAUDE_MODEL);
  const effort = String(fd.get("claudeEffort") ?? DEFAULT_CLAUDE_EFFORT);
  if (!CLAUDE_MODELS.some((m) => m.value === model)) return { error: "Modelo do Claude inválido." };
  if (!CLAUDE_EFFORTS.some((e) => e.value === effort)) return { error: "Nível de esforço inválido." };

  if (apiKeyRaw) {
    const t = await testClaude({ apiKey: apiKeyRaw, model });
    if (!t.ok) return { error: t.message };
  }
  await saveClaudeConfig({ apiKey: remove ? "" : apiKeyRaw || undefined, model, effort });
  revalidatePath("/admin/integracao");
  return { ok: remove ? "Chave do Claude removida." : apiKeyRaw ? "Chave do Claude validada e configuração salva." : "Configuração do Claude salva." };
}

export async function testClaudeIntegration(): Promise<IntegrationState> {
  await requireAdmin();
  const cfg = await getClaudeConfig();
  if (!cfg.apiKey) return { error: "Nenhuma chave do Claude cadastrada." };
  const t = await testClaude({ apiKey: cfg.apiKey, model: cfg.model });
  return t.ok ? { ok: `Conexão com o Claude funcionando (${cfg.model}).` } : { error: t.message };
}
