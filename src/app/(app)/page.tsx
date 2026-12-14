import Link from "next/link";
import { Users, FileText, BrainCircuit, ClipboardList, Plus, ArrowRight } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { AnalysisBadge, Card, EmptyState, PageHeader, ReportBadge } from "@/components/ui";

export const metadata = { title: "Painel" };

export default async function Dashboard() {
  const user = await requireUser();
  const [patients, exams, analyses, reports, latestReports, running, recentPatients] = await Promise.all([
    db.patient.count(),
    db.exam.count(),
    db.analysis.count({ where: { status: "COMPLETED" } }),
    db.report.count(),
    db.report.findMany({ orderBy: { updatedAt: "desc" }, take: 6, include: { analysis: { include: { patient: { select: { name: true } } } } } }),
    db.analysis.findMany({ where: { status: { in: ["PENDING", "RUNNING"] } }, orderBy: { createdAt: "desc" }, take: 5, include: { patient: { select: { name: true } } } }),
    db.patient.findMany({ orderBy: { updatedAt: "desc" }, take: 5, include: { _count: { select: { exams: true } } } }),
  ]);

  const stats = [
    { label: "Pacientes", value: patients, icon: Users, href: "/pacientes" },
    { label: "Exames anexados", value: exams, icon: FileText, href: "/pacientes" },
    { label: "Análises realizadas", value: analyses, icon: BrainCircuit, href: "/analises" },
    { label: "Relatórios gerados", value: reports, icon: ClipboardList, href: "/analises" },
  ];

  return (
    <>
      <PageHeader
        title={`Olá, ${user.name.split(" ")[0]}`}
        subtitle="Visão geral dos pacientes, exames e análises."
        actions={<Link href="/pacientes/novo" className="btn-primary"><Plus className="h-4 w-4" />Novo paciente</Link>}
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="card group p-4 transition hover:border-brand hover:shadow-md sm:p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-[1.2px] text-brand-soft">{s.label}</p>
              <s.icon className="h-4 w-4 text-brand-soft" />
            </div>
            <p className="mt-3 text-4xl font-bold tabular-nums tracking-[-0.5px] text-brand">{s.value.toLocaleString("pt-BR")}</p>
          </Link>
        ))}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2" title="Últimos relatórios" bodyClassName="p-0"
          actions={<Link href="/analises" className="text-sm font-medium text-brand hover:underline">Ver histórico</Link>}>
          {latestReports.length === 0 ? (
            <EmptyState icon={<ClipboardList className="h-5 w-5" />} title="Nenhum relatório ainda" text="Os relatórios aparecem aqui assim que uma análise for concluída." />
          ) : (
            <ul className="divide-y divide-line">
              {latestReports.map((r) => (
                <li key={r.id}>
                  <Link href={`/relatorios/${r.id}`} className="flex items-center gap-4 px-5 py-3.5 hover:bg-brand/5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand"><ClipboardList className="h-4 w-4" /></div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{r.analysis.patient.name}</p>
                      <p className="text-xs text-muted">Atualizado em {formatDateTime(r.updatedAt)}</p>
                    </div>
                    <ReportBadge status={r.status} />
                    <ArrowRight className="hidden h-4 w-4 text-muted sm:block" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-6">
          <Card title="Análises em andamento" bodyClassName="p-0">
            {running.length === 0 ? (
              <p className="px-5 py-6 text-sm text-muted">Nenhuma análise em andamento.</p>
            ) : (
              <ul className="divide-y divide-line">
                {running.map((a) => (
                  <li key={a.id}>
                    <Link href={`/analises/${a.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-brand/5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{a.patient.name}</p>
                        <p className="text-xs text-muted">{formatDateTime(a.createdAt)}</p>
                      </div>
                      <AnalysisBadge status={a.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Pacientes recentes" bodyClassName="p-0"
            actions={<Link href="/pacientes" className="text-sm font-medium text-brand hover:underline">Todos</Link>}>
            {recentPatients.length === 0 ? (
              <p className="px-5 py-6 text-sm text-muted">Nenhum paciente cadastrado.</p>
            ) : (
              <ul className="divide-y divide-line">
                {recentPatients.map((p) => (
                  <li key={p.id}>
                    <Link href={`/pacientes/${p.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-brand/5">
                      <p className="truncate text-sm font-medium">{p.name}</p>
                      <span className="shrink-0 text-xs text-muted">{p._count.exams} exame{p._count.exams === 1 ? "" : "s"}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
