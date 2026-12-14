import { headers } from "next/headers";
import { requireAdmin } from "@/lib/auth";
import { AGENT_PROFILES, getManusConfig, maskKey } from "@/lib/settings";
import { PageHeader } from "@/components/ui";
import { IntegrationForm } from "./integration-form";

export const metadata = { title: "Integração IA" };

export default async function IntegrationPage() {
  await requireAdmin();
  const cfg = await getManusConfig();
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  return (
    <>
      <PageHeader title="Integração com a IA (Manus)" subtitle="Configure a conta Manus que faz a leitura dos exames e gera as análises." />
      <IntegrationForm
        maskedKey={maskKey(cfg.apiKey)}
        baseUrl={cfg.baseUrl}
        agentProfile={cfg.agentProfile}
        instructions={cfg.instructions}
        profiles={AGENT_PROFILES}
        webhookUrl={cfg.webhookToken ? `${origin}/api/webhooks/manus?token=${cfg.webhookToken}` : null}
      />
    </>
  );
}
