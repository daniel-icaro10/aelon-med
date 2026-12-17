import "server-only";
import { db } from "./db";
import type { Prisma, ReportVersionKind } from "@/generated/prisma/client";

/** Campos de texto do relatório que entram em cada versão. */
export const REPORT_FIELDS = ["title", "summary", "findings", "attention", "evolution", "conclusion", "conduct"] as const;
export type ReportField = (typeof REPORT_FIELDS)[number];
export type ReportText = Record<ReportField, string>;

export const FIELD_LABEL: Record<ReportField, string> = {
  title: "Título",
  summary: "Resumo dos dados",
  findings: "Achados por exame",
  attention: "Pontos de atenção",
  evolution: "Evolução no tempo",
  conclusion: "Conclusão",
  conduct: "Conduta Aelon",
};

export const VERSION_KIND_LABEL: Record<ReportVersionKind, string> = {
  AI: "Gerado pela IA",
  SAVED: "Rascunho salvo",
  FINAL: "Finalizado",
};

/** Quebras de linha do navegador (\r\n) viram \n: sem isso toda linha apareceria como alterada. */
export const normalizeText = (s: string | null | undefined) => (s ?? "").replace(/\r\n?/g, "\n");
export const pickText = (r: ReportText): ReportText => Object.fromEntries(REPORT_FIELDS.map((f) => [f, normalizeText(r[f])])) as ReportText;
export const sameText = (a: ReportText, b: ReportText) => REPORT_FIELDS.every((f) => (a[f] ?? "") === (b[f] ?? ""));

/**
 * Grava uma nova versão do relatório. Não grava rascunho igual à versão anterior;
 * a finalização é sempre registrada, mesmo sem mudança de texto.
 */
export async function recordVersion(tx: Prisma.TransactionClient, reportId: string, kind: ReportVersionKind, text: ReportText, authorName: string | null) {
  const last = await tx.reportVersion.findFirst({ where: { reportId }, orderBy: { number: "desc" } });
  if (last && kind === "SAVED" && sameText(pickText(last), text)) return null;
  return tx.reportVersion.create({ data: { reportId, number: (last?.number ?? 0) + 1, kind, authorName, ...pickText(text) } });
}

// ---------- O que entra no pedido das próximas análises ----------

/** Limites para o bloco de aprendizados não tomar o espaço dos dados do paciente. */
const LESSONS_MAX = 40;
const LESSONS_CHARS = { MANUS: 4_000, CLAUDE: 12_000 } as const;

/** Aprendizados ativos que valem para a análise: os gerais e os do agente escolhido. */
export async function lessonsFor(agentId: string | null, provider: "MANUS" | "CLAUDE") {
  const rows = await db.lesson.findMany({
    where: { status: "ACTIVE", OR: [{ agentId: null }, ...(agentId ? [{ agentId }] : [])] },
    // Os do agente primeiro (mais específicos), depois os mais recentes.
    orderBy: [{ agentId: { sort: "asc", nulls: "last" } }, { updatedAt: "desc" }],
    take: LESSONS_MAX,
    select: { id: true, text: true },
  });
  const out: { id: string; text: string }[] = [];
  let used = 0;
  for (const r of rows) {
    const t = r.text.trim().replace(/\s+/g, " ");
    if (used + t.length > LESSONS_CHARS[provider]) break;
    out.push({ id: r.id, text: t });
    used += t.length;
  }
  return out;
}

export type ValidatedReport = { id: string; date: Date; by: string | null; conclusion: string; attention: string; conduct: string };

/** Relatórios FINALIZADOS do mesmo paciente: o texto validado pelo profissional. */
export async function validatedReportsFor(patientId: string, excludeAnalysisId: string, take = 3): Promise<ValidatedReport[]> {
  const rows = await db.report.findMany({
    where: { status: "FINAL", analysis: { patientId, id: { not: excludeAnalysisId } } },
    orderBy: { finalizedAt: "desc" },
    take,
    select: { id: true, finalizedAt: true, finalizedBy: true, createdAt: true, conclusion: true, attention: true, conduct: true },
  });
  return rows.map((r) => ({ id: r.id, date: r.finalizedAt ?? r.createdAt, by: r.finalizedBy, conclusion: r.conclusion, attention: r.attention, conduct: r.conduct }));
}

// ---------- Proteção: aprendizados valem para todos os pacientes ----------

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ");
const CPF = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/;
const NAME_STOP = new Set(["de", "da", "do", "das", "dos", "e"]);

/** Devolve o motivo se o texto parece trazer dados de paciente (CPF ou nome de um paciente cadastrado). */
export async function lessonPrivacyProblem(text: string): Promise<string | null> {
  if (CPF.test(text)) return "O texto parece conter um CPF. Aprendizados valem para todos os pacientes e não podem ter dados pessoais.";
  const t = ` ${norm(text).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ")} `;
  const patients = await db.patient.findMany({ select: { name: true } });
  for (const p of patients) {
    const parts = norm(p.name).replace(/[^a-z ]/g, " ").split(" ").filter((w) => w.length > 1 && !NAME_STOP.has(w));
    if (parts.length < 2) continue;
    // Nome e sobrenome juntos, ou o nome completo, identificam o paciente.
    const pairs = [`${parts[0]} ${parts[1]}`, `${parts[0]} ${parts[parts.length - 1]}`, parts.join(" ")];
    if (pairs.some((n) => t.includes(` ${n} `))) return `O texto cita o paciente "${p.name}". Escreva o aprendizado de forma geral, sem nome, CPF ou outros dados de paciente.`;
  }
  return null;
}
