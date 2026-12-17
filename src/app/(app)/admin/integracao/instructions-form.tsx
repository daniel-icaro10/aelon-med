"use client";
import { useActionState, useState } from "react";
import { MessageSquareText } from "lucide-react";
import { saveInstructions, type IntegrationState } from "./actions";
import { submitKeepingValues } from "@/lib/form";
import { FormFooter } from "./parts";

const MAX = 4000;

export function InstructionsForm({ instructions }: { instructions: string }) {
  const [state, action, pending] = useActionState<IntegrationState, FormData>(saveInstructions, {});
  const [len, setLen] = useState(instructions.length);

  return (
    <form onSubmit={submitKeepingValues(action)} className="card overflow-hidden">
      <header className="flex items-start gap-3.5 border-b border-line px-5 py-4 sm:px-6">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand/15 to-brand/5 text-brand ring-1 ring-brand/15">
          <MessageSquareText className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-ink">Instruções para todas as análises</h2>
          <p className="mt-0.5 text-[13px] text-muted">Enviadas em toda análise, na Manus e no Claude, junto com as regras padrão do sistema e o prompt do agente escolhido.</p>
        </div>
      </header>
      <div className="px-5 py-5 sm:px-6">
        <label className="label" htmlFor="instructions">Instruções adicionais</label>
        <textarea id="instructions" name="instructions" rows={4} maxLength={MAX} defaultValue={instructions} onChange={(e) => setLen(e.target.value.length)}
          className="input min-h-28 leading-relaxed"
          placeholder="Ex.: Destaque sempre a função renal em pacientes acima de 60 anos. Use linguagem técnica para médicos cardiologistas." />
        <p className="mt-1 text-right text-[11px] tabular-nums text-muted">{len.toLocaleString("pt-BR")} / {MAX.toLocaleString("pt-BR")}</p>
      </div>
      <footer className="border-t border-line bg-canvas/60 px-5 py-3.5 sm:px-6">
        <FormFooter msg={state} saving={pending} saveLabel="Salvar instruções" />
      </footer>
    </form>
  );
}
