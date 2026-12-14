import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { renderReportPdf } from "@/lib/pdf";
import type { AnalysisResult } from "@/lib/analysis-types";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getCurrentUser())) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  const { id } = await params;
  const r = await db.report.findUnique({ where: { id }, include: { analysis: { include: { patient: true, exams: { include: { exam: true } } } } } });
  if (!r) return NextResponse.json({ error: "Relatório não encontrado." }, { status: 404 });
  const pdf = await renderReportPdf({
    report: r,
    patient: r.analysis.patient,
    exams: r.analysis.exams.map((x) => x.exam).sort((a, b) => a.performedAt.getTime() - b.performedAt.getTime()),
    result: r.analysis.result as AnalysisResult | null,
  });
  const name = `relatorio-${r.analysis.patient.name.normalize("NFD").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-").toLowerCase()}-${r.createdAt.toISOString().slice(0, 10)}.pdf`;
  return new NextResponse(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "private, no-store" },
  });
}
