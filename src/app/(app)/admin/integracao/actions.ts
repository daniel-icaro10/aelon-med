"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { AGENT_PROFILES, DEFAULT_BASE_URL, getManusConfig, saveManusConfig } from "@/lib/settings";
import { testConnection } from "@/lib/manus";
import { randomToken } from "@/lib/crypto";

export type IntegrationState = { ok?: string; error?: string };

export async function saveIntegration(_: IntegrationState, fd: FormData): Promise<IntegrationState> {
  await requireAdmin();
  const apiKeyRaw = String(fd.get("apiKey") ?? "").trim();
  const remove = fd.get("removeKey") === "on";
  const baseUrl = String(fd.get("baseUrl") ?? "").trim() || DEFAULT_BASE_URL;
  const agentProfile = String(fd.get("agentProfile") ?? "standard");
  const instructions = String(fd.get("instructions") ?? "").slice(0, 4000);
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
    instructions,
    webhookToken: current.webhookToken ?? randomToken(24),
  });
  revalidatePath("/admin/integracao");
  return { ok: remove ? "Chave removida." : apiKeyRaw ? "Chave validada e configuração salva." : "Configuração salva." };
}

export async function testIntegration(): Promise<IntegrationState> {
  await requireAdmin();
  const cfg = await getManusConfig();
  if (!cfg.apiKey) return { error: "Nenhuma chave cadastrada." };
  const t = await testConnection({ apiKey: cfg.apiKey, baseUrl: cfg.baseUrl });
  return t.ok ? { ok: "Conexão com a Manus funcionando." } : { error: t.message };
}
