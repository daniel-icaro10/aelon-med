"use client";
import { useActionState, useState } from "react";
import { UserPlus, KeyRound } from "lucide-react";
import { createUser, resetPassword, type UserFormState } from "./actions";
import { submitKeepingValues } from "@/lib/form";

export function NewUserForm() {
  const [state, action, pending] = useActionState<UserFormState, FormData>(createUser, {});
  return (
    <form key={state.ok} onSubmit={submitKeepingValues(action)} className="space-y-4">
      <div><label className="label">Nome</label><input name="name" required className="input" /></div>
      <div><label className="label">E-mail</label><input name="email" type="email" required className="input" /></div>
      <div><label className="label">Senha inicial</label><input name="password" type="password" required minLength={8} className="input" autoComplete="new-password" /></div>
      <div><label className="label">Perfil</label>
        <select name="role" className="input"><option value="USER">Usuário</option><option value="ADMIN">Administrador</option></select>
      </div>
      {state.error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{state.error}</p>}
      {state.ok && <p className="rounded-lg bg-brand/10 px-3 py-2 text-sm text-brand">{state.ok}</p>}
      <button className="btn-primary w-full" disabled={pending}><UserPlus className="h-4 w-4" />Criar usuário</button>
    </form>
  );
}

export function ResetPassword({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<UserFormState, FormData>(resetPassword, {});
  if (!open) return <button onClick={() => setOpen(true)} className="btn-ghost px-2 text-xs" title="Redefinir senha"><KeyRound className="h-4 w-4" /></button>;
  return (
    <form action={action} className="flex items-center gap-1">
      <input type="hidden" name="id" value={id} />
      <input name="password" type="password" minLength={8} required placeholder="Nova senha" className="input h-8 w-32 py-1 text-xs" autoComplete="new-password" />
      <button className="btn-secondary h-8 px-2 text-xs" disabled={pending}>OK</button>
      {state.ok && <span className="text-xs text-brand">✓</span>}
      {state.error && <span className="text-xs text-danger">{state.error}</span>}
    </form>
  );
}
