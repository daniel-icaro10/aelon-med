"use client";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { MAX_RESPONSIBLES, type Responsible } from "@/lib/responsibles";

/** Lista de médicos responsáveis (nome e CRM). Envia os campos respName/respCrm, um par por linha. */
export function ResponsiblesField({ defaultValue }: { defaultValue: Responsible[] }) {
  const [rows, setRows] = useState<(Responsible & { key: number })[]>(() =>
    (defaultValue.length ? defaultValue : [{ name: "", crm: "" }]).map((r, i) => ({ ...r, key: i })));
  const update = (key: number, patch: Partial<Responsible>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  return (
    <div className="space-y-2">
      {rows.map((r, i) => (
        <div key={r.key} className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]">
          <input name="respName" value={r.name} onChange={(e) => update(r.key, { name: e.target.value })} maxLength={120}
            placeholder="Nome do médico responsável" aria-label={`Médico responsável ${i + 1}`} className="input" />
          <input name="respCrm" value={r.crm} onChange={(e) => update(r.key, { crm: e.target.value })} maxLength={40}
            placeholder="CRM (ex.: 123456-SP)" aria-label={`CRM do médico ${i + 1}`} className="input order-3 col-span-2 sm:order-none sm:col-span-1" />
          <button type="button" title="Remover" aria-label={`Remover médico ${i + 1}`}
            onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((x) => x.key !== r.key) : [{ name: "", crm: "", key: r.key + 1 }]))}
            className="inline-grid h-[42px] w-[42px] place-items-center rounded-xl border border-line text-muted hover:border-danger hover:text-danger">
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ))}
      {rows.length < MAX_RESPONSIBLES && (
        <button type="button" onClick={() => setRows((rs) => [...rs, { name: "", crm: "", key: Math.max(...rs.map((x) => x.key)) + 1 }])}
          className="btn-ghost px-2 py-1.5 text-sm"><Plus className="h-4 w-4" />Adicionar médico</button>
      )}
    </div>
  );
}
