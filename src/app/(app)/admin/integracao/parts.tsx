"use client";
import { useState } from "react";
import clsx from "clsx";
import { CircleAlert, CircleCheck, ExternalLink, KeyRound, LoaderCircle, PlugZap, Save, Trash2 } from "lucide-react";
import type { IntegrationState } from "./actions";

export type Status = "on" | "env" | "off";

const STATUS = {
  on: { label: "Conectada", cls: "border-success/40 bg-success/10 text-success", dot: "bg-success" },
  env: { label: "Via variável de ambiente", cls: "border-info/40 bg-info/10 text-info", dot: "bg-info" },
  off: { label: "Sem chave", cls: "border-warn/40 bg-warn/10 text-warn", dot: "bg-warn" },
} as const;

export function StatusPill({ status }: { status: Status }) {
  const s = STATUS[status];
  return (
    <span className={clsx("inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold", s.cls)}>
      <span className={clsx("h-1.5 w-1.5 rounded-full", s.dot)} />{s.label}
    </span>
  );
}

/** Cartão de um provedor: cabeçalho com ícone e status, corpo e rodapé de ações. */
export function ProviderCard({ id, icon, name, tagline, status, children, footer }: {
  id: string; icon: React.ReactNode; name: string; tagline: string; status: Status; children: React.ReactNode; footer: React.ReactNode;
}) {
  return (
    <section id={id} className="card flex w-full scroll-mt-6 flex-col overflow-hidden">
      <header className="flex items-start gap-3.5 border-b border-line px-5 py-4 sm:px-6">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand/15 to-brand/5 text-brand ring-1 ring-brand/15">{icon}</div>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-ink">{name}</h2>
          <p className="mt-0.5 text-[13px] text-muted">{tagline}</p>
        </div>
        <StatusPill status={status} />
      </header>
      <div className="flex-1 space-y-6 px-5 py-5 sm:px-6">{children}</div>
      <footer className="border-t border-line bg-canvas/60 px-5 py-3.5 sm:px-6">{footer}</footer>
    </section>
  );
}

/** Chave atual (mascarada) e campo para cadastrar ou substituir. */
export function KeyField({ name, removeName, maskedKey, sourceNote, canRemove, placeholder, help }: {
  name: string; removeName: string; maskedKey: string | null; sourceNote?: string; canRemove: boolean; placeholder: string;
  help: { text: string; href: string; linkLabel: string };
}) {
  const [remove, setRemove] = useState(false);
  return (
    <div>
      <span className="label">Chave da API</span>
      {maskedKey && (
        <div className={clsx("mb-2.5 flex items-center gap-3 rounded-xl border px-3.5 py-2.5", remove ? "border-danger/40 bg-danger/5" : "border-line bg-canvas")}>
          <KeyRound className={clsx("h-4 w-4 shrink-0", remove ? "text-danger" : "text-brand")} />
          <div className="min-w-0 flex-1">
            <p className={clsx("truncate font-mono text-[13px]", remove ? "text-danger line-through" : "text-ink")}>{maskedKey}</p>
            <p className="text-[11px] text-muted">{remove ? "Será removida ao salvar" : sourceNote ?? "Guardada criptografada · nunca volta ao navegador"}</p>
          </div>
          {canRemove && (
            <label className={clsx("btn-ghost cursor-pointer px-2 py-1 text-xs", remove && "text-danger")} title="Remover a chave cadastrada">
              <input type="checkbox" name={removeName} checked={remove} onChange={(e) => setRemove(e.target.checked)} className="sr-only" />
              <Trash2 className="h-3.5 w-3.5" />{remove ? "Desfazer" : "Remover"}
            </label>
          )}
        </div>
      )}
      <input name={name} type="password" autoComplete="off" disabled={remove} className="input font-mono placeholder:font-sans"
        placeholder={maskedKey ? "Nova chave (em branco mantém a atual)" : placeholder} />
      <p className="mt-1.5 text-xs text-muted">
        {help.text}{" "}
        <a href={help.href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-medium text-brand hover:underline">
          {help.linkLabel}<ExternalLink className="h-3 w-3" />
        </a>
      </p>
    </div>
  );
}

/** Opções como cartões selecionáveis. O texto antes de ":" vira o título; o resto, a descrição. */
export function OptionCards({ name, label, options, defaultValue, columns = 3, hint }: {
  name: string; label: string; options: readonly { value: string; label: string }[]; defaultValue: string; columns?: 1 | 3; hint?: string;
}) {
  const [value, setValue] = useState(defaultValue);
  return (
    <fieldset>
      <legend className="label">{label}</legend>
      <div className={clsx("grid gap-2", columns === 3 ? "sm:grid-cols-3" : "grid-cols-1")}>
        {options.map((o) => {
          const [title, ...rest] = o.label.split(":");
          const desc = rest.join(":").trim();
          const isDefault = /\(padrão\)/.test(desc);
          const checked = value === o.value;
          return (
            <label key={o.value} className={clsx(
              "relative flex cursor-pointer gap-2.5 rounded-xl border px-3.5 py-2.5 transition",
              checked ? "border-brand bg-brand/5 shadow-[0_0_0_3px_#3b8cf01f]" : "border-line hover:border-line-strong hover:bg-brand/[0.02]",
            )}>
              <input type="radio" name={name} value={o.value} checked={checked} onChange={() => setValue(o.value)} className="sr-only" />
              <span className={clsx("mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border", checked ? "border-brand" : "border-muted/50")}>
                {checked && <span className="h-2 w-2 rounded-full bg-brand" />}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-ink">
                  {title.trim()}
                </span>
                {desc && <span className="mt-0.5 block text-xs leading-snug text-muted">{desc.replace(/\s*\(padrão\)/, "")}</span>}
                {isDefault && <span className="mt-1.5 inline-block rounded bg-brand/10 px-1.5 py-px text-[10px] font-bold uppercase tracking-wide text-brand">padrão</span>}
              </span>
            </label>
          );
        })}
      </div>
      {hint && <p className="mt-1.5 text-xs text-muted">{hint}</p>}
    </fieldset>
  );
}

/** Rodapé com o resultado da última ação e os botões de testar e salvar. */
export function FormFooter({ msg, onTest, canTest, testing, saving, saveLabel = "Salvar" }: {
  msg: IntegrationState; onTest?: () => void; canTest?: boolean; testing?: boolean; saving: boolean; saveLabel?: string;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <div className="flex-1 text-sm empty:hidden sm:min-h-5 sm:empty:block" aria-live="polite">
        {msg.ok && <p className="flex items-start gap-1.5 text-success"><CircleCheck className="mt-0.5 h-4 w-4 shrink-0" />{msg.ok}</p>}
        {msg.error && <p className="flex items-start gap-1.5 text-danger"><CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />{msg.error}</p>}
      </div>
      <div className="flex shrink-0 gap-2">
        {onTest && canTest && (
          <button type="button" className="btn-secondary" disabled={testing} onClick={onTest}>
            {testing ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <PlugZap className="h-4 w-4" />}{testing ? "Testando…" : "Testar conexão"}
          </button>
        )}
        <button className="btn-primary" disabled={saving}>
          {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}{saving ? "Validando…" : saveLabel}
        </button>
      </div>
    </div>
  );
}
