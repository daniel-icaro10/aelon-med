"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { str } from "@/lib/format";
import { AGENT_PROMPT_MAX, PROVIDERS } from "@/lib/agents";

export type AgentFormState = { error?: string };

export async function saveAgent(_: AgentFormState, fd: FormData): Promise<AgentFormState> {
  const user = await requireUser();
  const id = str(fd.get("id"));
  const name = str(fd.get("name")) ?? "";
  const description = str(fd.get("description"));
  const provider = String(fd.get("provider") ?? "");
  const prompt = String(fd.get("prompt") ?? "").replace(/\r\n?/g, "\n").trim();
  const active = fd.get("active") === "on";

  if (name.length < 3) return { error: "Dê um nome ao agente (mínimo 3 letras)." };
  if (!PROVIDERS.some((p) => p.value === provider)) return { error: "Escolha a IA que vai executar o agente." };
  if (prompt.length < 10) return { error: "Escreva o prompt do agente." };
  if (prompt.length > AGENT_PROMPT_MAX) return { error: `O prompt passou do limite de ${AGENT_PROMPT_MAX.toLocaleString("pt-BR")} caracteres.` };

  const data = { name: name.slice(0, 80), description: description?.slice(0, 200) ?? null, provider: provider as "MANUS" | "CLAUDE", prompt, active };
  if (id) {
    const { count } = await db.agent.updateMany({ where: { id }, data });
    if (!count) return { error: "Este agente foi excluído por outra pessoa. Volte para a lista de agentes." };
  } else {
    await db.agent.create({ data: { ...data, createdById: user.id } });
  }
  revalidatePath("/agentes");
  redirect("/agentes");
}

export async function deleteAgent(fd: FormData) {
  await requireUser();
  // As análises feitas com o agente continuam, com o nome dele guardado.
  await db.agent.deleteMany({ where: { id: String(fd.get("id")) } });
  revalidatePath("/agentes");
  redirect("/agentes");
}
