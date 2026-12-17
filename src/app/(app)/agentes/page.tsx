import Link from "next/link";
import { Bot, Plus, Pencil } from "lucide-react";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { PROVIDER_LABEL } from "@/lib/agents";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "Agentes" };

export default async function AgentsPage() {
  const agents = await db.agent.findMany({
    orderBy: [{ active: "desc" }, { name: "asc" }],
    include: { createdBy: { select: { name: true } }, _count: { select: { analyses: true } } },
  });
  return (
    <>
      <PageHeader title="Agentes" subtitle="Cada agente tem um prompt próprio e roda na IA escolhida (Manus ou Claude). Escolha o agente ao pedir uma análise."
        actions={<Link href="/agentes/novo" className="btn-primary"><Plus className="h-4 w-4" />Novo agente</Link>} />
      <Card bodyClassName="p-0">
        {agents.length === 0 ? (
          <EmptyState icon={<Bot className="h-5 w-5" />} title="Nenhum agente criado"
            text="Sem agente, as análises usam o padrão: Manus com as instruções da integração. Crie um agente para ter um prompt próprio e escolher entre Manus e Claude."
            action={<Link href="/agentes/novo" className="btn-primary"><Plus className="h-4 w-4" />Criar o primeiro agente</Link>} />
        ) : (
          <ul className="divide-y divide-line">
            {agents.map((a) => (
              <li key={a.id}>
                <Link href={`/agentes/${a.id}`} className="flex flex-wrap items-center gap-3 px-5 py-4 hover:bg-brand/5">
                  <div className="rounded-lg bg-brand/10 p-2 text-brand"><Bot className="h-5 w-5" /></div>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                      {a.name}
                      <Badge tone={a.provider === "CLAUDE" ? "brand" : "blue"}>{PROVIDER_LABEL[a.provider]}</Badge>
                      {!a.active && <Badge tone="gray">Inativo</Badge>}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted">
                      {a.description || a.prompt.slice(0, 140)}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">{a._count.analyses} análise(s) · atualizado em {formatDate(a.updatedAt)}{a.createdBy ? ` · criado por ${a.createdBy.name}` : ""}</p>
                  </div>
                  <Pencil className="h-4 w-4 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
