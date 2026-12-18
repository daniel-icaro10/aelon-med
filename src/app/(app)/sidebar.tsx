"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import clsx from "clsx";
import { LayoutDashboard, Users, FileSearch, Bot, Settings2, UserCog, LogOut, Menu, X, Search, GraduationCap, Palette } from "lucide-react";
import { Logo } from "@/components/logo";
import { logout } from "@/app/login/actions";

type NavUser = { name: string; email: string; role: "ADMIN" | "USER" };

const main = [
  { href: "/", label: "Painel", icon: LayoutDashboard },
  { href: "/pacientes", label: "Pacientes", icon: Users },
  { href: "/analises", label: "Análises e relatórios", icon: FileSearch },
  { href: "/agentes", label: "Agentes", icon: Bot },
];
const admin = [
  { href: "/admin/integracao", label: "Integração", icon: Settings2 },
  { href: "/admin/aprendizados", label: "Aprendizados", icon: GraduationCap },
  { href: "/admin/personalizar", label: "Personalizar", icon: Palette },
  { href: "/admin/usuarios", label: "Usuários", icon: UserCog },
];

function NavLinks({ user, onNavigate }: { user: NavUser; onNavigate?: () => void }) {
  const path = usePathname();
  const isActive = (href: string) =>
    href === "/" ? path === "/" : path.startsWith(href) || (href === "/analises" && path.startsWith("/relatorios")) || (href === "/pacientes" && path.startsWith("/exames"));
  const item = (l: (typeof main)[number]) => (
    <Link key={l.href} href={l.href} onClick={onNavigate}
      className={clsx("flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-sm font-semibold transition",
        isActive(l.href) ? "bg-brand/10 text-brand shadow-[inset_3px_0_0_var(--color-brand)]" : "text-muted hover:bg-brand/5 hover:text-ink")}>
      <l.icon className="h-4 w-4" />{l.label}
    </Link>
  );
  return (
    <nav className="flex flex-1 flex-col gap-1">
      {main.map(item)}
      {user.role === "ADMIN" && (
        <>
          <p className="mb-1 mt-6 px-3 text-[11px] font-bold uppercase tracking-[1.5px] text-brand-soft/70">Administração</p>
          {admin.map(item)}
        </>
      )}
    </nav>
  );
}

/** Busca de pacientes disponível em todas as telas: leva para /pacientes?q=… */
function PatientSearch({ onNavigate }: { onNavigate?: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  return (
    <form role="search" className="relative mb-5"
      onSubmit={(e) => {
        e.preventDefault();
        const term = q.trim();
        router.push(term ? `/pacientes?q=${encodeURIComponent(term)}` : "/pacientes");
        setQ("");
        onNavigate?.();
      }}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar paciente" aria-label="Buscar paciente por nome ou CPF" className="input pl-9" />
    </form>
  );
}

function UserBox({ user }: { user: NavUser }) {
  const initials = user.name.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
  return (
    <div className="mt-6 flex items-center gap-3 border-t border-line px-1 pt-4">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-brand text-xs font-bold text-brand">{initials}</div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{user.name}</p>
        <p className="truncate text-xs text-muted">{user.email}</p>
      </div>
      <form action={logout}>
        <button title="Sair" className="inline-grid h-[34px] w-[34px] place-items-center rounded-[9px] border border-line text-ink hover:border-brand hover:text-brand">
          <LogOut className="h-4 w-4" /><span className="sr-only">Sair</span>
        </button>
      </form>
    </div>
  );
}

export function Sidebar({ user }: { user: NavUser }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {/* Barra superior no celular e tablet */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-surface/95 px-4 py-3 backdrop-blur lg:hidden">
        <Logo />
        <button onClick={() => setOpen(true)} className="inline-grid h-9 w-9 place-items-center rounded-[9px] border border-line hover:border-brand hover:text-brand" aria-label="Abrir menu"><Menu className="h-5 w-5" /></button>
      </header>

      {/* Menu lateral fixo no computador */}
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-[250px] flex-col border-r border-line bg-surface px-3.5 py-6 lg:flex">
        <div className="mb-8 flex justify-center px-2.5"><Logo /></div>
        <PatientSearch />
        <NavLinks user={user} />
        <UserBox user={user} />
      </aside>

      {/* Gaveta no celular */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85%] flex-col border-r border-line-strong bg-surface px-3.5 py-5 shadow-2xl">
            <div className="mb-8 flex items-center justify-between px-2.5">
              <Logo />
              <button onClick={() => setOpen(false)} className="rounded-lg p-1.5 text-muted hover:text-brand" aria-label="Fechar menu"><X className="h-5 w-5" /></button>
            </div>
            <PatientSearch onNavigate={() => setOpen(false)} />
            <NavLinks user={user} onNavigate={() => setOpen(false)} />
            <UserBox user={user} />
          </aside>
        </div>
      )}
    </>
  );
}
