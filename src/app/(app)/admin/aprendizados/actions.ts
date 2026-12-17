"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { getClaudeConfig } from "@/lib/settings";
import { runClaudeAnalysis } from "@/lib/claude";
import { buildReportText } from "@/lib/analysis";
import type { AnalysisResult } from "@/lib/analysis-types";
import { FIELD_LABEL, REPORT_FIELDS, lessonPrivacyProblem, pickText, type ReportText } from "@/lib/learning";

export type LessonState = { ok?: string; error?: string; saved?: number };

const PATH = "/admin/aprendizados";
const MAX_LESSON = 600;

async function readLesson(fd: FormData) {
  const text = String(fd.get("text") ?? "").replace(/\r\n?/g, "\n").trim().replace(/[ \t]+\n/g, "\n");
  const agentId = String(fd.get("agentId") ?? "") || null;
  if (text.length < 10) return { error: "Escreva o aprendizado (pelo menos 10 caracteres)." };
  if (text.length > MAX_LESSON) return { error: `Use até ${MAX_LESSON} caracteres: aprendizados curtos e diretos funcionam melhor.` };
  if (agentId && !(await db.agent.findUnique({ where: { id: agentId }, select: { id: true } }))) return { error: "Agente não encontrado." };
  const problem = await lessonPrivacyProblem(text);
  if (problem) return { error: problem };
  return { text, agentId };
}

export async function createLesson(_: LessonState, fd: FormData): Promise<LessonState> {
  const user = await requireAdmin();
  const r = await readLesson(fd);
  if ("error" in r) return { error: r.error };
  const sourceFeedbackId = String(fd.get("sourceFeedbackId") ?? "") || null;
  await db.$transaction(async (tx) => {
    await tx.lesson.create({ data: { text: r.text, agentId: r.agentId, sourceFeedbackId, createdByName: user.name } });
    if (sourceFeedbackId) await tx.analysisFeedback.update({ where: { id: sourceFeedbackId }, data: { status: "USED" } });
  });
  revalidatePath(PATH);
  return { ok: "Aprendizado ativado: vale a partir da próxima análise.", saved: Date.now() };
}

export async function updateLesson(_: LessonState, fd: FormData): Promise<LessonState> {
  await requireAdmin();
  const id = String(fd.get("id"));
  const r = await readLesson(fd);
  if ("error" in r) return { error: r.error };
  await db.lesson.update({ where: { id }, data: { text: r.text, agentId: r.agentId } });
  revalidatePath(PATH);
  return { ok: "Aprendizado atualizado.", saved: Date.now() };
}

export async function setLessonStatus(fd: FormData) {
  await requireAdmin();
  const status = fd.get("status") === "ACTIVE" ? "ACTIVE" : "ARCHIVED";
  if (status === "ACTIVE") {
    // Reativar passa de novo pela checagem: o cadastro de pacientes pode ter mudado.
    const lesson = await db.lesson.findUniqueOrThrow({ where: { id: String(fd.get("id")) } });
    if (await lessonPrivacyProblem(lesson.text)) return;
  }
  await db.lesson.update({ where: { id: String(fd.get("id")) }, data: { status } });
  revalidatePath(PATH);
}

export async function setFeedbackStatus(fd: FormData) {
  await requireAdmin();
  const status = fd.get("status") === "PENDING" ? "PENDING" : "DISMISSED";
  await db.analysisFeedback.update({ where: { id: String(fd.get("id")) }, data: { status } });
  revalidatePath(PATH);
}

// ---------- Sugestão com o Claude ----------

export type SuggestState = { suggestions?: { text: string; problem: string | null }[]; error?: string };

const SUGGEST_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["lessons"],
  properties: {
    lessons: {
      type: "array",
      description: "De 0 a 3 aprendizados gerais. Vazio se as correções forem específicas deste paciente e não ensinarem nada reaproveitável.",
      items: { type: "string", description: "Uma regra curta e direta (até 300 caracteres), no imperativo, sem nenhum dado do paciente." },
    },
  },
} as const;

