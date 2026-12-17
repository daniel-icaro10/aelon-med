"use client";
import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import clsx from "clsx";
import { Archive, CircleAlert, CircleCheck, ExternalLink, LoaderCircle, Pencil, Plus, Star, WandSparkles, X } from "lucide-react";
import { submitKeepingValues } from "@/lib/form";
import { createLesson, setFeedbackStatus, suggestLessons, updateLesson, type LessonState, type SuggestState } from "./actions";

export type AgentOpt = { id: string; name: string };

function Msg({ state }: { state: { ok?: string; error?: string } }) {
  if (state.error) return <p className="flex items-start gap-1.5 text-sm text-danger"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />{state.error}</p>;
  if (state.ok) return <p className="flex items-start gap-1.5 text-sm text-success"><CircleCheck className="mt-0.5 h-4 w-4 shrink-0" />{state.ok}</p>;
  return null;
}

export function Stars({ value, size = "h-4 w-4" }: { value: number | null; size?: string }) {
  if (!value) return <span className="text-xs text-muted">sem nota</span>;
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${value} de 5`}>
      {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={clsx(size, n <= value ? "fill-amber-400 text-amber-400" : "text-line-strong")} />)}
    </span>
  );
}

/** Formulário de aprendizado: novo (com ou sem avaliação de origem) ou edição. */
export function LessonForm({ agents, defaultText = "", defaultAgentId = "", sourceFeedbackId, lessonId, onDone, compact }: {
  agents: AgentOpt[]; defaultText?: string; defaultAgentId?: string; sourceFeedbackId?: string; lessonId?: string; onDone?: () => void; compact?: boolean;
}) {
  const [state, action, pending] = useActionState<LessonState, FormData>(async (prev, fd) => {
    const r = await (lessonId ? updateLesson : createLesson)(prev, fd);
    if (r.ok) onDone?.();
    return r;
  }, {});
  const [len, setLen] = useState(defaultText.length);
  return (
    <form key={lessonId ? undefined : state.saved} onSubmit={submitKeepingValues(action)} className="space-y-3">
      {lessonId && <input type="hidden" name="id" value={lessonId} />}
      {sourceFeedbackId && <input type="hidden" name="sourceFeedbackId" value={sourceFeedbackId} />}
      <div>
        <textarea name="text" rows={compact ? 3 : 4} maxLength={600} defaultValue={defaultText} onChange={(e) => setLen(e.target.value.length)}
          className="input leading-relaxed" placeholder="Ex.: Ao classificar um valor, use sempre a faixa de referência impressa no laudo do próprio laboratório, mesmo que difira de outros laboratórios." />
        <div className="mt-1 flex justify-between gap-3 text-[11px] text-muted">
          <span>Regra geral, sem nome, CPF ou dados de paciente: vale para todos.</span>
          <span className="tabular-nums">{len}/600</span>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select name="agentId" defaultValue={defaultAgentId} className="input min-w-48 flex-1 sm:max-w-72" aria-label="Vale para">
          <option value="">Todas as análises</option>
          {agents.map((a) => <option key={a.id} value={a.id}>Só o agente {a.name}</option>)}
        </select>
        <div className="ml-auto flex items-center justify-end gap-2">
          {onDone && <button type="button" className="btn-ghost" onClick={onDone}>Cancelar</button>}
          <button className="btn-primary" disabled={pending}>
            {pending ? <LoaderCircle className="h-4 w-4 animate-spin" /> : lessonId ? <CircleCheck className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {lessonId ? "Salvar" : "Ativar aprendizado"}
          </button>
        </div>
      </div>
      <Msg state={state} />
    </form>
  );
}

export type FeedbackItemData = {
  id: string; rating: number | null; note: string; authorName: string | null; createdAt: string;
  agentId: string | null; agentLabel: string; reportId: string; changedSections: number | null;
};

/** Avaliação na fila: vira aprendizado (escrito ou sugerido pelo Claude) ou é dispensada. */
export function FeedbackItem({ fb, agents, canSuggest }: { fb: FeedbackItemData; agents: AgentOpt[]; canSuggest: boolean }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [suggest, setSuggest] = useState<SuggestState>({});
  const [loading, startSuggest] = useTransition();
  return (
    <li className="px-5 py-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Stars value={fb.rating} />
        <span className="text-xs font-semibold text-ink">{fb.agentLabel}</span>
        <span className="text-xs text-muted">{fb.authorName ?? "—"} · {fb.createdAt}</span>
        {fb.changedSections != null && <span className="text-xs text-muted">· {fb.changedSections} {fb.changedSections === 1 ? "seção corrigida" : "seções corrigidas"}</span>}
        <Link href={`/relatorios/${fb.reportId}/versoes`} className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline">Ver correções<ExternalLink className="h-3 w-3" /></Link>
      </div>
      <p className={clsx("mt-2 whitespace-pre-line text-sm", fb.note ? "text-ink" : "italic text-muted")}>{fb.note || "Sem comentário: veja as correções no texto."}</p>

      {suggest.error && <p className="mt-3 flex items-start gap-1.5 text-sm text-danger"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />{suggest.error}</p>}
      {suggest.suggestions && (
        <div className="mt-3 rounded-xl border border-line-strong bg-brand/[0.03] p-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-brand">Sugestões do Claude</p>
          {suggest.suggestions.length === 0 ? (
            <p className="text-sm text-muted">Nenhum aprendizado geral: as correções parecem específicas deste caso.</p>
          ) : (
            <ul className="space-y-2">
              {suggest.suggestions.map((s, i) => (
                <li key={i} className="flex items-start gap-3 rounded-lg bg-surface p-2.5 ring-1 ring-line">
                  <p className="flex-1 text-sm">{s.text}{s.problem && <span className="mt-1 block text-xs text-danger">{s.problem}</span>}</p>
                  <button type="button" className="btn-secondary px-2.5 py-1 text-xs" onClick={() => setDraft(s.text)}>Usar</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {draft !== null ? (
        <div className="mt-3 rounded-xl border border-line p-3">
          <LessonForm key={draft} agents={agents} defaultText={draft} defaultAgentId={fb.agentId ?? ""} sourceFeedbackId={fb.id} compact onDone={() => setDraft(null)} />
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="btn-primary px-3 py-1.5 text-xs" onClick={() => setDraft(fb.note)}><Plus className="h-3.5 w-3.5" />Criar aprendizado</button>
          {canSuggest && (
            <button type="button" className="btn-secondary px-3 py-1.5 text-xs" disabled={loading} title="Envia ao Claude a avaliação e as seções corrigidas deste relatório"
              onClick={() => startSuggest(async () => setSuggest(await suggestLessons(fb.id)))}>
              {loading ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <WandSparkles className="h-3.5 w-3.5" />}{loading ? "Analisando correções…" : "Sugerir com IA"}
            </button>
          )}
          <form action={setFeedbackStatus}>
            <input type="hidden" name="id" value={fb.id} /><input type="hidden" name="status" value="DISMISSED" />
            <button className="btn-ghost px-3 py-1.5 text-xs"><X className="h-3.5 w-3.5" />Dispensar</button>
          </form>
        </div>
      )}
    </li>
  );
}

/** Aprendizado na lista: edita no lugar ou arquiva. */
export function LessonItem({ lesson, agents, archiveAction }: {
  lesson: { id: string; text: string; agentId: string | null; scope: string; meta: string; sourceReportId: string | null };
  agents: AgentOpt[]; archiveAction: (fd: FormData) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  if (editing) return <li className="px-5 py-4"><LessonForm agents={agents} lessonId={lesson.id} defaultText={lesson.text} defaultAgentId={lesson.agentId ?? ""} compact onDone={() => setEditing(false)} /></li>;
  return (
    <li className="group flex items-start gap-3 px-5 py-4">
      <div className="min-w-0 flex-1">
        <p className="text-sm leading-relaxed text-ink">{lesson.text}</p>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
          <span className={clsx("rounded-full px-2 py-px font-semibold", lesson.agentId ? "bg-info/10 text-info" : "bg-brand/10 text-brand")}>{lesson.scope}</span>
          {lesson.meta}
          {lesson.sourceReportId && <Link href={`/relatorios/${lesson.sourceReportId}/versoes`} className="text-brand hover:underline">origem</Link>}
        </p>
      </div>
      <div className="flex shrink-0 gap-1">
        <button type="button" className="btn-ghost p-2" title="Editar" onClick={() => setEditing(true)}><Pencil className="h-4 w-4" /></button>
        <form action={archiveAction}>
          <input type="hidden" name="id" value={lesson.id} /><input type="hidden" name="status" value="ARCHIVED" />
          <button className="btn-ghost p-2" title="Arquivar (deixa de valer)"><Archive className="h-4 w-4" /></button>
        </form>
      </div>
    </li>
  );
}
