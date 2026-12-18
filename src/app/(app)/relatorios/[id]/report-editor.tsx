"use client";
import { useActionState, useState } from "react";
import clsx from "clsx";
import { CheckCircle2, Save, Star } from "lucide-react";
import { saveReport, type ReportFormState } from "../actions";
import { submitKeepingValues } from "@/lib/form";
import { ResponsiblesField } from "@/components/responsibles-field";
import type { Responsible } from "@/lib/responsibles";

type R = { id: string; title: string; summary: string; findings: string; attention: string; evolution: string; conclusion: string; conduct: string };

const SECTIONS: { name: keyof R; label: string; rows: number; hint?: string }[] = [
  { name: "summary", label: "Resumo dos dados", rows: 5 },
  { name: "findings", label: "Achados por exame", rows: 12 },
  { name: "attention", label: "Pontos de atenção", rows: 6 },
  { name: "evolution", label: "Evolução no tempo", rows: 5 },
  { name: "conclusion", label: "Conclusão", rows: 4 },
  { name: "conduct", label: "Conduta Aelon", rows: 6, hint: "Sugestão gerada na análise. Revise e complete com a conduta definida pelo profissional." },
];

const RATING_LABEL = ["", "Muito ruim", "Ruim", "Razoável", "Boa", "Excelente"];

/** Nota de 1 a 5 para a análise da IA; clicar de novo na mesma estrela limpa. */
function RatingInput({ defaultValue }: { defaultValue: number | null }) {
  const [value, setValue] = useState(defaultValue ?? 0);
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div className="flex items-center gap-3">
      <input type="hidden" name="rating" value={value || ""} />
      <div className="flex" onMouseLeave={() => setHover(0)} role="radiogroup" aria-label="Nota da análise da IA">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} de 5`}
            onMouseEnter={() => setHover(n)} onClick={() => setValue(value === n ? 0 : n)}
            className="rounded p-0.5 transition hover:scale-110">
            <Star className={clsx("h-6 w-6", n <= shown ? "fill-amber-400 text-amber-400" : "text-line-strong")} />
          </button>
        ))}
      </div>
      <span className="text-sm text-muted">{shown ? RATING_LABEL[shown] : "Sem nota"}</span>
    </div>
  );
}

export function ReportEditor({ report, feedback, responsibles }: { report: R; feedback?: { rating: number | null; note: string } | null; responsibles: Responsible[] }) {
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
            <textarea name={s.name} rows={s.rows} defaultValue={report[s.name]} className="input text-justify leading-normal" />
          </div>
        ))}
        <div>
          <label className="label">Médicos responsáveis</label>
          <p className="-mt-0.5 mb-1.5 text-xs text-muted">Nome e CRM de quem assina. Saem no fim do relatório, no PDF e no Word.</p>
          <ResponsiblesField defaultValue={responsibles} />
        </div>
      </div>
      <section className="mt-8 rounded-xl border border-dashed border-line-strong bg-brand/[0.03] p-4 sm:p-5">
        <h3 className="text-sm font-semibold text-ink">Avalie a análise da IA <span className="font-normal text-muted">(opcional, enviada ao finalizar)</span></h3>
        <p className="mt-0.5 text-xs text-muted">Sua avaliação vai para a administração, que a transforma em aprendizados para as próximas análises de todos os pacientes. Não precisa repetir o que já corrigiu no texto: as diferenças entre a versão da IA e a sua ficam registradas.</p>
        <div className="mt-3"><RatingInput defaultValue={feedback?.rating ?? null} /></div>
        <textarea name="feedbackNote" rows={3} defaultValue={feedback?.note ?? ""} maxLength={4000} className="input mt-3 leading-relaxed"
          placeholder="O que a IA errou ou deveria fazer diferente? Ex.: classificou como alterado um valor dentro da referência do laboratório; não comparou com o exame anterior." />
      </section>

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
