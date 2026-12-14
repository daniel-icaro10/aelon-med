
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "./login-form";
import { LogoWordmark } from "@/components/logo";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/");
  return (
    <main className="grid min-h-dvh place-items-center bg-[radial-gradient(ellipse_60%_50%_at_50%_10%,#2563eb14,transparent_70%)] px-4 py-6">
      <div className="w-full max-w-[400px]">
        <div className="flex justify-center"><LogoWordmark className="h-12" /></div>
        <h1 className="mt-5 text-center text-[28px] font-bold tracking-[-0.3px]">Análise Médica</h1>
        <p className="mb-7 mt-1 text-center text-muted">Pacientes, exames e relatórios técnicos com apoio de IA</p>
        <LoginForm />
        <p className="mt-8 text-center text-xs text-muted">Acesso restrito a usuários cadastrados.</p>
      </div>
    </main>
  );
}
