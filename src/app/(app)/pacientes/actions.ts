"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { deleteStoredFile } from "@/lib/storage";
import { parseDateInput, str } from "@/lib/format";
import { joinItems, splitItems } from "@/lib/list-items";

/** Campo em lista: um item por linha, sem vazios (o navegador envia \r\n). */
const list = (v: FormDataEntryValue | null) => joinItems(splitItems(typeof v === "string" ? v : null)) || null;

/** Texto livre: mantém as quebras de linha, só padroniza \r\n. */
const text = (v: FormDataEntryValue | null) => str(typeof v === "string" ? v.replace(/\r\n?/g, "\n") : null);

export type PatientFormState = { error?: string };

function readPatient(fd: FormData) {
  const document = str(fd.get("document"));
  return {
    name: str(fd.get("name")) ?? "",
    document: document ? document.replace(/[^\dA-Za-z]/g, "") : null,
    birthDate: parseDateInput(fd.get("birthDate")),
    sex: str(fd.get("sex")),
    phone: str(fd.get("phone")),
    email: str(fd.get("email")),
    address: str(fd.get("address")),
    medicalHistory: text(fd.get("medicalHistory")),
    medications: list(fd.get("medications")),
    allergies: list(fd.get("allergies")),
    notes: text(fd.get("notes")),
  };
}

export async function savePatient(_: PatientFormState, fd: FormData): Promise<PatientFormState> {
  await requireUser();
  const id = str(fd.get("id"));
  const data = readPatient(fd);
  if (data.name.length < 3) return { error: "Informe o nome completo do paciente." };
  if (data.document) {
    const dup = await db.patient.findFirst({ where: { document: data.document, ...(id ? { id: { not: id } } : {}) } });
    if (dup) return { error: `Já existe um paciente com este documento: ${dup.name}.` };
  }
  const patient = id ? await db.patient.update({ where: { id }, data }) : await db.patient.create({ data });
  revalidatePath("/pacientes");
  redirect(`/pacientes/${patient.id}`);
}

export async function deletePatient(fd: FormData) {
  await requireUser();
  const id = String(fd.get("id"));
  const exams = await db.exam.findMany({ where: { patientId: id }, select: { storageKey: true } });
  await db.patient.delete({ where: { id } });
  await Promise.all(exams.map((e) => deleteStoredFile(e.storageKey)));
  revalidatePath("/pacientes");
  redirect("/pacientes");
}
