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
