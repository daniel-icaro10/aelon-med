import Link from "next/link";
import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { db } from "@/lib/db";
import { formatBytes, formatDate, monthLabel, toDateInput } from "@/lib/format";
import { PENDING_TYPE } from "@/lib/identify";
import { ExamEditForm } from "./exam-edit-form";
import { readStoredFile } from "@/lib/storage";
import { parseCsv } from "@/lib/csv";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Exame" };

export default async function ExamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const e = await db.exam.findUnique({ where: { id }, include: { patient: { select: { id: true, name: true } } } });
  if (!e) notFound();
  const src = `/api/exams/${e.id}/file`;
  const MAX_ROWS = 500;
  const csv = e.mimeType === "text/csv" ? parseCsv((await readStoredFile(e.storageKey)).toString("utf8"), MAX_ROWS + 1) : null;
  return (
    <>
      <PageHeader
        back={{ href: `/pacientes/${e.patient.id}`, label: e.patient.name }}
        title={e.type}
        subtitle={[
          e.category === "WHOOP" ? monthLabel(e.performedAt) : e.identifyStatus === "DONE" ? `Realizado em ${formatDate(e.performedAt)}` : `Enviado em ${formatDate(e.performedAt)}`,
          e.laboratory, e.fileName, formatBytes(e.sizeBytes),
        ].filter(Boolean).join(" · ")}
        actions={<Link href={`${src}?download`} className="btn-secondary"><Download className="h-4 w-4" />Baixar</Link>}
      />
      {e.category === "EXAM" && (
        <ExamEditForm open={e.identifyStatus === "FAILED"} pendingType={e.type === PENDING_TYPE}
          exam={{ id: e.id, type: e.type, date: toDateInput(e.performedAt), laboratory: e.laboratory, notes: e.notes }} />
      )}
      {e.notes && <p className="card mb-4 px-5 py-3 text-sm text-muted"><span className="font-medium text-ink">Observações: </span>{e.notes}</p>}
      <div className="card overflow-hidden">
        {csv ? (
          <div className="max-h-[75dvh] overflow-auto">
            <table className="w-full text-sm">
              <thead className="table-head sticky top-0 bg-surface"><tr>{csv[0]?.map((h, i) => <th key={i} className="whitespace-nowrap px-4 py-2.5">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-line">
                {csv.slice(1, MAX_ROWS + 1).map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="whitespace-nowrap px-4 py-2 tabular-nums">{c}</td>)}</tr>)}
              </tbody>
            </table>
            {csv.length > MAX_ROWS && <p className="px-4 py-3 text-xs text-muted">Mostrando as primeiras {MAX_ROWS} linhas. Baixe o arquivo para ver tudo.</p>}
          </div>
        ) : e.mimeType === "application/pdf" ? (
          <iframe src={src} title={e.fileName} className="h-[75dvh] w-full" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt={e.fileName} className="mx-auto max-h-[80dvh] w-auto" />
        )}
      </div>
    </>
  );
}
