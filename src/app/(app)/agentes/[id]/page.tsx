import { notFound } from "next/navigation";
import { Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { getClaudeConfig, getManusConfig } from "@/lib/settings";
import { PageHeader } from "@/components/ui";
import { ConfirmButton } from "@/components/confirm-button";
import { AgentForm } from "../agent-form";
import { deleteAgent } from "../actions";

export const metadata = { title: "Editar agente" };

export default async function EditAgentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [agent, manus, claude] = await Promise.all([db.agent.findUnique({ where: { id } }), getManusConfig(), getClaudeConfig()]);
  if (!agent) notFound();
  return (
    <>
      <PageHeader title={agent.name} back={{ href: "/agentes", label: "Agentes" }}
        actions={
          <form action={deleteAgent}>
            <input type="hidden" name="id" value={agent.id} />
            <ConfirmButton message={`Excluir o agente "${agent.name}"? As análises já feitas com ele continuam no histórico.`} className="btn-danger">
              <Trash2 className="h-4 w-4" />Excluir
            </ConfirmButton>
          </form>
        } />
      <AgentForm agent={agent} configured={{ MANUS: Boolean(manus.apiKey), CLAUDE: Boolean(claude.apiKey) }} />
    </>
  );
}
