"use client";
import Link from "next/link";
import { useActionState } from "react";
import { savePatient, type PatientFormState } from "./actions";
import { submitKeepingValues } from "@/lib/form";

type P = {
  id?: string; name?: string; document?: string | null; birthDate?: string; sex?: string | null; phone?: string | null; email?: string | null;
  address?: string | null; medicalHistory?: string | null; medications?: string | null; allergies?: string | null; notes?: string | null;
};

export function PatientForm({ patient = {} }: { patient?: P }) {
  const [state, action, pending] = useActionState<PatientFormState, FormData>(savePatient, {});
  return (
    <form onSubmit={submitKeepingValues(action)} className="space-y-6">
      {patient.id && <input type="hidden" name="id" value={patient.id} />}
      <section className="card p-5 sm:p-6">
        <h2 className="text-sm font-semibold">Dados pessoais e contato</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="sm:col-span-2 lg:col-span-3"><label className="label">Nome completo *</label><input name="name" required defaultValue={patient.name} className="input" /></div>
          <div><label className="label">CPF / documento</label><input name="document" defaultValue={patient.document ?? ""} className="input" placeholder="000.000.000-00" /></div>
          <div><label className="label">Data de nascimento</label><input name="birthDate" type="date" defaultValue={patient.birthDate} className="input" /></div>
          <div>
            <label className="label">Sexo</label>
            <select name="sex" defaultValue={patient.sex ?? ""} className="input">
              <option value="">Não informado</option><option>Feminino</option><option>Masculino</option><option>Outro</option>
            </select>
          </div>
          <div><label className="label">Telefone</label><input name="phone" defaultValue={patient.phone ?? ""} className="input" placeholder="(00) 00000-0000" /></div>
          <div><label className="label">E-mail</label><input name="email" type="email" defaultValue={patient.email ?? ""} className="input" /></div>
          <div><label className="label">Endereço</label><input name="address" defaultValue={patient.address ?? ""} className="input" /></div>
        </div>
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="text-sm font-semibold">Informações clínicas</h2>
        <p className="mt-0.5 text-xs text-muted">Estes dados são enviados à IA junto com os exames para contextualizar a análise.</p>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div><label className="label">Histórico clínico</label><textarea name="medicalHistory" rows={4} defaultValue={patient.medicalHistory ?? ""} className="input" placeholder="Doenças prévias, cirurgias, histórico familiar…" /></div>
          <div><label className="label">Medicações em uso</label><textarea name="medications" rows={4} defaultValue={patient.medications ?? ""} className="input" placeholder="Nome, dose e frequência" /></div>
          <div><label className="label">Alergias</label><textarea name="allergies" rows={3} defaultValue={patient.allergies ?? ""} className="input" /></div>
          <div><label className="label">Observações</label><textarea name="notes" rows={3} defaultValue={patient.notes ?? ""} className="input" /></div>
        </div>
      </section>

      {state.error && <p className="rounded-lg bg-danger/10 px-4 py-3 text-sm text-danger">{state.error}</p>}
      <div className="flex justify-end gap-2">
        <Link href={patient.id ? `/pacientes/${patient.id}` : "/pacientes"} className="btn-secondary">Cancelar</Link>
        <button className="btn-primary" disabled={pending}>{pending ? "Salvando…" : "Salvar paciente"}</button>
      </div>
    </form>
  );
}
