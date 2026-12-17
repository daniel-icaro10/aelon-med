import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ExternalLink, Loader2, RotateCcw, Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { formatDate, formatDateTime } from "@/lib/format";
import { Alert, AnalysisBadge, Badge, Card, PageHeader } from "@/components/ui";
import { PROVIDER_LABEL } from "@/lib/agents";
import { ConfirmButton } from "@/components/confirm-button";
import { AnalysisPoller } from "./poller";
import { deleteAnalysis, retryAnalysis } from "../actions";

export const metadata = { title: "Análise" };

export default async function AnalysisPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const a = await db.analysis.findUnique({
    where: { id },
    include: { patient: true, report: { select: { id: true } }, exams: { include: { exam: true } }, createdBy: { select: { name: true } } },
  });
  if (!a) notFound();
  if (a.status === "COMPLETED" && a.report) redirect(`/relatorios/${a.report.id}`);
  const exams = a.exams.map((x) => x.exam).sort((x, y) => y.performedAt.getTime() - x.performedAt.getTime());

  return (
    <>
      <AnalysisPoller id={a.id} status={a.status} />
      <PageHeader back={{ href: `/pacientes/${a.patient.id}`, label: a.patient.name }} title="Análise"
        subtitle={`Solicitada em ${formatDateTime(a.createdAt)}${a.createdBy ? ` por ${a.createdBy.name}` : ""}`}
        actions={<>
          <Badge tone={a.provider === "CLAUDE" ? "brand" : "blue"}>{a.agentName ? `${a.agentName} · ` : ""}{PROVIDER_LABEL[a.provider]}</Badge>
          <AnalysisBadge status={a.status} />
        </>} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {(a.status === "PENDING" || a.status === "RUNNING") && (
            <div className="card flex flex-col items-center px-6 py-14 text-center">
              <div className="relative mb-5">
                <div className="absolute inset-0 animate-ping rounded-full bg-brand/30 opacity-60" />
                <div className="relative rounded-full bg-brand/10 p-4 text-brand"><Loader2 className="h-7 w-7 animate-spin" /></div>
              </div>
              <h2 className="text-lg font-semibold">{a.status === "PENDING" ? "Enviando exames para análise…" : `Os exames estão sendo analisados ${a.provider === "CLAUDE" ? "pelo Claude" : "pela Manus"}`}</h2>
              <p className="mt-2 max-w-md text-sm text-muted">
                A leitura costuma levar alguns minutos, conforme a quantidade de arquivos. Você pode sair desta tela: o relatório fica disponível no histórico de análises assim que terminar.
              </p>
              {a.manusTaskUrl && (
                <a href={a.manusTaskUrl} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline">
                  Acompanhar na Manus <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          )}
          {a.status === "FAILED" && (
            <div className="space-y-4">
              <Alert tone="red"><p className="font-medium">A análise não foi concluída.</p><p className="mt-1">{a.error}</p></Alert>
              <div className="flex flex-wrap gap-2">
                <form action={retryAnalysis}><input type="hidden" name="id" value={a.id} /><button className="btn-primary"><RotateCcw className="h-4 w-4" />Tentar novamente</button></form>
                <form action={deleteAnalysis}><input type="hidden" name="id" value={a.id} />
                  <ConfirmButton message="Excluir esta análise?" className="btn-danger"><Trash2 className="h-4 w-4" />Excluir</ConfirmButton>
                </form>
                {a.manusTaskUrl && <a href={a.manusTaskUrl} target="_blank" rel="noreferrer" className="btn-secondary">Abrir na Manus <ExternalLink className="h-3.5 w-3.5" /></a>}
              </div>
            </div>
          )}
          {a.status === "COMPLETED" && !a.report && <Alert tone="amber">Análise concluída sem relatório gerado.</Alert>}
        </div>
        <Card title={`Exames incluídos (${exams.length})`} bodyClassName="p-0">
          <ul className="divide-y divide-line">
            {exams.map((e) => (
              <li key={e.id}><Link href={`/exames/${e.id}`} className="block px-5 py-3 hover:bg-brand/5">
                <p className="text-sm font-medium">{e.type}</p><p className="text-xs text-muted">{formatDate(e.performedAt)} · {e.fileName}</p>
              </Link></li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
