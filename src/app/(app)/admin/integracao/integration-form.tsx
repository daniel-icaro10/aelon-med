"use client";
import { useActionState, useState, useTransition } from "react";
import { KeyRound, PlugZap, Save, Copy, Check } from "lucide-react";
import { saveIntegration, testIntegration, type IntegrationState } from "./actions";
import { submitKeepingValues } from "@/lib/form";

type Props = {
  maskedKey: string | null;
  baseUrl: string;
  agentProfile: string;
  instructions: string;
  profiles: readonly { value: string; label: string }[];
  webhookUrl: string | null;
};

export function IntegrationForm(p: Props) {
  const [state, action, pending] = useActionState<IntegrationState, FormData>(saveIntegration, {});
  const [test, setTest] = useState<IntegrationState>({});
  const [testing, startTest] = useTransition();
  const [copied, setCopied] = useState(false);
  const msg = state.ok || state.error ? state : test;

  return (
    <form key={state.ok} onSubmit={submitKeepingValues(action)} className="space-y-6">
      <section className="card p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-brand/10 p-2 text-brand"><KeyRound className="h-5 w-5" /></div>
          <div className="flex-1">
            <h2 className="text-sm font-semibold">Chave da API Manus</h2>
            <p className="mt-0.5 text-sm text-muted">Gere a chave em manus.im › Configurações › Integrações › API. Ela é guardada criptografada e nunca volta para o navegador.</p>
          </div>
        </div>
        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          <div>
            <label className="label">Chave atual</label>
            <div className="input flex items-center justify-between bg-surface-2 font-mono text-xs">
              {p.maskedKey ?? <span className="font-sans text-sm text-warn">Nenhuma chave cadastrada</span>}
              {p.maskedKey && <span className="rounded bg-brand/15 px-1.5 py-0.5 font-sans text-[11px] font-medium text-brand">ativa</span>}
            </div>
          </div>
          <div>
            <label className="label">{p.maskedKey ? "Substituir chave" : "Nova chave"}</label>
            <input name="apiKey" type="password" autoComplete="off" className="input font-mono" placeholder={p.maskedKey ? "Deixe em branco para manter a atual" : "Cole a chave da API"} />
          </div>
        </div>
        {p.maskedKey && (
          <label className="mt-3 inline-flex items-center gap-2 text-sm text-muted">
            <input type="checkbox" name="removeKey" className="accent-danger" /> Remover a chave cadastrada
          </label>
        )}
      </section>

      <section className="card p-5 sm:p-6">
        <h2 className="text-sm font-semibold">Parâmetros da análise</h2>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div>
            <label className="label">Perfil do agente</label>
            <select name="agentProfile" defaultValue={p.agentProfile} className="input">
              {p.profiles.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
            </select>
            <p className="mt-1 text-xs text-muted">Perfis maiores consomem mais créditos da conta Manus.</p>
          </div>
          <div>
            <label className="label">URL da API</label>
            <input name="baseUrl" defaultValue={p.baseUrl} className="input font-mono text-xs" />
            <p className="mt-1 text-xs text-muted">Altere apenas se a Manus indicar outro endereço.</p>
          </div>
          <div className="lg:col-span-2">
            <label className="label">Instruções adicionais para a análise</label>
            <textarea name="instructions" rows={5} defaultValue={p.instructions} className="input"
              placeholder="Ex.: Destaque sempre função renal em pacientes acima de 60 anos. Use linguagem técnica para médicos cardiologistas." />
            <p className="mt-1 text-xs text-muted">Enviadas em toda análise (Manus e Claude), junto com as regras padrão do sistema e o prompt do agente escolhido.</p>
          </div>
        </div>
      </section>

      {p.webhookUrl && (
        <section className="card p-5 sm:p-6">
          <h2 className="text-sm font-semibold">Webhook (opcional)</h2>
          <p className="mt-0.5 text-sm text-muted">Cadastre esta URL em manus.im › Configurações › Desenvolvedores › Webhooks para que o resultado chegue assim que a análise terminar, mesmo sem ninguém com a tela aberta. Sem webhook, o sistema consulta a Manus periodicamente.</p>
          <div className="mt-3 flex gap-2">
            <input readOnly value={p.webhookUrl} className="input font-mono text-xs" />
            <button type="button" className="btn-secondary" onClick={() => { navigator.clipboard.writeText(p.webhookUrl!); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}Copiar
            </button>
          </div>
        </section>
      )}

      {(msg.ok || msg.error) && (
        <p className={`rounded-lg px-4 py-3 text-sm ${msg.ok ? "bg-brand/10 text-brand" : "bg-danger/10 text-danger"}`}>{msg.ok ?? msg.error}</p>
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" className="btn-secondary" disabled={!p.maskedKey || testing}
          onClick={() => startTest(async () => setTest(await testIntegration()))}>
          <PlugZap className="h-4 w-4" />{testing ? "Testando…" : "Testar conexão"}
        </button>
        <button className="btn-primary" disabled={pending}><Save className="h-4 w-4" />{pending ? "Validando…" : "Salvar configuração"}</button>
      </div>
    </form>
  );
}
