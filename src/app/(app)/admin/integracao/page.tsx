import { headers } from "next/headers";
import { requireAdmin } from "@/lib/auth";
import { AGENT_PROFILES, CLAUDE_EFFORTS, CLAUDE_MODELS, getClaudeConfig, getManusConfig, maskKey } from "@/lib/settings";
import { PageHeader } from "@/components/ui";
import { IntegrationForm } from "./integration-form";
import { ClaudeForm } from "./claude-form";
import { InstructionsForm } from "./instructions-form";

export const metadata = { title: "Integração" };

export default async function IntegrationPage() {
  await requireAdmin();
  const [cfg, claude] = await Promise.all([getManusConfig(), getClaudeConfig()]);
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  return (
    <>
      <PageHeader title="Integração" subtitle="Conecte as IAs que leem os exames e geram as análises. Cada agente escolhe entre Manus e Claude." />
      <div className="grid items-stretch gap-6 xl:grid-cols-2">
        <IntegrationForm
          maskedKey={maskKey(cfg.apiKey)}
          baseUrl={cfg.baseUrl}
          agentProfile={cfg.agentProfile}
          profiles={AGENT_PROFILES}
          webhookUrl={cfg.webhookToken ? `${origin}/api/webhooks/manus?token=${cfg.webhookToken}` : null}
        />
        <ClaudeForm maskedKey={maskKey(claude.apiKey)} keySource={claude.keySource} model={claude.model} effort={claude.effort} models={CLAUDE_MODELS} efforts={CLAUDE_EFFORTS} />
      </div>
      <div className="mt-6">
        <InstructionsForm instructions={cfg.instructions} />
      </div>
    </>
  );
}
