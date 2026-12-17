"use client";
import { useActionState, useState, useTransition } from "react";
import { KeyRound, PlugZap, Save } from "lucide-react";
import { saveClaudeIntegration, testClaudeIntegration, type IntegrationState } from "./actions";
import { submitKeepingValues } from "@/lib/form";

type Opt = readonly { value: string; label: string }[];
type Props = { maskedKey: string | null; keySource: "banco" | "ambiente" | null; model: string; effort: string; models: Opt; efforts: Opt };

export function ClaudeForm(p: Props) {
  const [state, action, pending] = useActionState<IntegrationState, FormData>(saveClaudeIntegration, {});
  const [test, setTest] = useState<IntegrationState>({});
  const [testing, startTest] = useTransition();
  const msg = state.ok || state.error ? state : test;

  return (
    <form key={state.ok} onSubmit={submitKeepingValues(action)} className="space-y-6">
      <section className="card p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-brand/10 p-2 text-brand"><KeyRound className="h-5 w-5" /></div>
          <div className="flex-1">
            <h2 className="text-sm font-semibold">Chave da API do Claude</h2>
            <p className="mt-0.5 text-sm text-muted">Gere a chave em platform.claude.com › API Keys. Ela é guardada criptografada e nunca volta para o navegador. Usada pelos agentes que rodam no Claude.</p>
          </div>
        </div>
        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          <div>
            <label className="label">Chave atual</label>
            <div className="input flex items-center justify-between bg-surface-2 font-mono text-xs">
              {p.maskedKey ?? <span className="font-sans text-sm text-warn">Nenhuma chave cadastrada</span>}
              {p.maskedKey && <span className="rounded bg-brand/15 px-1.5 py-0.5 font-sans text-[11px] font-medium text-brand">{p.keySource === "ambiente" ? "variável ANTHROPIC_API_KEY" : "ativa"}</span>}
            </div>
          </div>
          <div>
            <label className="label">{p.maskedKey ? "Substituir chave" : "Nova chave"}</label>
            <input name="claudeApiKey" type="password" autoComplete="off" className="input font-mono" placeholder={p.maskedKey ? "Deixe em branco para manter a atual" : "sk-ant-…"} />
          </div>
        </div>
        {p.keySource === "banco" && (
          <label className="mt-3 inline-flex items-center gap-2 text-sm text-muted">
            <input type="checkbox" name="removeClaudeKey" className="accent-danger" /> Remover a chave cadastrada
          </label>
        )}
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="text-sm font-semibold">Parâmetros do Claude</h2>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div>
            <label className="label">Modelo</label>
            <select name="claudeModel" defaultValue={p.model} className="input">
              {p.models.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Esforço de raciocínio</label>
            <select name="claudeEffort" defaultValue={p.effort} className="input">
              {p.efforts.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
            </select>
            <p className="mt-1 text-xs text-muted">Mais esforço = leitura mais cuidadosa, mais demorada e mais tokens cobrados.</p>
          </div>
        </div>
      </section>

      {(msg.ok || msg.error) && (
        <p className={`rounded-lg px-4 py-3 text-sm ${msg.ok ? "bg-brand/10 text-brand" : "bg-danger/10 text-danger"}`}>{msg.ok ?? msg.error}</p>
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" className="btn-secondary" disabled={!p.maskedKey || testing}
          onClick={() => startTest(async () => setTest(await testClaudeIntegration()))}>
          <PlugZap className="h-4 w-4" />{testing ? "Testando…" : "Testar conexão"}
        </button>
        <button className="btn-primary" disabled={pending}><Save className="h-4 w-4" />{pending ? "Validando…" : "Salvar configuração do Claude"}</button>
      </div>
    </form>
  );
}
