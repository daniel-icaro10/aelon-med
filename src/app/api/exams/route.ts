import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { MAX_UPLOAD_BYTES, saveFile, sniffMime } from "@/lib/storage";
import { parseDateInput, str } from "@/lib/format";

export async function POST(req: Request) {
  if (!(await getCurrentUser())) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  const fd = await req.formData();
  const patientId = str(fd.get("patientId"));
  const type = str(fd.get("type"));
  const performedAt = parseDateInput(fd.get("performedAt"));
  const notes = str(fd.get("notes"));
  const files = fd.getAll("file").filter((f): f is File => f instanceof File && f.size > 0);

  if (!patientId || !(await db.patient.findUnique({ where: { id: patientId }, select: { id: true } })))
    return NextResponse.json({ error: "Paciente não encontrado." }, { status: 404 });
  if (!type) return NextResponse.json({ error: "Informe o tipo de exame." }, { status: 400 });
  if (!performedAt) return NextResponse.json({ error: "Informe a data de realização." }, { status: 400 });
  if (!files.length) return NextResponse.json({ error: "Selecione ao menos um arquivo." }, { status: 400 });

  const created = [];
  for (const file of files) {
    if (file.size > MAX_UPLOAD_BYTES) return NextResponse.json({ error: `${file.name}: arquivo acima de 25 MB.` }, { status: 400 });
    const buf = Buffer.from(await file.arrayBuffer());
    const mime = sniffMime(buf);
    if (!mime) return NextResponse.json({ error: `${file.name}: envie PDF, JPG ou PNG.` }, { status: 400 });
    const storageKey = await saveFile(buf, mime);
    created.push(
      await db.exam.create({
        data: { patientId, type, performedAt, notes, fileName: file.name, mimeType: mime, sizeBytes: file.size, storageKey },
      }),
    );
  }
  await db.patient.update({ where: { id: patientId }, data: { updatedAt: new Date() } });
  return NextResponse.json({ ok: true, ids: created.map((e) => e.id) });
}
