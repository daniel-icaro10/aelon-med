"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { REPORT_FIELDS, normalizeText, recordVersion, type ReportText } from "@/lib/learning";
import { responsiblesFromForm } from "@/lib/responsibles";

export type ReportFormState = { error?: string; saved?: number };

export async function saveReport(_: ReportFormState, fd: FormData): Promise<ReportFormState> {
  const user = await requireUser();
  const id = String(fd.get("id"));
  const finalize = fd.get("intent") === "finalize";
  const report = await db.report.findUnique({ where: { id }, include: { analysis: { select: { agentId: true, provider: true } } } });
  if (!report) return { error: "Relatório não encontrado." };
  if (report.status === "FINAL") return { error: "Relatório já finalizado. Reabra para editar." };
  const data = Object.fromEntries(REPORT_FIELDS.map((f) => [f, normalizeText(String(fd.get(f) ?? "")).trim()])) as ReportText;
  if (!data.title) return { error: "Informe o título do relatório." };
  const responsibles = responsiblesFromForm(fd);

  // Avaliação da IA: opcional, só vale na finalização.
  const ratingRaw = Number(fd.get("rating") ?? 0);
  const rating = Number.isInteger(ratingRaw) && ratingRaw >= 1 && ratingRaw <= 5 ? ratingRaw : null;
  const note = normalizeText(String(fd.get("feedbackNote") ?? "")).trim().slice(0, 4000);

  await db.$transaction(async (tx) => {
    // Relatórios de antes do histórico não têm a versão da IA: a primeira gravação vira a base.
    await tx.report.update({
      where: { id },
      data: { ...data, responsibles, ...(finalize ? { status: "FINAL", finalizedAt: new Date(), finalizedBy: user.name } : {}) },
    });
    await recordVersion(tx, id, finalize ? "FINAL" : "SAVED", data, user.name);
    if (finalize && (rating || note)) {
      const fb = { rating, note, authorName: user.name, agentId: report.analysis.agentId, provider: report.analysis.provider };
      await tx.analysisFeedback.upsert({
        where: { reportId: id },
        create: { reportId: id, ...fb },
        // Nova avaliação depois de reabrir volta para a fila de revisão.
        update: { ...fb, status: "PENDING" },
      });
    }
  });
  revalidatePath(`/relatorios/${id}`);
  if (finalize) revalidatePath("/admin/aprendizados");
  return { saved: Date.now() };
}

export async function reopenReport(fd: FormData) {
  await requireUser();
  const id = String(fd.get("id"));
  await db.report.update({ where: { id }, data: { status: "DRAFT", finalizedAt: null, finalizedBy: null } });
  revalidatePath(`/relatorios/${id}`);
}
