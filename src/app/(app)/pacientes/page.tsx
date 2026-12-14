import Link from "next/link";
import { Plus, Search, Users, ChevronRight } from "lucide-react";
import { db } from "@/lib/db";
import { age, formatCpf, formatDateTime } from "@/lib/format";
import { Card, EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "Pacientes" };

export default async function PatientsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? "").trim();
  const digits = q.replace(/\D/g, "");
  const patients = await db.patient.findMany({
    where: q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, ...(digits.length >= 3 ? [{ document: { contains: digits } }] : []), { document: { contains: q, mode: "insensitive" as const } }] } : {},
    orderBy: { name: "asc" },
    take: 200,
    include: { _count: { select: { exams: true, analyses: true } }, analyses: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } } },
  });

  return (
    <>
      <PageHeader title="Pacientes" subtitle="Cadastro, ficha e histórico de exames de cada paciente."
        actions={<Link href="/pacientes/novo" className="btn-primary"><Plus className="h-4 w-4" />Novo paciente</Link>} />

      <form className="mb-4 flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input name="q" defaultValue={q} placeholder="Buscar por nome ou CPF/documento" className="input pl-9" />
        </div>
        <button className="btn-secondary">Buscar</button>
      </form>

      <Card bodyClassName="p-0">
        {patients.length === 0 ? (
          <EmptyState icon={<Users className="h-5 w-5" />} title={q ? "Nenhum paciente encontrado" : "Nenhum paciente cadastrado"}
            text={q ? "Revise o nome ou documento digitado." : "Cadastre o primeiro paciente para anexar exames."}
            action={!q && <Link href="/pacientes/novo" className="btn-primary"><Plus className="h-4 w-4" />Novo paciente</Link>} />
        ) : (
          <>
            {/* Tabela no computador */}
            <table className="hidden w-full text-sm md:table">
              <thead className="table-head"><tr><th className="px-5 py-3">Paciente</th><th className="px-5 py-3">Documento</th><th className="px-5 py-3">Idade</th><th className="px-5 py-3 text-center">Exames</th><th className="px-5 py-3">Última análise</th><th /></tr></thead>
              <tbody className="divide-y divide-line">
                {patients.map((p) => (
                  <tr key={p.id} className="hover:bg-brand/5">
                    <td className="px-5 py-3"><Link href={`/pacientes/${p.id}`} className="font-medium text-ink hover:text-brand">{p.name}</Link><div className="text-xs text-muted">{p.phone ?? p.email ?? ""}</div></td>
                    <td className="px-5 py-3 tabular-nums text-muted">{formatCpf(p.document)}</td>
                    <td className="px-5 py-3 text-muted">{age(p.birthDate) != null ? `${age(p.birthDate)} anos` : "—"}</td>
                    <td className="px-5 py-3 text-center tabular-nums">{p._count.exams}</td>
                    <td className="px-5 py-3 text-muted">{p.analyses[0] ? formatDateTime(p.analyses[0].createdAt) : "—"}</td>
                    <td className="px-5 py-3 text-right"><Link href={`/pacientes/${p.id}`} className="text-sm font-medium text-brand hover:underline">Abrir ficha</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {/* Lista no celular */}
            <ul className="divide-y divide-line md:hidden">
              {patients.map((p) => (
                <li key={p.id}>
                  <Link href={`/pacientes/${p.id}`} className="flex items-center gap-3 px-4 py-3.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{p.name}</p>
                      <p className="text-xs text-muted">{formatCpf(p.document)} · {p._count.exams} exame(s)</p>
                    </div>
                    <ChevronRight className="h-4 w-4 text-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
    </>
  );
}
