import Link from "next/link";
import { FileSearch } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { formatDateTime, parseDateInput } from "@/lib/format";
import { AnalysisBadge, Card, EmptyState, PageHeader, ReportBadge } from "@/components/ui";

export const metadata = { title: "Análises e relatórios" };

export default async function AnalysesPage({ searchParams }: { searchParams: Promise<{ paciente?: string; de?: string; ate?: string; status?: string }> }) {
  const sp = await searchParams;
  const from = parseDateInput(sp.de ?? null);
  const to = parseDateInput(sp.ate ?? null);
  const where: Prisma.AnalysisWhereInput = {};
  if (sp.paciente) where.patientId = sp.paciente;
  if (from || to) where.createdAt = { ...(from ? { gte: new Date(`${sp.de}T00:00:00-03:00`) } : {}), ...(to ? { lte: new Date(`${sp.ate}T23:59:59.999-03:00`) } : {}) };
  if (sp.status === "final") where.report = { status: "FINAL" };
  else if (sp.status === "rascunho") where.report = { status: "DRAFT" };
  else if (sp.status === "andamento") where.status = { in: ["PENDING", "RUNNING"] };
  else if (sp.status === "falha") where.status = "FAILED";

  const [rows, patients] = await Promise.all([
    db.analysis.findMany({
      where, orderBy: { createdAt: "desc" }, take: 300,
      include: { patient: { select: { id: true, name: true } }, report: { select: { id: true, status: true, updatedAt: true } }, _count: { select: { exams: true } } },
    }),
    db.patient.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const filtered = Boolean(sp.paciente || sp.de || sp.ate || sp.status);

  return (
    <>
      <PageHeader title="Análises e relatórios" subtitle="Histórico de todas as análises realizadas. Abra qualquer relatório para revisar ou exportar." />
      <form className="card mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto] lg:items-end">
        <div><label className="label">Paciente</label>
          <select name="paciente" defaultValue={sp.paciente ?? ""} className="input"><option value="">Todos os pacientes</option>{patients.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        </div>
        <div><label className="label">De</label><input type="date" name="de" defaultValue={sp.de} className="input" /></div>
        <div><label className="label">Até</label><input type="date" name="ate" defaultValue={sp.ate} className="input" /></div>
        <div><label className="label">Situação</label>
          <select name="status" defaultValue={sp.status ?? ""} className="input">
            <option value="">Todas</option><option value="final">Relatório finalizado</option><option value="rascunho">Relatório em rascunho</option><option value="andamento">Em andamento</option><option value="falha">Com falha</option>
          </select>
        </div>
        <div className="flex gap-2 sm:col-span-2 lg:col-span-1">
          <button className="btn-primary flex-1 lg:flex-none">Filtrar</button>
          {filtered && <Link href="/analises" className="btn-secondary">Limpar</Link>}
        </div>
      </form>

      <Card bodyClassName="p-0">
        {rows.length === 0 ? (
          <EmptyState icon={<FileSearch className="h-5 w-5" />} title="Nenhuma análise encontrada" text={filtered ? "Ajuste os filtros para ver outros resultados." : "Solicite uma análise a partir da ficha de um paciente."} />
        ) : (
          <>
            <table className="hidden w-full text-sm md:table">
              <thead className="table-head"><tr><th className="px-5 py-3">Data</th><th className="px-5 py-3">Paciente</th><th className="px-5 py-3 text-center">Exames</th><th className="px-5 py-3">Análise</th><th className="px-5 py-3">Relatório</th><th /></tr></thead>
              <tbody className="divide-y divide-line">
                {rows.map((a) => (
                  <tr key={a.id} className="hover:bg-brand/5">
                    <td className="px-5 py-3 tabular-nums text-muted">{formatDateTime(a.createdAt)}</td>
                    <td className="px-5 py-3"><Link href={`/pacientes/${a.patient.id}`} className="font-medium hover:text-brand">{a.patient.name}</Link></td>
                    <td className="px-5 py-3 text-center tabular-nums">{a._count.exams}</td>
                    <td className="px-5 py-3"><AnalysisBadge status={a.status} /></td>
                    <td className="px-5 py-3">{a.report ? <ReportBadge status={a.report.status} /> : <span className="text-muted">—</span>}</td>
                    <td className="px-5 py-3 text-right">
                      <Link href={a.report ? `/relatorios/${a.report.id}` : `/analises/${a.id}`} className="text-sm font-medium text-brand hover:underline">{a.report ? "Abrir relatório" : "Ver análise"}</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="divide-y divide-line md:hidden">
              {rows.map((a) => (
                <li key={a.id}>
                  <Link href={a.report ? `/relatorios/${a.report.id}` : `/analises/${a.id}`} className="block px-4 py-3.5">
                    <div className="flex items-center justify-between gap-2"><p className="truncate font-medium">{a.patient.name}</p><AnalysisBadge status={a.status} /></div>
                    <div className="mt-1 flex items-center justify-between gap-2 text-xs text-muted"><span>{formatDateTime(a.createdAt)} · {a._count.exams} exame(s)</span>{a.report && <ReportBadge status={a.report.status} />}</div>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
    </>
  );
}
