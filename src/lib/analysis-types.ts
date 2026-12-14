/** Formato do resultado estruturado devolvido pela análise (compartilhado com o front). */
export type ValueStatus = "normal" | "alto" | "baixo" | "alterado" | "indeterminado";
export type Trend = "subiu" | "desceu" | "estavel" | "sem_comparacao";

export type AnalysisResult = {
  summary: string;
  exams: { examId: string; examType: string; examDate: string; interpretation: string }[];
  values: {
    examId: string;
    name: string;
    value: string;
    unit: string | null;
    referenceRange: string | null;
    status: ValueStatus;
    previousValue: string | null;
    previousDate: string | null;
    trend: Trend;
  }[];
  attentionPoints: { title: string; detail: string; severity: "baixa" | "moderada" | "alta" }[];
  evolution: string;
  conclusion: string;
  /** Sugestão de conduta (rascunho para o profissional). Análises antigas não têm. */
  conduct?: string;
};

export const STATUS_LABEL: Record<ValueStatus, string> = {
  normal: "Normal",
  alto: "Acima",
  baixo: "Abaixo",
  alterado: "Alterado",
  indeterminado: "Sem referência",
};

export const TREND_LABEL: Record<Trend, string> = {
  subiu: "↑ subiu",
  desceu: "↓ desceu",
  estavel: "→ estável",
  sem_comparacao: "—",
};
