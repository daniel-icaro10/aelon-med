import { GraduationCap, Inbox, Lightbulb, RotateCcw, Star } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { getClaudeConfig } from "@/lib/settings";
import { PROVIDER_LABEL } from "@/lib/agents";
import { REPORT_FIELDS, pickText } from "@/lib/learning";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { setFeedbackStatus, setLessonStatus } from "./actions";
import { FeedbackItem, LessonForm, LessonItem, Stars, type FeedbackItemData } from "./lessons-client";

export const metadata = { title: "Aprendizados" };

export default async function LearningPage() {
  await requireAdmin();
  const [agents, pending, lessons, recent, dismissed, claude] = await Promise.all([
    db.agent.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, provider: true, active: true } }),
    db.analysisFeedback.findMany({
      where: { status: "PENDING" },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: {
        agent: { select: { name: true } },
        report: { select: { id: true, title: true, summary: true, findings: true, attention: true, evolution: true, conclusion: true, conduct: true, versions: { where: { kind: "AI" }, take: 1 } } },
      },
    }),
    db.lesson.findMany({ orderBy: [{ status: "asc" }, { updatedAt: "desc" }], include: { agent: { select: { name: true } }, sourceFeedback: { select: { reportId: true } } } }),
    db.analysisFeedback.findMany({ where: { rating: { not: null } }, orderBy: { createdAt: "desc" }, take: 200, select: { rating: true, agentId: true, provider: true, createdAt: true } }),
    db.analysisFeedback.findMany({ where: { status: "DISMISSED" }, orderBy: { updatedAt: "desc" }, take: 10, include: { agent: { select: { name: true } } } }),
    getClaudeConfig(),
  ]);

  const agentOpts = agents.filter((a) => a.active).map((a) => ({ id: a.id, name: a.name }));
  const agentLabel = (id: string | null, name: string | undefined, provider: "MANUS" | "CLAUDE") => (id && name ? name : `Análise padrão (${PROVIDER_LABEL[provider]})`);

  const items: FeedbackItemData[] = pending.map((f) => {
    const ai = f.report.versions[0];
    const changed = ai ? REPORT_FIELDS.filter((k) => k !== "title" && pickText(ai)[k] !== pickText(f.report)[k]).length : null;
    return {
      id: f.id, rating: f.rating, note: f.note, authorName: f.authorName, createdAt: formatDate(f.createdAt),
      agentId: f.agentId, agentLabel: agentLabel(f.agentId, f.agent?.name, f.provider), reportId: f.report.id, changedSections: changed,
    };
  });

  const active = lessons.filter((l) => l.status === "ACTIVE");
  const archived = lessons.filter((l) => l.status === "ARCHIVED");
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const last50 = recent.slice(0, 50).map((r) => r.rating!);
  const prev50 = recent.slice(50, 100).map((r) => r.rating!);
  const avgNow = avg(last50), avgBefore = avg(prev50);

  // Nota média por agente: mostra se as análises estão melhorando.
  const groups = new Map<string, { label: string; ratings: number[] }>();
  for (const r of recent) {
    const key = r.agentId ?? `padrao-${r.provider}`;
    const name = r.agentId ? agents.find((a) => a.id === r.agentId)?.name : undefined;
    const g = groups.get(key) ?? { label: agentLabel(r.agentId, name, r.provider), ratings: [] };
    g.ratings.push(r.rating!);
    groups.set(key, g);
  }
  const byAgent = [...groups.values()].map((g) => ({ ...g, avg: avg(g.ratings)! })).sort((a, b) => b.ratings.length - a.ratings.length);

  const lessonRow = (l: (typeof lessons)[number]) => ({
    id: l.id, text: l.text, agentId: l.agentId,
    scope: l.agent ? `Só ${l.agent.name}` : "Todas as análises",
    meta: `${l.createdByName ?? "—"} · ${formatDate(l.createdAt)}${l.updatedAt.getTime() - l.createdAt.getTime() > 60_000 ? ` · editado em ${formatDate(l.updatedAt)}` : ""}`,
    sourceReportId: l.sourceFeedback?.reportId ?? null,
  });

  const tile = (icon: React.ReactNode, label: string, value: React.ReactNode, sub?: React.ReactNode) => (
    <div className="card flex items-start gap-3.5 p-4">
      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand">{icon}</div>
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
        <p className="mt-0.5 text-2xl font-bold tabular-nums text-ink">{value}</p>
        {sub && <p className="text-xs text-muted">{sub}</p>}
      </div>
    </div>
  );

  return (
    <>
      <PageHeader title="Aprendizados" subtitle="As avaliações dos profissionais viram regras que entram nas próximas análises de todos os pacientes. Nada vale sem a aprovação de um administrador." />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        {tile(<Inbox className="h-5 w-5" />, "Avaliações para revisar", pending.length)}
        {tile(<Star className="h-5 w-5" />, "Nota média da IA", avgNow ? avgNow.toFixed(1).replace(".", ",") : "—",
          avgNow && avgBefore ? `${avgNow >= avgBefore ? "↑" : "↓"} ${avgBefore.toFixed(1).replace(".", ",")} nas 50 anteriores` : `${last50.length} avaliação(ões) com nota`)}
        {tile(<Lightbulb className="h-5 w-5" />, "Aprendizados ativos", active.length, archived.length ? `${archived.length} arquivado(s)` : undefined)}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card title={`Avaliações para revisar (${pending.length})`} bodyClassName="p-0">
            {items.length === 0 ? (
              <EmptyState icon={<Inbox className="h-5 w-5" />} title="Nenhuma avaliação pendente"
                text="Quando um profissional finalizar um relatório com nota ou comentário, a avaliação aparece aqui para virar aprendizado." />
            ) : (
              <ul className="divide-y divide-line">{items.map((fb) => <FeedbackItem key={fb.id} fb={fb} agents={agentOpts} canSuggest={!!claude.apiKey} />)}</ul>
            )}
          </Card>

          <Card title={`Aprendizados ativos (${active.length})`} bodyClassName="p-0">
            {active.length === 0 ? (
              <EmptyState icon={<GraduationCap className="h-5 w-5" />} title="Nenhum aprendizado ativo" text="Crie um a partir de uma avaliação ou escreva direto no formulário ao lado." />
            ) : (
              <ul className="divide-y divide-line">{active.map((l) => <LessonItem key={l.id} lesson={lessonRow(l)} agents={agentOpts} archiveAction={setLessonStatus} />)}</ul>
            )}
          </Card>

          {(archived.length > 0 || dismissed.length > 0) && (
            <details className="card overflow-hidden">
              <summary className="cursor-pointer px-5 py-3.5 text-xs font-bold uppercase tracking-[1.5px] text-brand-soft hover:bg-brand/5">Arquivados e dispensados</summary>
              <ul className="divide-y divide-line border-t border-line">
                {archived.map((l) => (
                  <li key={l.id} className="flex items-start gap-3 px-5 py-3">
                    <p className="flex-1 text-sm text-muted line-through decoration-muted/40">{l.text}</p>
                    <form action={setLessonStatus}><input type="hidden" name="id" value={l.id} /><input type="hidden" name="status" value="ACTIVE" />
                      <button className="btn-ghost px-2 py-1 text-xs"><RotateCcw className="h-3.5 w-3.5" />Reativar</button></form>
                  </li>
                ))}
                {dismissed.map((f) => (
                  <li key={f.id} className="flex items-start gap-3 px-5 py-3">
                    <div className="flex-1 text-sm text-muted"><Stars value={f.rating} size="h-3 w-3" /> <span className="ml-1">{f.note || "Sem comentário"}</span></div>
                    <form action={setFeedbackStatus}><input type="hidden" name="id" value={f.id} /><input type="hidden" name="status" value="PENDING" />
                      <button className="btn-ghost px-2 py-1 text-xs"><RotateCcw className="h-3.5 w-3.5" />Voltar para revisão</button></form>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>

        <div className="space-y-6">
          <Card title="Novo aprendizado"><LessonForm agents={agentOpts} /></Card>

          <Card title="Nota média por agente" bodyClassName="p-0">
            {byAgent.length === 0 ? <p className="px-5 py-4 text-sm text-muted">Ainda sem avaliações com nota.</p> : (
              <ul className="divide-y divide-line">
                {byAgent.map((g) => (
                  <li key={g.label} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0"><p className="truncate text-sm font-medium">{g.label}</p><p className="text-xs text-muted">{g.ratings.length} avaliação(ões)</p></div>
                    <span className="flex items-center gap-1.5 text-sm font-bold tabular-nums">{g.avg.toFixed(1).replace(".", ",")}<Star className="h-4 w-4 fill-amber-400 text-amber-400" /></span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Como funciona">
            <ol className="list-decimal space-y-2 pl-4 text-sm text-muted">
              <li>Cada relatório guarda a versão da IA e cada versão do profissional.</li>
              <li>Ao finalizar, o profissional pode dar nota e dizer o que a IA errou.</li>
              <li>Aqui, a administração transforma isso em regras gerais, sem dados de paciente.</li>
              <li>As regras ativas entram no pedido das próximas análises. Cada análise também recebe os relatórios já finalizados do próprio paciente.</li>
            </ol>
          </Card>
        </div>
      </div>
    </>
  );
}
