"use server";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { deleteStoredFile } from "@/lib/storage";
import { parseDateInput, str } from "@/lib/format";
import { startIdentification, syncPatientIdentifications } from "@/lib/identify";

export async function deleteExam(fd: FormData) {
  await requireUser();
  const exam = await db.exam.delete({ where: { id: String(fd.get("id")) } });
  await deleteStoredFile(exam.storageKey);
  revalidatePath(`/pacientes/${exam.patientId}`);
}

/** Chamada pela ficha enquanto há exames sendo identificados. Devolve quantos ainda faltam. */
export async function refreshIdentifications(patientId: string) {
  await requireUser();
  return syncPatientIdentifications(patientId);
}

export async function retryIdentification(fd: FormData) {
  await requireUser();
  const exam = await db.exam.update({ where: { id: String(fd.get("id")) }, data: { identifyStatus: "PENDING", identifyError: null, identifyTaskId: null } });
  after(() => startIdentification([exam.id]));
  revalidatePath(`/pacientes/${exam.patientId}`);
}

export type ExamEditState = { error?: string; saved?: number };

/** Correção manual de tipo, data e laboratório (quando a identificação falha ou erra). */
export async function updateExam(_: ExamEditState, fd: FormData): Promise<ExamEditState> {
  await requireUser();
  const id = String(fd.get("id"));
  const type = str(fd.get("type"));
  const performedAt = parseDateInput(fd.get("performedAt"));
  if (!type) return { error: "Informe o tipo do exame." };
  if (!performedAt) return { error: "Informe a data de realização." };
  const exam = await db.exam.update({
    where: { id },
    data: { type, performedAt, laboratory: str(fd.get("laboratory")), notes: str(fd.get("notes")), identifyStatus: "DONE", identifyError: null },
  });
  revalidatePath(`/exames/${id}`);
  revalidatePath(`/pacientes/${exam.patientId}`);
  return { saved: Date.now() };
}
