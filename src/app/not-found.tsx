import Link from "next/link";
export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center p-6 text-center">
      <p className="text-sm font-semibold text-brand">404</p>
      <h1 className="mt-2 text-2xl font-semibold">Página não encontrada</h1>
      <Link href="/" className="btn-primary mt-6">Voltar ao painel</Link>
    </main>
  );
}
