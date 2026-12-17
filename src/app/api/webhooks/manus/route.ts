import { NextResponse } from "next/server";
import { after } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { getManusConfig } from "@/lib/settings";
import { syncAnalysis } from "@/lib/analysis";
import { syncIdentification } from "@/lib/identify";

/**
 * Recebe eventos da Manus (task_stopped etc.). A Manus não documenta assinatura,
 * então a URL leva um token secreto gerado na tela de integração.
 * O resultado é sempre buscado de novo na API, nunca confiado ao corpo do webhook.
 */
export async function POST(req: Request) {
  const token = new URL(req.url).searchParams.get("token") ?? "";
  const cfg = await getManusConfig();
  const expected = cfg.webhookToken ?? "";
  const valid = expected.length > 0 && token.length === expected.length && timingSafeEqual(Buffer.from(token), Buffer.from(expected));
  if (!valid) return NextResponse.json({ ok: false }, { status: 401 });

  const body = await req.json().catch(() => null) as { event_type?: string; task_detail?: { task_id?: string } } | null;
  const taskId = body?.task_detail?.task_id;
  if (body?.event_type === "task_stopped" && taskId) {
    const analysis = await db.analysis.findFirst({ where: { manusTaskId: taskId }, select: { id: true } });
    if (analysis) after(() => syncAnalysis(analysis.id).then(() => undefined));
    else if (await db.exam.findFirst({ where: { identifyTaskId: taskId }, select: { id: true } })) after(() => syncIdentification(taskId));
  }
  return NextResponse.json({ ok: true });
}
