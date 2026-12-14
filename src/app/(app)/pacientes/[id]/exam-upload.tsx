"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Upload, X } from "lucide-react";
import { monthLabel } from "@/lib/format";

export const EXAM_TYPES = [
  "Hemograma completo", "Bioquímica", "Perfil lipídico", "Glicemia / HbA1c", "Função renal", "Função hepática",
  "Função tireoidiana", "Urina tipo 1", "Vitaminas e minerais", "Marcadores inflamatórios", "Hormônios",
  "Eletrocardiograma", "Ultrassonografia", "Raio-X", "Tomografia", "Ressonância magnética", "Outro",
];

/** Anexa laudos de exame (category EXAM) ou o arquivo mensal do WHOOP (category WHOOP). */
export function ExamUpload({ patientId, category = "EXAM" }: { patientId: string; category?: "EXAM" | "WHOOP" }) {
  const whoop = category === "WHOOP";
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [date, setDate] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const today = new Date().toISOString().slice(0, 10);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const fd = new FormData(e.currentTarget);
    fd.delete("file");
    files.forEach((f) => fd.append("file", f));
    if (!files.length) return setError("Selecione ao menos um arquivo.");
    setBusy(true);
    const res = await fetch("/api/exams", { method: "POST", body: fd });
    setBusy(false);
    if (!res.ok) return setError((await res.json().catch(() => ({}))).error ?? "Não foi possível enviar.");
    setFiles([]);
    setDate("");
    setOpen(false);
    router.refresh();
  }

  if (!open)
    return <button onClick={() => setOpen(true)} className="btn-primary"><Upload className="h-4 w-4" />{whoop ? "Anexar WHOOP" : "Anexar exame"}</button>;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 backdrop-blur-sm p-0 sm:items-center sm:p-4" onClick={() => !busy && setOpen(false)}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="w-full max-w-lg rounded-t-[20px] border border-line-strong bg-surface-2 p-5 shadow-2xl sm:rounded-[20px] sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-semibold">{whoop ? "Anexar dados do WHOOP" : "Anexar exame"}</h3>
          <button type="button" onClick={() => setOpen(false)} className="rounded-lg p-1 text-muted hover:bg-brand/10"><X className="h-5 w-5" /></button>
        </div>
        <input type="hidden" name="patientId" value={patientId} />
        <input type="hidden" name="category" value={category} />
        <div className="grid gap-4 sm:grid-cols-2">
          {whoop ? (
            <div className="sm:col-span-2">
              <label className="label">Mês dos dados *</label>
              <input name="performedMonth" type="month" required className="input" max={today.slice(0, 7)} value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
          ) : (
            <>
              <div className="sm:col-span-2">
                <label className="label">Tipo de exame *</label>
                <input name="type" list="exam-types" required className="input" placeholder="Ex.: Hemograma completo" />
                <datalist id="exam-types">{EXAM_TYPES.map((t) => <option key={t} value={t} />)}</datalist>
              </div>
              <div className="sm:col-span-2">
                <label className="label">Data de realização *</label>
                <input name="performedAt" type="date" required className="input" max={today} value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
            </>
          )}
          {date && (
            <p className="sm:col-span-2 -mt-2 flex items-center gap-1.5 text-sm text-brand">
              <CalendarDays className="h-4 w-4" />Vai entrar em <strong>{monthLabel(date)}</strong>
            </p>
          )}
          <div className="sm:col-span-2"><label className="label">Observações</label><textarea name="notes" rows={2} className="input" placeholder={whoop ? "Período, contexto…" : "Laboratório, jejum, contexto…"} /></div>
          <div className="sm:col-span-2">
            <label className="label">Arquivos ({whoop ? "CSV, PDF, JPG ou PNG" : "PDF, JPG ou PNG"}) *</label>
            <button type="button" onClick={() => inputRef.current?.click()}
              className="flex w-full flex-col items-center justify-center rounded-lg border-2 border-dashed border-line-strong px-4 py-6 text-sm text-muted hover:border-line-strong hover:bg-brand/5">
              <Upload className="mb-2 h-5 w-5 text-brand" />
              Clique para selecionar · até 25 MB por arquivo
            </button>
            <input ref={inputRef} type="file" multiple hidden
              accept={whoop ? ".csv,text/csv,application/pdf,image/jpeg,image/png" : "application/pdf,image/jpeg,image/png"}
              onChange={(e) => { setFiles([...files, ...Array.from(e.target.files ?? [])]); e.target.value = ""; }} />
            {files.length > 0 && (
              <ul className="mt-2 space-y-1">
                {files.map((f, i) => (
                  <li key={i} className="flex items-center justify-between rounded-md bg-surface-2 px-3 py-1.5 text-sm">
                    <span className="truncate">{f.name}</span>
                    <button type="button" onClick={() => setFiles(files.filter((_, j) => j !== i))} className="text-muted hover:text-danger"><X className="h-4 w-4" /></button>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-1 text-xs text-muted">{whoop ? "Os arquivos ficam no mês escolhido." : "Cada arquivo vira um exame com o tipo e a data informados."}</p>
          </div>
        </div>
        {error && <p className="mt-4 rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => setOpen(false)} className="btn-secondary" disabled={busy}>Cancelar</button>
          <button className="btn-primary" disabled={busy}>{busy ? "Enviando…" : "Anexar"}</button>
        </div>
      </form>
    </div>
  );
}
