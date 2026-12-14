"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";

export type ReportFormState = { error?: string; saved?: number };

const FIELDS = ["title", "summary", "findings", "attention", "evolution", "conclusion", "conduct"] as const;

export async function saveReport(_: ReportFormState, fd: FormData): Promise<ReportFormState> {
  const user = await requireUser();
  const id = String(fd.get("id"));
  const finalize = fd.get("intent") === "finalize";
  const report = await db.report.findUnique({ where: { id } });
  if (!report) return { error: "Relatório não encontrado." };
  if (report.status === "FINAL") return { error: "Relatório já finalizado. Reabra para editar." };
  const data = Object.fromEntries(FIELDS.map((f) => [f, String(fd.get(f) ?? "").trim()])) as Record<(typeof FIELDS)[number], string>;
  if (!data.title) return { error: "Informe o título do relatório." };
  await db.report.update({
    where: { id },
    data: { ...data, ...(finalize ? { status: "FINAL", finalizedAt: new Date(), finalizedBy: user.name } : {}) },
  });
  revalidatePath(`/relatorios/${id}`);
  return { saved: Date.now() };
}

export async function reopenReport(fd: FormData) {
  await requireUser();
  const id = String(fd.get("id"));
  await db.report.update({ where: { id }, data: { status: "DRAFT", finalizedAt: null, finalizedBy: null } });
  revalidatePath(`/relatorios/${id}`);
}
