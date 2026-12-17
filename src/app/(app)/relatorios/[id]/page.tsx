import Link from "next/link";
import { notFound } from "next/navigation";
import { FileDown, LockOpen, ExternalLink, GitCompareArrows, Star } from "lucide-react";
import { db } from "@/lib/db";
import { age, formatCpf, formatDate, formatDateTime } from "@/lib/format";
import type { AnalysisResult } from "@/lib/analysis-types";
import { Card, PageHeader, ReportBadge } from "@/components/ui";
import { AttentionList, ComparisonTable, ValuesTable } from "@/components/result-view";
import { ReportEditor } from "./report-editor";
import { reopenReport } from "../actions";
import { inlineItems } from "@/lib/list-items";

export const metadata = { title: "Relatório" };

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await db.report.findUnique({
    where: { id },
    include: {
      analysis: { include: { patient: true, exams: { include: { exam: true } } } },
      feedback: true,
      versions: { orderBy: { number: "desc" }, select: { number: true, kind: true, authorName: true, createdAt: true } },
    },
  });
  if (!r) notFound();
  const { patient } = r.analysis;
  const result = r.analysis.result as AnalysisResult | null;
  const exams = r.analysis.exams.map((x) => x.exam).sort((a, b) => b.performedAt.getTime() - a.performedAt.getTime());
  const ctx = (r.analysis.context ?? null) as { lessonIds?: string[]; validatedReportIds?: string[] } | null;
  const flaggedCount = result?.values.filter((v) => v.status !== "normal" && v.status !== "indeterminado").length ?? 0;

  return (
    <>
      <PageHeader
        back={{ href: `/pacientes/${patient.id}`, label: patient.name }}
        title={<span className="flex flex-wrap items-center gap-3">{r.title}<ReportBadge status={r.status} /></span>}
        subtitle={r.status === "FINAL" ? `Finalizado em ${formatDateTime(r.finalizedAt)}${r.finalizedBy ? ` por ${r.finalizedBy}` : ""}` : `Gerado em ${formatDateTime(r.createdAt)} · última edição ${formatDateTime(r.updatedAt)}`}
        actions={
          <>
            {r.status === "FINAL" && (
              <form action={reopenReport}><input type="hidden" name="id" value={r.id} /><button className="btn-secondary"><LockOpen className="h-4 w-4" />Reabrir para edição</button></form>
            )}
            <a href={`/api/reports/${r.id}/pdf`} className="btn-primary"><FileDown className="h-4 w-4" />Exportar PDF</a>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          {r.status === "DRAFT" ? (
            <ReportEditor report={r} feedback={r.feedback} />
          ) : (
            <article className="card space-y-6 p-5 sm:p-8">
              {([["Resumo dos dados", r.summary], ["Achados por exame", r.findings], ["Pontos de atenção", r.attention], ["Evolução no tempo", r.evolution], ["Conclusão", r.conclusion], ["Conduta Aelon", r.conduct || "—"]] as const).map(([h, t]) => (
                <section key={h}>
                  <h2 className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-brand">{h}</h2>
                  <p className="whitespace-pre-line text-[15px] leading-relaxed">{t}</p>
                </section>
              ))}
              <p className="border-t border-line pt-4 text-xs text-muted">Relatório técnico revisado pelo profissional responsável. Não substitui a avaliação clínica.</p>
            </article>
          )}

          {result && exams.length > 1 && (
            <Card title="Comparativo entre os exames" bodyClassName="p-0">
              <ComparisonTable result={result} exams={exams} />
            </Card>
          )}

          {result && (
            <Card title={`Valores fora da referência (${flaggedCount})`} bodyClassName="p-0">
              <ValuesTable result={result} exams={exams} onlyFlagged />
              {result.values.length > flaggedCount && (
                <details className="border-t border-line">
                  <summary className="cursor-pointer px-5 py-3 text-sm font-medium text-brand hover:bg-brand/5">Ver todos os {result.values.length} parâmetros lidos</summary>
                  <ValuesTable result={result} exams={exams} />
                </details>
              )}
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card title="Paciente">
            <Link href={`/pacientes/${patient.id}`} className="font-medium hover:text-brand">{patient.name}</Link>
            <p className="mt-1 text-sm text-muted">{[formatCpf(patient.document), age(patient.birthDate) != null ? `${age(patient.birthDate)} anos` : null, patient.sex].filter(Boolean).join(" · ")}</p>
            {patient.medications && <p className="mt-3 text-sm"><span className="text-muted">Medicações: </span>{inlineItems(patient.medications)}</p>}
          </Card>
          <Card title="Histórico e aprendizado">
            <div className="space-y-4 text-sm">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold">{r.versions.length} {r.versions.length === 1 ? "versão" : "versões"}</p>
                  <p className="text-xs text-muted">{r.versions.length ? `Última: ${r.versions[0].authorName ?? "IA"} · ${formatDateTime(r.versions[0].createdAt)}` : "Anterior ao histórico de versões"}</p>
                </div>
                {r.versions.length > 1 && <Link href={`/relatorios/${r.id}/versoes`} className="btn-secondary px-3 py-1.5 text-xs"><GitCompareArrows className="h-3.5 w-3.5" />Comparar</Link>}
              </div>
              {r.feedback && (r.feedback.rating || r.feedback.note) && (
                <div className="border-t border-line pt-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">Avaliação da IA</p>
                  {r.feedback.rating && (
                    <p className="mt-1 flex items-center gap-0.5" aria-label={`${r.feedback.rating} de 5`}>
                      {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={n <= r.feedback!.rating! ? "h-4 w-4 fill-amber-400 text-amber-400" : "h-4 w-4 text-line-strong"} />)}
                    </p>
                  )}
                  {r.feedback.note && <p className="mt-1 whitespace-pre-line text-muted">{r.feedback.note}</p>}
                </div>
              )}
              {ctx && (
                <div className="border-t border-line pt-4 text-xs text-muted">
                  Esta análise usou {ctx.lessonIds?.length ?? 0} aprendizado(s) da clínica e {ctx.validatedReportIds?.length ?? 0} relatório(s) anteriores validados deste paciente.
                </div>
              )}
            </div>
          </Card>
          {result && <Card title="Pontos de atenção"><AttentionList result={result} /></Card>}
          <Card title={`Exames analisados (${exams.length})`} bodyClassName="p-0">
            <ul className="divide-y divide-line">
              {exams.map((e) => (
                <li key={e.id}><Link href={`/exames/${e.id}`} className="flex items-center justify-between gap-2 px-5 py-3 hover:bg-brand/5">
                  <div className="min-w-0"><p className="truncate text-sm font-medium">{e.type}</p><p className="text-xs text-muted">{formatDate(e.performedAt)}</p></div>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted" />
                </Link></li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
