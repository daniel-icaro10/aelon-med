import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { renderReportDocx } from "@/lib/docx";
import { loadReportExport } from "@/lib/report-export";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getCurrentUser())) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  const { id } = await params;
  const loaded = await loadReportExport(id);
  if (!loaded) return NextResponse.json({ error: "Relatório não encontrado." }, { status: 404 });
  const docx = await renderReportDocx(loaded.data);
  return new NextResponse(new Uint8Array(docx), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${loaded.fileBase}.docx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
