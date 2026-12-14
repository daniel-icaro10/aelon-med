"use client";
import { useActionState, useState } from "react";
import { BrainCircuit } from "lucide-react";
import { requestAnalysis, type NewAnalysisState } from "../actions";

type Exam = { id: string; type: string; date: string; fileName: string; analyzed: boolean };

export function NewAnalysisForm({ patientId, exams }: { patientId: string; exams: Exam[] }) {
  const [state, action, pending] = useActionState<NewAnalysisState, FormData>(requestAnalysis, {});
  const [selected, setSelected] = useState<string[]>([]);
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  return (
    <form action={action}>
      <input type="hidden" name="patientId" value={patientId} />
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 className="text-sm font-semibold">Selecione os exames para analisar e comparar</h2>
          <button type="button" className="text-sm font-medium text-brand hover:underline"
            onClick={() => setSelected(selected.length === exams.length ? [] : exams.map((e) => e.id))}>
            {selected.length === exams.length ? "Desmarcar todos" : "Marcar todos"}
          </button>
        </div>
        <ul className="divide-y divide-line">
          {exams.map((e) => (
            <li key={e.id}>
              <label className="flex cursor-pointer items-center gap-3 px-5 py-3 hover:bg-brand/5">
                <input type="checkbox" name="examIds" value={e.id} checked={selected.includes(e.id)} onChange={() => toggle(e.id)} className="h-4 w-4 accent-brand" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{e.type}</p>
                  <p className="truncate text-xs text-muted">{e.date} · {e.fileName}</p>
                </div>
                {e.analyzed && <span className="text-xs text-muted">já analisado</span>}
              </label>
            </li>
          ))}
        </ul>
      </div>
      <p className="mt-3 text-xs text-muted">Selecione os exames que deseja comparar. Inclua datas diferentes para ver a evolução. Os valores de análises anteriores deste paciente também são enviados como histórico.</p>
      {state.error && <p className="mt-4 rounded-lg bg-danger/10 px-4 py-3 text-sm text-danger">{state.error}</p>}
      <div className="mt-5 flex justify-end">
        <button className="btn-primary" disabled={pending || selected.length === 0}>
          <BrainCircuit className="h-4 w-4" />{pending ? "Iniciando…" : `Analisar ${selected.length} exame(s)`}
        </button>
      </div>
    </form>
  );
}
