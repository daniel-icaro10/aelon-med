import { NextResponse, after } from "next/server";
import { PENDING_TYPE, startIdentification } from "@/lib/identify";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { MAX_UPLOAD_BYTES, isCsv, saveFile, sniffMime } from "@/lib/storage";
import { parseDateInput, str } from "@/lib/format";

export async function POST(req: Request) {
  if (!(await getCurrentUser())) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  const fd = await req.formData();
  const patientId = str(fd.get("patientId"));
  const category = fd.get("category") === "WHOOP" ? "WHOOP" : "EXAM";
  // WHOOP: um arquivo por mês, informado como AAAA-MM e guardado no dia 1º.
  const month = str(fd.get("performedMonth"));
  // Exame: só o arquivo. Tipo, data e laboratório são lidos depois pela Manus;
  // até lá o exame fica com o tipo provisório e a data do envio.
  const type = category === "WHOOP" ? "Dados WHOOP" : PENDING_TYPE;
  const performedAt = category === "WHOOP" ? (month && /^\d{4}-\d{2}$/.test(month) ? parseDateInput(`${month}-01`) : null) : parseDateInput(new Date().toISOString().slice(0, 10));
  const notes = str(fd.get("notes"));
  const files = fd.getAll("file").filter((f): f is File => f instanceof File && f.size > 0);

  if (!patientId || !(await db.patient.findUnique({ where: { id: patientId }, select: { id: true } })))
    return NextResponse.json({ error: "Paciente não encontrado." }, { status: 404 });
  if (!performedAt) return NextResponse.json({ error: category === "WHOOP" ? "Informe o mês dos dados." : "Informe a data de realização." }, { status: 400 });
  if (!files.length) return NextResponse.json({ error: "Selecione ao menos um arquivo." }, { status: 400 });

  const created: { id: string }[] = [];
  for (const file of files) {
    if (file.size > MAX_UPLOAD_BYTES) return NextResponse.json({ error: `${file.name}: arquivo acima de 25 MB.` }, { status: 400 });
    const buf = Buffer.from(await file.arrayBuffer());
    const mime = sniffMime(buf) ?? (category === "WHOOP" && isCsv(file.name, buf) ? "text/csv" : null);
    if (!mime) return NextResponse.json({ error: `${file.name}: envie ${category === "WHOOP" ? "CSV, " : ""}PDF, JPG ou PNG.` }, { status: 400 });
    const storageKey = await saveFile(buf, mime);
    created.push(
      await db.exam.create({
        data: { patientId, category, type, performedAt, identifyStatus: category === "EXAM" ? "PENDING" : "DONE", notes, fileName: file.name, mimeType: mime, sizeBytes: file.size, storageKey },
      }),
    );
  }
  await db.patient.update({ where: { id: patientId }, data: { updatedAt: new Date() } });
  // O envio para a Manus roda depois da resposta, sem travar a tela.
  if (category === "EXAM") after(() => startIdentification(created.map((e) => e.id)));
  return NextResponse.json({ ok: true, ids: created.map((e) => e.id) });
}
