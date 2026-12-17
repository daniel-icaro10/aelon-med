"use server";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { createAnalysis, startAnalysis, syncAnalysis } from "@/lib/analysis";

export type NewAnalysisState = { error?: string };

export async function requestAnalysis(_: NewAnalysisState, fd: FormData): Promise<NewAnalysisState> {
  const user = await requireUser();
  const patientId = String(fd.get("patientId") ?? "");
  const examIds = fd.getAll("examIds").map(String);
  const agentId = String(fd.get("agentId") ?? "") || null;
  let id: string;
  try {
    id = (await createAnalysis(patientId, examIds, user.id, agentId)).id;
  } catch (e) {
    return { error: (e as Error).message };
  }
  // O envio dos arquivos para a IA (Manus ou Claude) roda depois da resposta, sem travar a tela.
  after(() => startAnalysis(id));
  redirect(`/analises/${id}`);
}

export async function refreshAnalysis(id: string) {
  await requireUser();
  const status = await syncAnalysis(id);
  if (status === "COMPLETED") {
    const report = await db.report.findUnique({ where: { analysisId: id }, select: { id: true } });
    return { status, reportId: report?.id ?? null };
  }
  return { status, reportId: null };
}

export async function retryAnalysis(fd: FormData) {
  await requireUser();
  const id = String(fd.get("id"));
  await db.analysis.update({ where: { id }, data: { status: "PENDING", error: null, manusTaskId: null, manusTaskUrl: null, startedAt: null, completedAt: null } });
  after(() => startAnalysis(id));
  revalidatePath(`/analises/${id}`);
}

export async function deleteAnalysis(fd: FormData) {
  await requireUser();
  const a = await db.analysis.delete({ where: { id: String(fd.get("id")) } });
  redirect(`/pacientes/${a.patientId}`);
}
