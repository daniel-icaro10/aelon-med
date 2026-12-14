import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { Badge, Card, PageHeader } from "@/components/ui";
import { NewUserForm, ResetPassword } from "./user-forms";
import { setRole, toggleUser } from "./actions";

export const metadata = { title: "Usuários" };

export default async function UsersPage() {
  const me = await requireAdmin();
  const users = await db.user.findMany({ orderBy: [{ active: "desc" }, { name: "asc" }] });
  return (
    <>
      <PageHeader title="Usuários" subtitle="Quem pode acessar o sistema. Administradores também gerenciam usuários e a integração com a IA." />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2" title={`Usuários cadastrados (${users.length})`} bodyClassName="p-0">
          <ul className="divide-y divide-line">
            {users.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-sm font-medium">{u.name}{u.id === me.id && <span className="text-xs font-normal text-muted">(você)</span>}</p>
                  <p className="truncate text-xs text-muted">{u.email} · desde {formatDate(u.createdAt)}</p>
                </div>
                {u.role === "ADMIN" ? <Badge tone="brand">Administrador</Badge> : <Badge>Usuário</Badge>}
                {!u.active && <Badge tone="red">Inativo</Badge>}
                {u.id !== me.id && (
                  <div className="flex items-center gap-1">
                    <ResetPassword id={u.id} />
                    <form action={setRole}><input type="hidden" name="id" value={u.id} /><input type="hidden" name="role" value={u.role === "ADMIN" ? "USER" : "ADMIN"} />
                      <button className="btn-ghost px-2 text-xs">{u.role === "ADMIN" ? "Tornar usuário" : "Tornar admin"}</button></form>
                    <form action={toggleUser}><input type="hidden" name="id" value={u.id} />
                      <button className={u.active ? "btn-ghost px-2 text-xs hover:text-danger" : "btn-ghost px-2 text-xs text-brand"}>{u.active ? "Desativar" : "Reativar"}</button></form>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Novo usuário"><NewUserForm /></Card>
      </div>
    </>
  );
}
