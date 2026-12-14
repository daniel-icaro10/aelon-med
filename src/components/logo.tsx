import clsx from "clsx";

/** Marca circular (mesmo desenho do favicon). */
export function LogoMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <circle cx="32" cy="32" r="30" fill="#ffffff" />
      <circle cx="32" cy="32" r="21" fill="none" stroke="#dceafd" strokeWidth="7" />
      <circle cx="32" cy="32" r="21" fill="none" stroke="#3b8cf0" strokeWidth="7" strokeLinecap="round" strokeDasharray="110 132" transform="rotate(-90 32 32)" />
    </svg>
  );
}

/** Logo oficial: o PNG branco usado como máscara e pintado na cor da marca (900×215). */
export function LogoWordmark({ className }: { className?: string }) {
  return (
    <span
      role="img"
      aria-label="AELON"
      className={clsx("block aspect-[900/215] bg-brand", className)}
      style={{ mask: "url(/aelon-branco.png) center / contain no-repeat", WebkitMask: "url(/aelon-branco.png) center / contain no-repeat" }}
    />
  );
}

/** Logo + nome do produto. */
export function Logo({ size = "md" }: { size?: "md" | "lg" }) {
  return (
    <div className="flex flex-col items-start gap-1.5">
      <LogoWordmark className={size === "lg" ? "h-10" : "h-6"} />
      <span className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-soft">
        <span className="h-2 w-2 rounded-full bg-brand" />
        Análise Médica
      </span>
    </div>
  );
}
