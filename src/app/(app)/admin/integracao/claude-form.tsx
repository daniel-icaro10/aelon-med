"use client";
import { useActionState, useState, useTransition } from "react";
import { Brain } from "lucide-react";
import { saveClaudeIntegration, testClaudeIntegration, type IntegrationState } from "./actions";
import { submitKeepingValues } from "@/lib/form";
import { FormFooter, KeyField, OptionCards, ProviderCard } from "./parts";

type Opt = readonly { value: string; label: string }[];
type Props = { maskedKey: string | null; keySource: "banco" | "ambiente" | null; model: string; effort: string; models: Opt; efforts: Opt };

export function ClaudeForm(p: Props) {
  const [state, action, pending] = useActionState<IntegrationState, FormData>(saveClaudeIntegration, {});
  const [test, setTest] = useState<IntegrationState>({});
  const [shown, setShown] = useState<"save" | "test">("save");
  const [testing, startTest] = useTransition();
  const submit = submitKeepingValues(action);

  return (
    <form key={state.ok} onSubmit={(e) => { setShown("save"); submit(e); }} className="flex">
      <ProviderCard id="claude" icon={<Brain className="h-5 w-5" />} name="Claude" tagline="Modelos da Anthropic: leem os PDFs e as imagens dos exames diretamente."
        status={!p.maskedKey ? "off" : p.keySource === "ambiente" ? "env" : "on"}
        footer={<FormFooter msg={shown === "test" ? test : state} saving={pending} canTest={!!p.maskedKey} testing={testing}
          onTest={() => { setShown("test"); startTest(async () => setTest(await testClaudeIntegration())); }} />}>
        <KeyField name="claudeApiKey" removeName="removeClaudeKey" maskedKey={p.maskedKey} canRemove={p.keySource === "banco"} placeholder="sk-ant-…"
          sourceNote={p.keySource === "ambiente" ? "Lida da variável ANTHROPIC_API_KEY do servidor · uma chave salva aqui tem prioridade" : undefined}
          help={{ text: "Gere em API Keys.", href: "https://platform.claude.com", linkLabel: "platform.claude.com" }} />

        <OptionCards name="claudeModel" label="Modelo" options={p.models} defaultValue={p.model} columns={1} />

        <OptionCards name="claudeEffort" label="Esforço de raciocínio" options={p.efforts} defaultValue={p.effort}
          hint="Mais esforço: leitura mais cuidadosa, mais demorada e mais tokens cobrados." />
      </ProviderCard>
    </form>
  );
}
