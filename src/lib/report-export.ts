import "server-only";
import { db } from "./db";
import type { AnalysisResult } from "./analysis-types";
import { getLetterhead, type Letterhead } from "./letterhead";
import { parseResponsibles, type Responsible } from "./responsibles";

/** Tudo o que o PDF e o Word precisam para montar o relatório. */
export type ReportExport = {
  report: { title: string; summary: string; findings: string; attention: string; evolution: string; conclusion: string; conduct: string; status: "DRAFT" | "FINAL"; finalizedAt: Date | null; finalizedBy: string | null; createdAt: Date };
  patient: { name: string; document: string | null; birthDate: Date | null; sex: string | null };
  exams: { id: string; type: string; performedAt: Date }[];
  result: AnalysisResult | null;
  responsibles: Responsible[];
  letterhead: Letterhead;
};

export const REPORT_SECTIONS = (r: ReportExport["report"]) => ({
  before: [["Resumo dos dados", r.summary], ["Achados por exame", r.findings]] as const,
  after: [["Pontos de atenção", r.attention], ["Evolução no tempo", r.evolution], ["Conclusão", r.conclusion], ["Conduta Aelon", r.conduct]] as const,
});

export async function loadReportExport(id: string): Promise<{ data: ReportExport; fileBase: string } | null> {
  const r = await db.report.findUnique({ where: { id }, include: { analysis: { include: { patient: true, exams: { include: { exam: true } } } } } });
  if (!r) return null;
  const letterhead = await getLetterhead();
  const fileBase = `relatorio-${r.analysis.patient.name.normalize("NFD").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-").toLowerCase()}-${r.createdAt.toISOString().slice(0, 10)}`;
  return {
    fileBase,
    data: {
      report: r,
      patient: r.analysis.patient,
      exams: r.analysis.exams.map((x) => x.exam).sort((a, b) => a.performedAt.getTime() - b.performedAt.getTime()),
      result: r.analysis.result as AnalysisResult | null,
      responsibles: parseResponsibles(r.responsibles),
      letterhead,
    },
  };
}
