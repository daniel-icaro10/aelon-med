import { getClaudeConfig, getManusConfig } from "@/lib/settings";
import { PageHeader } from "@/components/ui";
import { AgentForm } from "../agent-form";

export const metadata = { title: "Novo agente" };

export default async function NewAgentPage() {
  const [manus, claude] = await Promise.all([getManusConfig(), getClaudeConfig()]);
  return (
    <>
      <PageHeader title="Novo agente" back={{ href: "/agentes", label: "Agentes" }} />
      <AgentForm configured={{ MANUS: Boolean(manus.apiKey), CLAUDE: Boolean(claude.apiKey) }} />
    </>
  );
}
