"use client";
import { useActionState, useState } from "react";
import Link from "next/link";
import { BrainCircuit } from "lucide-react";
import { PROVIDER_LABEL } from "@/lib/agents";
import { requestAnalysis, type NewAnalysisState } from "../actions";

type Exam = { id: string; type: string; date: string; fileName: string; analyzed: boolean };
type Agent = { id: string; name: string; description: string | null; provider: "MANUS" | "CLAUDE" };

export function NewAnalysisForm({ patientId, exams, agents, configured }: { patientId: string; exams: Exam[]; agents: Agent[]; configured: Record<"MANUS" | "CLAUDE", boolean> }) {
  const [state, action, pending] = useActionState<NewAnalysisState, FormData>(requestAnalysis, {});
  const [selected, setSelected] = useState<string[]>([]);
  const [agentId, setAgentId] = useState("");
  const agent = agents.find((a) => a.id === agentId);
  const provider = agent?.provider ?? "MANUS";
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
      <section className="card mt-5 p-5">
        <label className="label" htmlFor="agentId">Agente da análise</label>
        <select id="agentId" name="agentId" value={agentId} onChange={(e) => setAgentId(e.target.value)} className="input">
          <option value="">Padrão: Manus IA com as instruções da integração</option>
          {agents.map((a) => <option key={a.id} value={a.id}>{`${a.name} · ${PROVIDER_LABEL[a.provider]}`}</option>)}
        </select>
        <p className="mt-1 text-xs text-muted">
          {agent?.description ?? (agents.length ? "O prompt do agente é enviado junto com os dados do paciente e os laudos." : "")}
          {!agents.length && <>Nenhum agente criado. <Link href="/agentes/novo" className="font-medium text-brand hover:underline">Criar agente</Link></>}
        </p>
        {!configured[provider] && <p className="mt-2 text-xs font-medium text-warn">A chave da API {provider === "CLAUDE" ? "do Claude" : "da Manus"} não está cadastrada: a análise vai falhar até um administrador configurar em Administração › Integração.</p>}
      </section>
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
