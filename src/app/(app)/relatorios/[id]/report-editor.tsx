"use client";
import { useActionState } from "react";
import { CheckCircle2, Save } from "lucide-react";
import { saveReport, type ReportFormState } from "../actions";
import { submitKeepingValues } from "@/lib/form";

type R = { id: string; title: string; summary: string; findings: string; attention: string; evolution: string; conclusion: string; conduct: string };

const SECTIONS: { name: keyof R; label: string; rows: number; hint?: string }[] = [
  { name: "summary", label: "Resumo dos dados", rows: 5 },
  { name: "findings", label: "Achados por exame", rows: 12 },
  { name: "attention", label: "Pontos de atenção", rows: 6 },
  { name: "evolution", label: "Evolução no tempo", rows: 5 },
  { name: "conclusion", label: "Conclusão", rows: 4 },
  { name: "conduct", label: "Conduta Aelon", rows: 6, hint: "Sugestão gerada na análise. Revise e complete com a conduta definida pelo profissional." },
];

export function ReportEditor({ report }: { report: R }) {
  const [state, action, pending] = useActionState<ReportFormState, FormData>(saveReport, {});
  return (
    <form onSubmit={submitKeepingValues(action)} className="card p-5 sm:p-6">
      <input type="hidden" name="id" value={report.id} />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-warn/10 px-4 py-2.5 text-sm text-warn">
        <span>Rascunho gerado automaticamente. Revise e ajuste o texto antes de finalizar.</span>
      </div>
      <div className="space-y-5">
        <div><label className="label">Título</label><input name="title" defaultValue={report.title} className="input font-medium" /></div>
        {SECTIONS.map((s) => (
          <div key={s.name}>
            <label className="label">{s.label}</label>
            {s.hint && <p className="-mt-0.5 mb-1.5 text-xs text-muted">{s.hint}</p>}
            <textarea name={s.name} rows={s.rows} defaultValue={report[s.name]} className="input leading-relaxed" />
          </div>
        ))}
      </div>
      {state.error && <p className="mt-4 rounded-lg bg-danger/10 px-4 py-3 text-sm text-danger">{state.error}</p>}
      {state.saved && !pending && <p className="mt-4 text-sm text-brand">Alterações salvas.</p>}
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button name="intent" value="save" className="btn-secondary" disabled={pending}><Save className="h-4 w-4" />Salvar rascunho</button>
        <button name="intent" value="finalize" className="btn-primary" disabled={pending}
          onClick={(e) => { if (!confirm("Finalizar o relatório? Ele ficará bloqueado para edição (pode ser reaberto depois).")) e.preventDefault(); }}>
          <CheckCircle2 className="h-4 w-4" />Finalizar relatório
        </button>
      </div>
    </form>
  );
}
