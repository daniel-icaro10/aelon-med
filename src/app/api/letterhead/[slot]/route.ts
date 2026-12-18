import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getLetterheadImage } from "@/lib/letterhead";

/** Imagem atual do papel timbrado (cabeçalho ou rodapé), para a pré-visualização da tela Personalizar. */
export async function GET(_: Request, { params }: { params: Promise<{ slot: string }> }) {
  if (!(await getCurrentUser())) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  const { slot } = await params;
  if (slot !== "header" && slot !== "footer") return NextResponse.json({ error: "Não encontrado." }, { status: 404 });
  const img = await getLetterheadImage(slot);
  if (!img) return NextResponse.json({ error: "Sem imagem." }, { status: 404 });
  return new NextResponse(new Uint8Array(img.data), {
    headers: { "Content-Type": img.mime, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}
