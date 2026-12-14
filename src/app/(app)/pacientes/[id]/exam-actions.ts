"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { deleteStoredFile } from "@/lib/storage";

export async function deleteExam(fd: FormData) {
  await requireUser();
  const exam = await db.exam.delete({ where: { id: String(fd.get("id")) } });
  await deleteStoredFile(exam.storageKey);
  revalidatePath(`/pacientes/${exam.patientId}`);
}
