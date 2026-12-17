"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import clsx from "clsx";
import { AlertTriangle, ChevronLeft, ChevronRight, Eye, FileImage, FileSpreadsheet, FileText, Loader2, Pencil, RotateCcw, Trash2, X } from "lucide-react";
import { formatBytes, formatDate, monthLabel, MONTHS } from "@/lib/format";
import { EmptyState } from "@/components/ui";
import { ConfirmButton } from "@/components/confirm-button";
import { deleteExam, retryIdentification } from "./exam-actions";

export type MonthlyItem = {
  id: string;
  type: string;
  date: string; // ISO; datas de calendário guardadas ao meio-dia UTC
  fileName: string;
  sizeBytes: number;
  mimeType: string;
  notes: string | null;
  analyzed: boolean;
  laboratory: string | null;
  identifyStatus: "PENDING" | "RUNNING" | "DONE" | "FAILED";
  identifyError: string | null;
};

const ym = (iso: string) => ({ year: Number(iso.slice(0, 4)), month: Number(iso.slice(5, 7)) - 1 });

/**
 * Fileira de meses (Jan a Dez) de um ano, com os meses que têm arquivo destacados,
 * e a lista de arquivos logo abaixo. Clicar num mês filtra a lista.
 */
export function MonthlyFiles({ items, emptyTitle, emptyText, showDate = true }: { items: MonthlyItem[]; emptyTitle: string; emptyText: string; showDate?: boolean }) {
  const currentYear = new Date().getFullYear();
  const years = useMemo(() => {
    const ys = items.map((i) => ym(i.date).year);
    return { min: Math.min(currentYear, ...ys), max: Math.max(currentYear, ...ys) };
  }, [items, currentYear]);
  const [year, setYear] = useState(() => (items.length ? ym(items[0].date).year : currentYear));
  const [month, setMonth] = useState<number | null>(null);

  const counts = useMemo(() => {
    const c = Array<number>(12).fill(0);
    for (const i of items) {
      const d = ym(i.date);
      if (d.year === year) c[d.month]++;
    }
    return c;
  }, [items, year]);

  const visible = month == null ? items : items.filter((i) => { const d = ym(i.date); return d.year === year && d.month === month; });
  const changeYear = (y: number) => { setYear(y); setMonth(null); };

  return (
    <>
      <div className="border-b border-line px-5 py-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => changeYear(year - 1)} disabled={year <= years.min} className="btn-ghost px-1.5 disabled:opacity-30" aria-label="Ano anterior"><ChevronLeft className="h-4 w-4" /></button>
            <span className="min-w-[3.5rem] text-center text-sm font-semibold tabular-nums">{year}</span>
            <button type="button" onClick={() => changeYear(year + 1)} disabled={year >= years.max} className="btn-ghost px-1.5 disabled:opacity-30" aria-label="Próximo ano"><ChevronRight className="h-4 w-4" /></button>
          </div>
          <p className="text-xs text-muted">{counts.filter(Boolean).length} de 12 meses com arquivo</p>
        </div>
        <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-12">
          {MONTHS.map((name, m) => {
            const n = counts[m];
            const active = month === m;
            // Meses que ainda não chegaram ficam neutros: não dá para estar faltando exame neles.
            const future = year > currentYear || (year === currentYear && m > new Date().getMonth());
            return (
              <button key={name} type="button" disabled={!n} onClick={() => setMonth(active ? null : m)}
                title={n ? `${name}: ${n} arquivo${n === 1 ? "" : "s"}` : future ? `${name}: mês ainda não chegou` : `${name}: nenhum arquivo`}
                aria-pressed={active}
                className={clsx("flex flex-col items-center rounded-lg border px-1 py-1.5 text-xs font-semibold transition",
                  !n && future && "cursor-default border-line bg-canvas text-muted/60",
                  !n && !future && "cursor-default border-danger/30 bg-danger/10 text-danger",
                  n > 0 && !active && "border-success/40 bg-success/15 text-success hover:bg-success/25",
                  active && "border-success bg-success text-white shadow-sm")}>
                {name.slice(0, 3)}
                <span className={clsx("mt-0.5 text-[10px] font-medium tabular-nums", !n && "invisible")}>{n}</span>
              </button>
            );
          })}
        </div>
        {month != null && (
          <button type="button" onClick={() => setMonth(null)} className="mt-3 inline-flex items-center gap-1 rounded-full bg-success/10 px-2.5 py-1 text-xs font-medium text-success hover:bg-success/20">
            {MONTHS[month]} de {year}<X className="h-3 w-3" />
          </button>
        )}
      </div>

      {visible.length === 0 ? (
        <EmptyState icon={<FileText className="h-5 w-5" />} title={emptyTitle} text={emptyText} />
      ) : (
        <ul className="divide-y divide-line">
          {visible.map((e) => {
            const identifying = e.identifyStatus === "PENDING" || e.identifyStatus === "RUNNING";
            return (
            <li key={e.id} className="flex items-center gap-3 px-5 py-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-canvas text-muted">
                {e.mimeType === "application/pdf" ? <FileText className="h-5 w-5" /> : e.mimeType === "text/csv" ? <FileSpreadsheet className="h-5 w-5" /> : <FileImage className="h-5 w-5" />}
              </div>
              <div className="min-w-0 flex-1">
                <Link href={`/exames/${e.id}`} className="block truncate text-sm font-medium hover:text-brand">{e.type}</Link>
                <p className="truncate text-xs text-muted">
                  {identifying ? `Enviado em ${formatDate(e.date)}` : showDate ? `Realizado em ${formatDate(e.date)}` : monthLabel(e.date)}
                  {e.laboratory ? ` · ${e.laboratory}` : ""} · {e.fileName} · {formatBytes(e.sizeBytes)}
                </p>
                {identifying && <p className="mt-0.5 flex items-center gap-1 text-xs text-brand"><Loader2 className="h-3 w-3 animate-spin" />Lendo tipo, data e laboratório do arquivo…</p>}
                {e.identifyStatus === "FAILED" && (
                  <p className="mt-0.5 flex items-start gap-1 text-xs text-warn"><AlertTriangle className="mt-px h-3 w-3 shrink-0" /><span>{e.identifyError ?? "Não foi possível identificar o exame."} Corrija à mão ou tente de novo.</span></p>
                )}
                {e.notes && <p className="mt-0.5 truncate text-xs text-muted">{e.notes}</p>}
              </div>
              {e.identifyStatus === "FAILED" && (
                <form action={retryIdentification}>
                  <input type="hidden" name="id" value={e.id} />
                  <button className="btn-ghost px-2" title="Tentar identificar de novo"><RotateCcw className="h-4 w-4" /></button>
                </form>
              )}
              {e.identifyStatus === "FAILED" && <Link href={`/exames/${e.id}#editar`} className="btn-ghost px-2" title="Corrigir à mão"><Pencil className="h-4 w-4" /></Link>}
              {e.analyzed && <span className="hidden text-xs text-brand sm:inline">Analisado</span>}
              <Link href={`/exames/${e.id}`} className="btn-ghost px-2" title="Visualizar"><Eye className="h-4 w-4" /></Link>
              <form action={deleteExam}>
                <input type="hidden" name="id" value={e.id} />
                <ConfirmButton message="Excluir este arquivo?" className="btn-ghost px-2 hover:text-danger" title="Excluir"><Trash2 className="h-4 w-4" /></ConfirmButton>
              </form>
            </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
