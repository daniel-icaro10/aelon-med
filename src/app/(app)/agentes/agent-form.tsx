"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import clsx from "clsx";
import { Save } from "lucide-react";
import { saveAgent, type AgentFormState } from "./actions";
import { submitKeepingValues } from "@/lib/form";
import { AGENT_PROMPT_MAX, PROVIDERS } from "@/lib/agents";

type A = { id?: string; name?: string; description?: string | null; provider?: "MANUS" | "CLAUDE"; prompt?: string; active?: boolean };

const EXAMPLE = `Ex.: Você é um agente de cardiologia. Dê atenção especial ao perfil lipídico, PCR ultrassensível, glicemia e hemoglobina glicada. Em "conduct", sugira a periodicidade de reavaliação cardiológica. Use linguagem técnica voltada a cardiologistas.`;

export function AgentForm({ agent = {}, configured }: { agent?: A; configured: Record<"MANUS" | "CLAUDE", boolean> }) {
  const [state, action, pending] = useActionState<AgentFormState, FormData>(saveAgent, {});
  const [provider, setProvider] = useState<"MANUS" | "CLAUDE">(agent.provider ?? "CLAUDE");
  const [len, setLen] = useState(agent.prompt?.length ?? 0);
  return (
    <form onSubmit={submitKeepingValues(action)} className="space-y-6">
      {agent.id && <input type="hidden" name="id" value={agent.id} />}

      <section className="card p-5 sm:p-6">
        <h2 className="text-sm font-semibold">Qual IA vai executar este agente?</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {PROVIDERS.map((p) => (
            <label key={p.value} className={clsx("flex cursor-pointer gap-3 rounded-xl border p-4 transition",
              provider === p.value ? "border-brand bg-brand/5 shadow-[inset_0_0_0_1px_var(--color-brand)]" : "border-line hover:border-brand/60")}>
              <input type="radio" name="provider" value={p.value} checked={provider === p.value} onChange={() => setProvider(p.value)} className="mt-0.5 h-4 w-4 accent-brand" />
              <span className="min-w-0">
                <span className="block text-sm font-semibold">{p.label}</span>
                <span className="mt-0.5 block text-xs text-muted">{p.hint}</span>
                {!configured[p.value] && <span className="mt-1.5 block text-xs font-medium text-warn">Chave ainda não cadastrada em Administração › Integração.</span>}
              </span>
            </label>
          ))}
        </div>
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="text-sm font-semibold">Identificação</h2>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div><label className="label">Nome do agente *</label><input name="name" required maxLength={80} defaultValue={agent.name} className="input" placeholder="Ex.: Cardiologia preventiva" /></div>
          <div><label className="label">Descrição curta</label><input name="description" maxLength={200} defaultValue={agent.description ?? ""} className="input" placeholder="Aparece na escolha do agente ao pedir a análise" /></div>
        </div>
        <label className="mt-4 inline-flex items-center gap-2 text-sm">
          <input type="checkbox" name="active" defaultChecked={agent.active ?? true} className="h-4 w-4 accent-brand" /> Ativo: aparece na hora de pedir uma análise
        </label>
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="text-sm font-semibold">Prompt do agente *</h2>
        <p className="mt-0.5 text-sm text-muted">
          Diga o foco, a especialidade e o estilo do relatório. O sistema já envia os dados do paciente, os laudos, o histórico e as regras de segurança
          (não prescrever, não fechar diagnóstico, usar as faixas de referência do laudo); o prompt complementa essas regras.
        </p>
        <textarea name="prompt" required rows={14} maxLength={AGENT_PROMPT_MAX} defaultValue={agent.prompt} onChange={(e) => setLen(e.target.value.length)}
          className="input mt-4 font-mono text-[13px] leading-relaxed" placeholder={EXAMPLE} />
        <p className={clsx("mt-1 text-right text-xs tabular-nums", len > AGENT_PROMPT_MAX * 0.9 ? "text-warn" : "text-muted")}>{len.toLocaleString("pt-BR")} / {AGENT_PROMPT_MAX.toLocaleString("pt-BR")}</p>
      </section>

      {state.error && <p className="rounded-lg bg-danger/10 px-4 py-3 text-sm text-danger">{state.error}</p>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Link href="/agentes" className="btn-secondary">Cancelar</Link>
        <button className="btn-primary" disabled={pending}><Save className="h-4 w-4" />{pending ? "Salvando…" : "Salvar agente"}</button>
      </div>
    </form>
  );
}
