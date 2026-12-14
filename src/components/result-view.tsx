import clsx from "clsx";
import { AlertTriangle } from "lucide-react";
import type { AnalysisResult } from "@/lib/analysis-types";
import { STATUS_LABEL, TREND_LABEL } from "@/lib/analysis-types";
import { formatDate } from "@/lib/format";
import { Badge } from "./ui";

const statusTone = { normal: "green", alto: "red", baixo: "amber", alterado: "red", indeterminado: "gray" } as const;
const sevTone = { alta: "red", moderada: "amber", baixa: "blue" } as const;

export function ValuesTable({ result, exams, onlyFlagged = false }: { result: AnalysisResult; exams: { id: string; type: string; performedAt: Date }[]; onlyFlagged?: boolean }) {
  const byExam = Object.fromEntries(exams.map((e) => [e.id, e]));
  const rows = result.values.filter((v) => !onlyFlagged || (v.status !== "normal" && v.status !== "indeterminado"));
  if (!rows.length) return <p className="px-5 py-6 text-sm text-muted">Nenhum valor fora das faixas de referência.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead className="table-head">
          <tr><th className="px-4 py-2.5">Parâmetro</th><th className="px-4 py-2.5">Resultado</th><th className="px-4 py-2.5">Referência</th><th className="px-4 py-2.5">Situação</th><th className="px-4 py-2.5">Anterior</th><th className="px-4 py-2.5">Exame</th></tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((v, i) => {
            const flagged = v.status !== "normal" && v.status !== "indeterminado";
            const ex = byExam[v.examId];
            return (
              <tr key={i} className={clsx(flagged && "bg-danger/5")}>
                <td className="px-4 py-2.5 font-medium">{v.name}</td>
                <td className={clsx("px-4 py-2.5 tabular-nums", flagged && "font-semibold text-danger")}>{v.value}{v.unit ? ` ${v.unit}` : ""}</td>
                <td className="px-4 py-2.5 text-muted">{v.referenceRange ?? "—"}</td>
                <td className="px-4 py-2.5"><Badge tone={statusTone[v.status]}>{STATUS_LABEL[v.status]}</Badge></td>
                <td className="px-4 py-2.5 text-muted">{v.previousValue ? <>{v.previousValue} <span className="text-xs">({v.previousDate ?? "—"}) {TREND_LABEL[v.trend]}</span></> : "—"}</td>
                <td className="px-4 py-2.5 text-xs text-muted">{ex ? `${ex.type} · ${formatDate(ex.performedAt)}` : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function AttentionList({ result }: { result: AnalysisResult }) {
  if (!result.attentionPoints.length) return <p className="text-sm text-muted">Nenhum ponto de atenção identificado.</p>;
  return (
    <ul className="space-y-3">
      {result.attentionPoints.map((p, i) => (
        <li key={i} className="flex gap-3">
          <AlertTriangle className={clsx("mt-0.5 h-4 w-4 shrink-0", p.severity === "alta" ? "text-danger" : p.severity === "moderada" ? "text-warn" : "text-info")} />
          <div>
            <p className="text-sm font-medium">{p.title} <Badge tone={sevTone[p.severity]} className="ml-1 align-middle">{p.severity}</Badge></p>
            <p className="mt-0.5 text-sm text-muted">{p.detail}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Número de um valor de laudo ("1.234,5", "5,4", "< 0,5" → 1234.5, 5.4, 0.5); null se não for numérico. */
function toNumber(v: string): number | null {
  const m = v.replace(/\s/g, "").match(/-?\d+(?:[.,]\d+)*/);
  if (!m) return null;
  let s = m[0];
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/**
 * Uma linha por parâmetro e uma coluna por exame (da data mais antiga para a mais recente),
 * com a tendência entre o primeiro e o último valor medido.
 */
export function ComparisonTable({ result, exams }: { result: AnalysisResult; exams: { id: string; type: string; performedAt: Date }[] }) {
  const cols = [...exams].sort((a, b) => a.performedAt.getTime() - b.performedAt.getTime());
  const rows = new Map<string, { name: string; byExam: Map<string, AnalysisResult["values"][number]> }>();
  for (const v of result.values) {
    const key = v.name.trim().toLowerCase();
    if (!rows.has(key)) rows.set(key, { name: v.name.trim(), byExam: new Map() });
    rows.get(key)!.byExam.set(v.examId, v);
  }
  // Só os parâmetros medidos em mais de um exame: os demais não têm o que comparar.
  const compared = [...rows.values()].filter((r) => r.byExam.size > 1);
  if (!compared.length) return <p className="px-5 py-6 text-sm text-muted">Nenhum parâmetro aparece em mais de um dos exames selecionados.</p>;

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-sm">
        <thead className="table-head">
          <tr>
            <th className="px-4 py-2.5">Parâmetro</th>
            {cols.map((e) => <th key={e.id} className="px-4 py-2.5"><span className="block">{formatDate(e.performedAt)}</span><span className="block text-[11px] font-normal normal-case tracking-normal">{e.type}</span></th>)}
            <th className="px-4 py-2.5">Tendência</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {compared.map((r) => {
            const measured = cols.map((e) => r.byExam.get(e.id)).filter((v) => v != null);
            const first = toNumber(measured[0].value);
            const last = toNumber(measured[measured.length - 1].value);
            const trend = first == null || last == null ? null : last > first * 1.02 ? "subiu" : last < first * 0.98 ? "desceu" : "estavel";
            return (
              <tr key={r.name}>
                <td className="px-4 py-2.5 font-medium">{r.name}</td>
                {cols.map((e) => {
                  const v = r.byExam.get(e.id);
                  const flagged = v && v.status !== "normal" && v.status !== "indeterminado";
                  return (
                    <td key={e.id} className={clsx("px-4 py-2.5 tabular-nums", flagged && "bg-danger/5 font-semibold text-danger")}
                      title={v?.referenceRange ? `Referência: ${v.referenceRange}` : undefined}>
                      {v ? `${v.value}${v.unit ? ` ${v.unit}` : ""}` : <span className="text-muted">—</span>}
                    </td>
                  );
                })}
                <td className={clsx("px-4 py-2.5 whitespace-nowrap", trend ? "text-ink" : "text-muted")}>{trend ? TREND_LABEL[trend] : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
