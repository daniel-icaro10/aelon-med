import Link from "next/link";
import clsx from "clsx";
import type { AnalysisStatus, ReportStatus } from "@/generated/prisma/enums";

export function PageHeader({ title, subtitle, actions, back }: { title: React.ReactNode; subtitle?: React.ReactNode; actions?: React.ReactNode; back?: { href: string; label: string } }) {
  return (
    <div className="mb-6">
      {back && (
        <Link href={back.href} className="mb-2 inline-flex items-center gap-1 text-sm text-muted hover:text-brand">
          ← {back.label}
        </Link>
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-[28px] font-bold tracking-[-0.3px] text-ink">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function Card({ title, actions, children, className, bodyClassName }: { title?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string; bodyClassName?: string }) {
  return (
    <section className={clsx("card", className)}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <h2 className="text-xs font-bold uppercase tracking-[1.5px] text-brand-soft">{title}</h2>
          {actions}
        </header>
      )}
      <div className={clsx("p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

const tones = {
  gray: "border-muted/60 text-muted",
  green: "border-success/50 text-success",
  amber: "border-warn/60 text-warn",
  red: "border-danger/60 text-danger",
  blue: "border-info/60 text-info",
  brand: "border-brand bg-brand/10 text-brand",
} as const;

export function Badge({ tone = "gray", children, className }: { tone?: keyof typeof tones; children: React.ReactNode; className?: string }) {
  return <span className={clsx("inline-flex items-center gap-1 rounded-full border px-2 py-px text-[11px] font-bold uppercase tracking-[0.5px]", tones[tone], className)}>{children}</span>;
}

export function AnalysisBadge({ status }: { status: AnalysisStatus }) {
  const map = {
    PENDING: ["gray", "Na fila"],
    RUNNING: ["blue", "Em análise"],
    COMPLETED: ["green", "Concluída"],
    FAILED: ["red", "Falhou"],
  } as const;
  const [tone, label] = map[status];
  return <Badge tone={tone}>{status === "RUNNING" && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-info" />}{label}</Badge>;
}

export function ReportBadge({ status }: { status: ReportStatus }) {
  return status === "FINAL" ? <Badge tone="brand">Finalizado</Badge> : <Badge tone="amber">Rascunho</Badge>;
}

export function EmptyState({ icon, title, text, action }: { icon?: React.ReactNode; title: string; text?: string; action?: React.ReactNode }) {
  return (
    <div className="m-4 flex flex-col items-center justify-center rounded-2xl border border-dashed border-line px-6 py-10 text-center">
      {icon && <div className="mb-3 rounded-full bg-brand/10 p-3 text-brand">{icon}</div>}
      <p className="font-medium text-ink">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-muted">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Field({ label, children, hint, className }: { label: string; children: React.ReactNode; hint?: string; className?: string }) {
  return (
    <div className={className}>
      <span className="label">{label}</span>
      {children}
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function Alert({ tone = "red", children }: { tone?: "red" | "green" | "amber" | "blue"; children: React.ReactNode }) {
  const c = {
    red: "border-danger/50 bg-danger/10 text-danger",
    green: "border-line-strong bg-brand/10 text-brand-soft",
    amber: "border-dashed border-warn/50 bg-warn/10 text-warn",
    blue: "border-dashed border-line-strong bg-brand/5 text-brand-soft",
  }[tone];
  return <div className={clsx("rounded-xl border px-4 py-3 text-sm", c)}>{children}</div>;
}

export function DefinitionList({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
      {items.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-xs font-medium uppercase tracking-wide text-muted">{k}</dt>
          <dd className="mt-0.5 whitespace-pre-line break-words text-sm text-ink">{v || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
