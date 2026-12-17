"use client";
import { useActionState, useState, useTransition } from "react";
import { Check, ChevronDown, Copy, Sparkles } from "lucide-react";
import { saveIntegration, testIntegration, type IntegrationState } from "./actions";
import { submitKeepingValues } from "@/lib/form";
import { FormFooter, KeyField, OptionCards, ProviderCard } from "./parts";

type Props = {
  maskedKey: string | null;
  baseUrl: string;
  agentProfile: string;
  profiles: readonly { value: string; label: string }[];
  webhookUrl: string | null;
};

export function IntegrationForm(p: Props) {
  const [state, action, pending] = useActionState<IntegrationState, FormData>(saveIntegration, {});
  const [test, setTest] = useState<IntegrationState>({});
  const [shown, setShown] = useState<"save" | "test">("save");
  const [testing, startTest] = useTransition();
  const [copied, setCopied] = useState(false);
  const submit = submitKeepingValues(action);

  return (
    <form key={state.ok} onSubmit={(e) => { setShown("save"); submit(e); }} className="flex">
      <ProviderCard id="manus" icon={<Sparkles className="h-5 w-5" />} name="Manus" tagline="Agente autônomo: lê os arquivos dos exames e devolve a análise estruturada."
        status={p.maskedKey ? "on" : "off"}
        footer={<FormFooter msg={shown === "test" ? test : state} saving={pending} canTest={!!p.maskedKey} testing={testing}
          onTest={() => { setShown("test"); startTest(async () => setTest(await testIntegration())); }} />}>
        <KeyField name="apiKey" removeName="removeKey" maskedKey={p.maskedKey} canRemove placeholder="Cole a chave da API da Manus"
          help={{ text: "Gere em Configurações › Integrações › API.", href: "https://manus.im", linkLabel: "manus.im" }} />

        <OptionCards name="agentProfile" label="Perfil do agente" options={p.profiles} defaultValue={p.agentProfile}
          hint="Perfis maiores consomem mais créditos da conta Manus." />

        <details className="group rounded-xl border border-line">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-3.5 py-2.5 text-sm font-semibold text-ink [&::-webkit-details-marker]:hidden">
            Avançado <span className="text-xs font-normal text-muted">URL da API{p.webhookUrl ? " e webhook" : ""}</span>
            <ChevronDown className="ml-auto h-4 w-4 text-muted transition group-open:rotate-180" />
          </summary>
          <div className="space-y-4 border-t border-line px-3.5 py-4">
            <div>
              <label className="label" htmlFor="baseUrl">URL da API</label>
              <input id="baseUrl" name="baseUrl" defaultValue={p.baseUrl} className="input font-mono text-xs" />
              <p className="mt-1 text-xs text-muted">Altere apenas se a Manus indicar outro endereço.</p>
            </div>
            {p.webhookUrl && (
              <div>
                <span className="label">Webhook <span className="font-normal text-muted">(opcional)</span></span>
                <div className="flex gap-2">
                  <input readOnly value={p.webhookUrl} onFocus={(e) => e.currentTarget.select()} className="input bg-canvas font-mono text-xs" />
                  <button type="button" className="btn-secondary px-3" title="Copiar URL"
                    onClick={() => { navigator.clipboard.writeText(p.webhookUrl!); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
                    {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{copied ? "Copiado" : "Copiar"}
                  </button>
                </div>
                <p className="mt-1 text-xs text-muted">Cadastre em manus.im › Configurações › Desenvolvedores › Webhooks para o resultado chegar assim que a análise terminar. Sem webhook, o sistema consulta a Manus periodicamente.</p>
              </div>
            )}
          </div>
        </details>
      </ProviderCard>
    </form>
  );
}
