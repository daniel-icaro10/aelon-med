import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { toDateInput } from "@/lib/format";
import { PageHeader } from "@/components/ui";
import { PatientForm } from "../../patient-form";

export const metadata = { title: "Editar paciente" };

export default async function EditPatientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await db.patient.findUnique({ where: { id } });
  if (!p) notFound();
  return (
    <>
      <PageHeader title="Editar paciente" subtitle={p.name} back={{ href: `/pacientes/${p.id}`, label: "Ficha do paciente" }} />
      <PatientForm patient={{ ...p, birthDate: toDateInput(p.birthDate) }} />
    </>
  );
}
