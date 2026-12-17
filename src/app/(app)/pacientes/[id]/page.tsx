import Link from "next/link";
import { notFound } from "next/navigation";
import { BrainCircuit, FileDown, Pencil, Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { age, formatCpf, formatDate, formatDateTime } from "@/lib/format";
import { AnalysisBadge, Card, DefinitionList, EmptyState, PageHeader, ReportBadge } from "@/components/ui";
import { ConfirmButton } from "@/components/confirm-button";
import { ExamUpload } from "./exam-upload";
import { MonthlyFiles, type MonthlyItem } from "./monthly-files";
import { IdentificationPoller } from "./identification-poller";
import { deletePatient } from "../actions";
import { splitItems } from "@/lib/list-items";

export default async function PatientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await db.patient.findUnique({
    where: { id },
    include: {
      exams: { orderBy: { performedAt: "desc" }, include: { _count: { select: { analyses: true } } } },
      analyses: { orderBy: { createdAt: "desc" }, include: { report: true, _count: { select: { exams: true } }, createdBy: { select: { name: true } } } },
    },
  });
  if (!p) notFound();
  const years = age(p.birthDate);
  const toItem = (e: (typeof p.exams)[number]): MonthlyItem => ({
    id: e.id, type: e.type, date: e.performedAt.toISOString(), fileName: e.fileName, sizeBytes: e.sizeBytes,
    mimeType: e.mimeType, notes: e.notes, analyzed: e._count.analyses > 0,
    laboratory: e.laboratory, identifyStatus: e.identifyStatus, identifyError: e.identifyError,
  });
  const identifying = p.exams.filter((e) => e.identifyStatus === "PENDING" || e.identifyStatus === "RUNNING").length;
  const exams = p.exams.filter((e) => e.category === "EXAM").map(toItem);
  const whoop = p.exams.filter((e) => e.category === "WHOOP").map(toItem);

  return (
    <>
      <IdentificationPoller patientId={p.id} pending={identifying} />
      <PageHeader
        back={{ href: "/pacientes", label: "Pacientes" }}
        title={p.name}
        subtitle={[formatCpf(p.document), years != null ? `${years} anos` : null, p.sex].filter(Boolean).join(" · ")}
        actions={
          <>
            <Link href={`/pacientes/${p.id}/editar`} className="btn-secondary"><Pencil className="h-4 w-4" />Editar</Link>
            <Link href={`/analises/nova?paciente=${p.id}`} className="btn-primary"><BrainCircuit className="h-4 w-4" />Nova análise</Link>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card title={`Exames (${exams.length})`} bodyClassName="p-0"
            actions={
              <div className="flex flex-wrap justify-end gap-2">
                {exams.length > 0 && <a href={`/api/patients/${p.id}/planilha`} className="btn-secondary"><FileDown className="h-4 w-4" />Exportar planilha</a>}
                <ExamUpload patientId={p.id} />
              </div>
            }>
            <MonthlyFiles items={exams} emptyTitle="Nenhum exame neste período" emptyText="Anexe laudos em PDF ou imagens (JPG/PNG) para análise." />
          </Card>

          <Card title={`WHOOP (${whoop.length})`} actions={<ExamUpload patientId={p.id} category="WHOOP" />} bodyClassName="p-0">
            <MonthlyFiles items={whoop} showDate={false} emptyTitle="Nenhum dado do WHOOP neste período" emptyText="Anexe todo mês a exportação do WHOOP (CSV, PDF ou imagem)." />
          </Card>

          <Card title={`Análises e relatórios (${p.analyses.length})`} bodyClassName="p-0">
            {p.analyses.length === 0 ? (
              <EmptyState icon={<BrainCircuit className="h-5 w-5" />} title="Nenhuma análise" text="Após anexar exames, clique em Nova análise para gerar o relatório."
                action={exams.length > 0 && <Link href={`/analises/nova?paciente=${p.id}`} className="btn-primary">Nova análise</Link>} />
            ) : (
              <ul className="divide-y divide-line">
                {p.analyses.map((a) => (
                  <li key={a.id}>
                    <Link href={a.report ? `/relatorios/${a.report.id}` : `/analises/${a.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3.5 hover:bg-brand/5">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">Análise de {formatDateTime(a.createdAt)}</p>
                        <p className="text-xs text-muted">{a._count.exams} exame(s){a.createdBy ? ` · por ${a.createdBy.name}` : ""}</p>
                      </div>
                      <AnalysisBadge status={a.status} />
                      {a.report && <ReportBadge status={a.report.status} />}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Dados do paciente">
            <DefinitionList items={[
              ["Nascimento", formatDate(p.birthDate)],
              ["Sexo", p.sex],
              ["Telefone", p.phone],
              ["E-mail", p.email],
              ["Endereço", p.address],
              ["Cadastrado em", formatDate(p.createdAt)],
            ]} />
          </Card>
          <Card title="Informações clínicas">
            <div className="space-y-4">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted">Histórico clínico</p>
                <p className="mt-0.5 whitespace-pre-line break-words text-sm">{p.medicalHistory || "—"}</p>
              </div>
              {([["Medicações em uso", p.medications], ["Alergias", p.allergies]] as const).map(([k, v]) => {
                const items = splitItems(v);
                return (
                  <div key={k}>
                    <p className="text-xs font-medium uppercase tracking-wide text-muted">{k}</p>
                    {items.length === 0 ? <p className="mt-0.5 text-sm">—</p> : (
                      <ul className="mt-1 space-y-1 text-sm">
                        {items.map((it, i) => <li key={i} className="flex gap-2"><span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-brand" /><span className="min-w-0 break-words">{it}</span></li>)}
                      </ul>
                    )}
                  </div>
                );
              })}
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted">Observações</p>
                <p className="mt-0.5 whitespace-pre-line text-sm">{p.notes || "—"}</p>
              </div>
            </div>
          </Card>
          <form action={deletePatient} className="text-right">
            <input type="hidden" name="id" value={p.id} />
            <ConfirmButton message="Excluir o paciente, todos os exames, análises e relatórios? Esta ação não pode ser desfeita." className="btn-danger">
              <Trash2 className="h-4 w-4" />Excluir paciente
            </ConfirmButton>
          </form>
        </div>
      </div>
    </>
  );
}
