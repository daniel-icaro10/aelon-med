"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { hashPassword, requireAdmin } from "@/lib/auth";

export type UserFormState = { ok?: string; error?: string };

export async function createUser(_: UserFormState, fd: FormData): Promise<UserFormState> {
  await requireAdmin();
  const name = String(fd.get("name") ?? "").trim();
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  const role = fd.get("role") === "ADMIN" ? "ADMIN" : "USER";
  if (name.length < 3) return { error: "Informe o nome." };
  if (!/^\S+@\S+\.\S+$/.test(email)) return { error: "E-mail inválido." };
  if (password.length < 8) return { error: "A senha precisa ter ao menos 8 caracteres." };
  if (await db.user.findUnique({ where: { email } })) return { error: "Já existe um usuário com este e-mail." };
  await db.user.create({ data: { name, email, role, passwordHash: await hashPassword(password) } });
  revalidatePath("/admin/usuarios");
  return { ok: `Usuário ${name} criado.` };
}

export async function toggleUser(fd: FormData) {
  const me = await requireAdmin();
  const id = String(fd.get("id"));
  if (id === me.id) return;
  const u = await db.user.findUniqueOrThrow({ where: { id } });
  await db.user.update({ where: { id }, data: { active: !u.active } });
  if (u.active) await db.session.deleteMany({ where: { userId: id } });
  revalidatePath("/admin/usuarios");
}

export async function setRole(fd: FormData) {
  const me = await requireAdmin();
  const id = String(fd.get("id"));
  if (id === me.id) return;
  await db.user.update({ where: { id }, data: { role: fd.get("role") === "ADMIN" ? "ADMIN" : "USER" } });
  revalidatePath("/admin/usuarios");
}

export async function resetPassword(_: UserFormState, fd: FormData): Promise<UserFormState> {
  await requireAdmin();
  const id = String(fd.get("id"));
  const password = String(fd.get("password") ?? "");
  if (password.length < 8) return { error: "Mínimo de 8 caracteres." };
  await db.user.update({ where: { id }, data: { passwordHash: await hashPassword(password) } });
  await db.session.deleteMany({ where: { userId: id } });
  return { ok: "Senha alterada." };
}
