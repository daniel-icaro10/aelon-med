import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { renderReportPdf } from "@/lib/pdf";
import { loadReportExport } from "@/lib/report-export";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getCurrentUser())) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  const { id } = await params;
  const loaded = await loadReportExport(id);
  if (!loaded) return NextResponse.json({ error: "Relatório não encontrado." }, { status: 404 });
  const pdf = await renderReportPdf(loaded.data);
  return new NextResponse(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${loaded.fileBase}.pdf"`, "Cache-Control": "private, no-store" },
  });
}
