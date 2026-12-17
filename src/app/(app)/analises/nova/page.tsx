import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { getClaudeConfig, getManusConfig } from "@/lib/settings";
import { getCurrentUser } from "@/lib/auth";
import { Alert, EmptyState, PageHeader } from "@/components/ui";
import { NewAnalysisForm } from "./new-analysis-form";

export const metadata = { title: "Nova análise" };

export default async function NewAnalysisPage({ searchParams }: { searchParams: Promise<{ paciente?: string }> }) {
  const { paciente } = await searchParams;
  if (!paciente) notFound();
  const [p, cfg, claude, agents, user] = await Promise.all([
    db.patient.findUnique({ where: { id: paciente }, include: { exams: { where: { category: "EXAM" }, orderBy: { performedAt: "desc" }, include: { _count: { select: { analyses: true } } } } } }),
    getManusConfig(),
    getClaudeConfig(),
    db.agent.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, description: true, provider: true } }),
    getCurrentUser(),
  ]);
  if (!p) notFound();
  return (
    <>
      <PageHeader back={{ href: `/pacientes/${p.id}`, label: p.name }} title="Nova análise"
        subtitle="Os exames selecionados e os dados clínicos do paciente são lidos e viram um relatório técnico para revisão." />
      {!cfg.apiKey && !claude.apiKey && (
        <div className="mb-4">
          <Alert tone="amber">
            Nenhuma IA foi configurada ainda (Manus ou Claude).{" "}
            {user?.role === "ADMIN" ? <Link href="/admin/integracao" className="font-medium underline">Configurar agora</Link> : "Peça a um administrador para cadastrar a chave da API."}
          </Alert>
        </div>
      )}
      {p.exams.length === 0 ? (
        <div className="card"><EmptyState title="Este paciente não tem exames" text="Anexe exames na ficha do paciente antes de solicitar a análise."
          action={<Link href={`/pacientes/${p.id}`} className="btn-primary">Ir para a ficha</Link>} /></div>
      ) : (
        <NewAnalysisForm patientId={p.id} agents={agents} configured={{ MANUS: Boolean(cfg.apiKey), CLAUDE: Boolean(claude.apiKey) }} exams={p.exams.map((e) => ({ id: e.id, type: e.type, date: formatDate(e.performedAt), fileName: e.fileName, analyzed: e._count.analyses > 0 }))} />
      )}
    </>
  );
}
