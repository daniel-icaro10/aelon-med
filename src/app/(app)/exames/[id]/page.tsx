import Link from "next/link";
import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { db } from "@/lib/db";
import { formatBytes, formatDate } from "@/lib/format";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Exame" };

export default async function ExamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const e = await db.exam.findUnique({ where: { id }, include: { patient: { select: { id: true, name: true } } } });
  if (!e) notFound();
  const src = `/api/exams/${e.id}/file`;
  return (
    <>
      <PageHeader
        back={{ href: `/pacientes/${e.patient.id}`, label: e.patient.name }}
        title={e.type}
        subtitle={`Realizado em ${formatDate(e.performedAt)} · ${e.fileName} · ${formatBytes(e.sizeBytes)}`}
        actions={<Link href={`${src}?download`} className="btn-secondary"><Download className="h-4 w-4" />Baixar</Link>}
      />
      {e.notes && <p className="card mb-4 px-5 py-3 text-sm text-muted"><span className="font-medium text-ink">Observações: </span>{e.notes}</p>}
      <div className="card overflow-hidden">
        {e.mimeType === "application/pdf" ? (
          <iframe src={src} title={e.fileName} className="h-[75dvh] w-full" />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt={e.fileName} className="mx-auto max-h-[80dvh] w-auto" />
        )}
      </div>
    </>
  );
}
