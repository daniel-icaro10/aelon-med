"use client";
import { useId, useState } from "react";
import { Plus, X } from "lucide-react";
import { joinItems, splitItems } from "@/lib/list-items";

/**
 * Campo de lista: digita um item, clica em Adicionar (ou Enter) e ele entra na lista.
 * Envia um campo oculto `name` com os itens, um por linha. O que ficou digitado
 * sem clicar em Adicionar também é salvo.
 */
export function ListField({ name, label, placeholder, defaultValue }: { name: string; label: string; placeholder?: string; defaultValue?: string | null }) {
  const [items, setItems] = useState(() => splitItems(defaultValue));
  const [draft, setDraft] = useState("");
  const id = useId();

  const add = () => {
    const v = draft.trim();
    if (!v) return;
    setItems((cur) => (cur.some((i) => i.toLowerCase() === v.toLowerCase()) ? cur : [...cur, v]));
    setDraft("");
  };

  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <input type="hidden" name={name} value={joinItems([...items, draft])} />
      <div className="flex gap-2">
        <input
          id={id}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
          placeholder={placeholder}
          className="input"
        />
        <button type="button" onClick={add} disabled={!draft.trim()} className="btn-secondary shrink-0 px-3" aria-label={`Adicionar em ${label}`}>
          <Plus className="h-4 w-4" /><span className="hidden sm:inline">Adicionar</span>
        </button>
      </div>
      {items.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {items.map((item, i) => (
            <li key={`${item}-${i}`} className="flex items-start gap-2 rounded-lg border border-line bg-[#f7faff] px-3 py-2 text-sm">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
              <span className="min-w-0 flex-1 break-words">{item}</span>
              <button type="button" onClick={() => setItems(items.filter((_, j) => j !== i))} className="shrink-0 text-muted hover:text-danger" aria-label={`Remover ${item}`}>
                <X className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
