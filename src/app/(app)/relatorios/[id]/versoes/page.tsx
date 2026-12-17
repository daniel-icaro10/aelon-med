import Link from "next/link";
import { notFound } from "next/navigation";
import clsx from "clsx";
import { ArrowRight, GitCompareArrows } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { FIELD_LABEL, REPORT_FIELDS, VERSION_KIND_LABEL, pickText } from "@/lib/learning";
import { changeRatio, diffWords } from "@/lib/text-diff";
import { Card, EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "Versões do relatório" };

export default async function ReportVersionsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ de?: string; para?: string }> }) {
  await requireUser();
  const { id } = await params;
  const sp = await searchParams;
  const report = await db.report.findUnique({
    where: { id },
    select: { id: true, title: true, analysis: { select: { patient: { select: { name: true } } } }, versions: { orderBy: { number: "asc" } } },
  });
  if (!report) notFound();
  const versions = report.versions;
  const header = <PageHeader back={{ href: `/relatorios/${id}`, label: "Voltar ao relatório" }} title="Versões do relatório" subtitle={report.title.includes(report.analysis.patient.name) ? report.title : `${report.title} · ${report.analysis.patient.name}`} />;

  if (versions.length < 2) {
    return (
      <>
        {header}
        <Card>
          <EmptyState icon={<GitCompareArrows className="h-5 w-5" />} title={versions.length ? "Ainda não há o que comparar" : "Sem versões registradas"}
            text={versions.length ? "A versão gerada pela IA está guardada. Assim que o relatório for salvo ou finalizado com alterações, a comparação aparece aqui." : "Este relatório é anterior ao histórico de versões. As próximas gravações passam a ser registradas."} />
        </Card>
      </>
    );
  }

  // Padrão: o texto da IA (ou a primeira versão) contra a mais recente.
  const byNumber = (n?: string) => versions.find((v) => String(v.number) === n);
  const from = byNumber(sp.de) ?? versions[0];
  const to = byNumber(sp.para) ?? versions[versions.length - 1];
  const a = pickText(from), b = pickText(to);
  const fields = REPORT_FIELDS.map((f) => ({ f, parts: diffWords(a[f], b[f]) }));
  const changed = fields.filter((x) => x.parts.some((p) => p.kind !== "same"));
  const overall = changeRatio(fields.flatMap((x) => x.parts));
  const label = (v: (typeof versions)[number]) => `v${v.number} · ${VERSION_KIND_LABEL[v.kind]}${v.authorName ? ` · ${v.authorName}` : ""} · ${formatDateTime(v.createdAt)}`;

  return (
    <>
      {header}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <form className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
            <label className="flex-1"><span className="label">Antes</span>
              <select name="de" defaultValue={from.number} className="input">{versions.map((v) => <option key={v.id} value={v.number}>{label(v)}</option>)}</select>
            </label>
            <ArrowRight className="mx-auto hidden h-5 w-5 shrink-0 text-muted sm:mb-3 sm:block" />
            <label className="flex-1"><span className="label">Depois</span>
              <select name="para" defaultValue={to.number} className="input">{versions.map((v) => <option key={v.id} value={v.number}>{label(v)}</option>)}</select>
            </label>
            <button className="btn-primary"><GitCompareArrows className="h-4 w-4" />Comparar</button>
          </form>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
            <span><strong className="text-ink">{changed.length}</strong> de {REPORT_FIELDS.length} seções alteradas</span>
            <span><strong className="text-ink">{Math.round(overall * 100)}%</strong> do texto mudou</span>
            <span className="flex items-center gap-3 text-xs">
              <span className="rounded bg-danger/10 px-1.5 text-danger line-through">removido</span>
              <span className="rounded bg-success/15 px-1.5 text-success">incluído</span>
            </span>
          </div>

          {changed.length === 0 ? (
            <Card><p className="text-sm text-muted">O texto das duas versões é igual.</p></Card>
          ) : (
            fields.map(({ f, parts }) => {
              const isChanged = parts.some((p) => p.kind !== "same");
              return (
                <section key={f} className={clsx("card overflow-hidden", !isChanged && "opacity-70")}>
                  <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
                    <h2 className="text-xs font-bold uppercase tracking-[1.5px] text-brand-soft">{FIELD_LABEL[f]}</h2>
                    <span className={clsx("text-xs font-semibold", isChanged ? "text-warn" : "text-muted")}>{isChanged ? `${Math.round(changeRatio(parts) * 100)}% alterado` : "sem alteração"}</span>
                  </header>
                  {isChanged ? (
                    <p className="whitespace-pre-line px-5 py-4 text-[15px] leading-relaxed">
                      {parts.map((p, i) => p.kind === "same" ? <span key={i}>{p.text}</span>
                        : p.kind === "del" ? <del key={i} className="rounded bg-danger/10 px-0.5 text-danger decoration-danger/60">{p.text}</del>
                        : <ins key={i} className="rounded bg-success/15 px-0.5 text-success no-underline">{p.text}</ins>)}
                    </p>
                  ) : (
                    <details><summary className="cursor-pointer px-5 py-3 text-sm text-muted hover:text-brand">Ver texto</summary>
                      <p className="whitespace-pre-line px-5 pb-4 text-sm leading-relaxed">{b[f] || "—"}</p></details>
                  )}
                </section>
              );
            })
          )}
        </div>

        <Card title={`Linha do tempo (${versions.length})`} bodyClassName="p-0">
          <ol className="divide-y divide-line">
            {[...versions].reverse().map((v) => {
              const active = v.number === from.number || v.number === to.number;
              return (
                <li key={v.id}>
                  <Link href={`/relatorios/${id}/versoes?de=${versions[0].number}&para=${v.number}`} className={clsx("flex items-start gap-3 px-5 py-3 hover:bg-brand/5", active && "bg-brand/5")}>
                    <span className={clsx("mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold",
                      v.kind === "AI" ? "bg-brand/10 text-brand" : v.kind === "FINAL" ? "bg-success/15 text-success" : "bg-canvas text-muted ring-1 ring-line")}>v{v.number}</span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">{VERSION_KIND_LABEL[v.kind]}</span>
                      <span className="block text-xs text-muted">{v.authorName ?? "IA"} · {formatDateTime(v.createdAt)}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </Card>
      </div>
    </>
  );
}