/** Compara o texto da IA com o finalizado e pede ao Claude regras gerais para as próximas análises. */
export async function suggestLessons(feedbackId: string): Promise<SuggestState> {
  await requireAdmin();
  const claude = await getClaudeConfig();
  if (!claude.apiKey) return { error: "Cadastre a chave do Claude em Administração › Integração para usar as sugestões." };
  const fb = await db.analysisFeedback.findUnique({
    where: { id: feedbackId },
    include: {
      agent: { select: { name: true } },
      report: {
        include: {
          versions: { orderBy: { number: "asc" } },
          analysis: { include: { exams: { include: { exam: true } } } },
        },
      },
    },
  });
  if (!fb) return { error: "Avaliação não encontrada." };
  const { report } = fb;
  // Base: a versão da IA; relatórios anteriores ao histórico usam o texto montado do resultado guardado.
  const aiVersion = report.versions.find((v) => v.kind === "AI");
  let before: ReportText | null = aiVersion ? pickText(aiVersion) : null;
  if (!before && report.analysis.result) {
    const examById = Object.fromEntries(report.analysis.exams.map((x) => [x.exam.id, x.exam]));
    before = { title: report.title, ...buildReportText(report.analysis.result as AnalysisResult, (id) => examById[id]) };
  }
  const after = pickText(report);
  const changed = before ? REPORT_FIELDS.filter((f) => f !== "title" && before![f] !== after[f]) : [];

  const parts = [
    "Você ajuda a melhorar um assistente de IA que redige relatórios técnicos de exames médicos para profissionais de saúde.",
    "Abaixo estão: a avaliação do profissional sobre um relatório gerado pela IA e as seções que ele reescreveu antes de finalizar.",
    "Extraia de 0 a 3 APRENDIZADOS GERAIS: regras que melhorariam as próximas análises de QUALQUER paciente.",
    "",
    "Regras para os aprendizados:",
    "- Nunca inclua dados deste paciente: nome, CPF, idade exata, datas, laboratório, valores específicos dele ou detalhes do histórico pessoal.",
    "- Escreva no imperativo, em português do Brasil, com até 300 caracteres cada. Ex.: \"Ao comparar com exames anteriores, informe o intervalo de tempo entre eles.\"",
    "- Foque no que a IA fez de errado ou deixou de fazer (classificação de valores, comparação, estrutura, tom, conduta).",
    "- Não sugira prescrever medicamentos ou doses, nem fechar diagnóstico.",
    "- Se as correções forem só de estilo pontual ou específicas deste caso, devolva a lista vazia.",
    "",
    `AVALIAÇÃO: nota ${fb.rating ?? "não informada"} de 5${fb.agent ? ` · agente "${fb.agent.name}"` : ""}`,
    `Comentário do profissional: ${fb.note || "(sem comentário)"}`,
  ];
  if (!before) parts.push("", "(Não há a versão original da IA para comparar; use só a avaliação.)");
  else if (!changed.length) parts.push("", "O profissional não alterou o texto das seções.");
  else for (const f of changed) parts.push("", `### ${FIELD_LABEL[f]}`, "TEXTO DA IA:", before[f].slice(0, 4000), "TEXTO FINAL DO PROFISSIONAL:", after[f].slice(0, 4000));

  try {
    const out = await runClaudeAnalysis<{ lessons: string[] }>(
      { apiKey: claude.apiKey, model: claude.model, effort: "medium" },
      { system: "Responda somente no formato estruturado pedido.", prompt: parts.join("\n"), files: [], schema: SUGGEST_SCHEMA },
    );
    const lessons = (out.lessons ?? []).map((t) => t.trim()).filter(Boolean).slice(0, 3);
    if (!lessons.length) return { suggestions: [] };
    const suggestions = await Promise.all(lessons.map(async (text) => ({ text, problem: await lessonPrivacyProblem(text) })));
    return { suggestions };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
