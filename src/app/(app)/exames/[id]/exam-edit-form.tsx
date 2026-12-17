"use client";
import { useActionState } from "react";
import { Pencil, Save } from "lucide-react";
import { updateExam, type ExamEditState } from "../../pacientes/[id]/exam-actions";
import { EXAM_TYPES } from "../../pacientes/[id]/exam-upload";
import { submitKeepingValues } from "@/lib/form";

type E = { id: string; type: string; date: string; laboratory: string | null; notes: string | null };

/** Correção manual dos dados lidos do arquivo. Já vem aberta quando a identificação falhou. */
export function ExamEditForm({ exam, open, pendingType }: { exam: E; open: boolean; pendingType: boolean }) {
  const [state, action, pending] = useActionState<ExamEditState, FormData>(updateExam, {});
  return (
    <details id="editar" open={open} className="card mb-4 group">
      <summary className="flex cursor-pointer items-center gap-2 px-5 py-3 text-sm font-medium text-brand hover:bg-brand/5">
        <Pencil className="h-4 w-4" />Corrigir tipo, data e laboratório
      </summary>
      <form onSubmit={submitKeepingValues(action)} className="grid gap-4 border-t border-line p-5 sm:grid-cols-2">
        <input type="hidden" name="id" value={exam.id} />
        <div className="sm:col-span-2">
          <label className="label">Tipo de exame *</label>
          <input name="type" list="exam-types" required className="input" defaultValue={pendingType ? "" : exam.type} placeholder="Ex.: Hemograma completo" />
          <datalist id="exam-types">{EXAM_TYPES.map((t) => <option key={t} value={t} />)}</datalist>
        </div>
        <div><label className="label">Data de realização *</label><input name="performedAt" type="date" required className="input" defaultValue={exam.date} max={new Date().toISOString().slice(0, 10)} /></div>
        <div><label className="label">Laboratório</label><input name="laboratory" className="input" defaultValue={exam.laboratory ?? ""} /></div>
        <div className="sm:col-span-2"><label className="label">Observações</label><textarea name="notes" rows={2} className="input" defaultValue={exam.notes ?? ""} /></div>
        <div className="flex items-center justify-end gap-3 sm:col-span-2">
          {state.error && <p className="text-sm text-danger">{state.error}</p>}
          {state.saved && !pending && <p className="text-sm text-success">Salvo.</p>}
          <button className="btn-primary" disabled={pending}><Save className="h-4 w-4" />{pending ? "Salvando…" : "Salvar"}</button>
        </div>
      </form>
    </details>
  );
}
