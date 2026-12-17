import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatDate, monthLabel } from "@/lib/format";

// Planilha (CSV com ";" e BOM, que o Excel em português abre direto) com os exames
// e os dados do WHOOP do paciente, em ordem cronológica e com a coluna do mês.
const cell = (v: string) => (/[";\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getCurrentUser())) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  const { id } = await params;
  const p = await db.patient.findUnique({
    where: { id },
    select: { name: true, exams: { orderBy: [{ performedAt: "asc" }, { createdAt: "asc" }], include: { _count: { select: { analyses: true } } } } },
  });
  if (!p) return NextResponse.json({ error: "Paciente não encontrado." }, { status: 404 });

  const rows = [
    ["Mês", "Data", "Categoria", "Tipo", "Laboratório", "Arquivo", "Observações", "Analisado"],
    ...p.exams.map((e) => [
      monthLabel(e.performedAt),
      e.category === "WHOOP" ? "" : formatDate(e.performedAt),
      e.category === "WHOOP" ? "WHOOP" : "Exame",
      e.type,
      e.laboratory ?? "",
      e.fileName,
      e.notes ?? "",
      e.category === "WHOOP" ? "" : e._count.analyses > 0 ? "Sim" : "Não",
    ]),
  ];
  const csv = "﻿" + rows.map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n";
  const slug = p.name.normalize("NFD").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-").toLowerCase();
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="exames-${slug}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
