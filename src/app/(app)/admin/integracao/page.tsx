import { headers } from "next/headers";
import { requireAdmin } from "@/lib/auth";
import { AGENT_PROFILES, CLAUDE_EFFORTS, CLAUDE_MODELS, getClaudeConfig, getManusConfig, maskKey } from "@/lib/settings";
import { PageHeader } from "@/components/ui";
import { IntegrationForm } from "./integration-form";
import { ClaudeForm } from "./claude-form";

export const metadata = { title: "Integração" };

export default async function IntegrationPage() {
  await requireAdmin();
  const [cfg, claude] = await Promise.all([getManusConfig(), getClaudeConfig()]);
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  return (
    <>
      <PageHeader title="Integração" subtitle="Configure as IAs que leem os exames e geram as análises. Cada agente escolhe entre Manus e Claude." />
      <h2 className="mb-3 text-xs font-bold uppercase tracking-[1.5px] text-brand-soft">Manus IA</h2>
      <IntegrationForm
        maskedKey={maskKey(cfg.apiKey)}
        baseUrl={cfg.baseUrl}
        agentProfile={cfg.agentProfile}
        instructions={cfg.instructions}
        profiles={AGENT_PROFILES}
        webhookUrl={cfg.webhookToken ? `${origin}/api/webhooks/manus?token=${cfg.webhookToken}` : null}
      />
      <h2 className="mb-3 mt-10 text-xs font-bold uppercase tracking-[1.5px] text-brand-soft">Claude (Anthropic)</h2>
      <ClaudeForm maskedKey={maskKey(claude.apiKey)} keySource={claude.keySource} model={claude.model} effort={claude.effort} models={CLAUDE_MODELS} efforts={CLAUDE_EFFORTS} />
    </>
  );
}
