import "server-only";
import { db } from "./db";
import { getClaudeConfig, getManusConfig } from "./settings";
import { CLAUDE_TIMEOUT_MS, runClaudeAnalysis } from "./claude";
import { createTask, getTask, listMessages, uploadFile, ManusError } from "./manus";
import { readStoredFile } from "./storage";
import { age, formatDate } from "./format";
import { inlineItems } from "./list-items";
import type { AnalysisResult } from "./analysis-types";
import { STATUS_LABEL } from "./analysis-types";
import { lessonsFor, recordVersion, validatedReportsFor, type ValidatedReport } from "./learning";

/** JSON Schema do structured output da Manus: todo objeto com additionalProperties=false e todos os campos em required. */
const str = (description: string) => ({ type: "string", description });
const nstr = (description: string) => ({ type: ["string", "null"], description });
const obj = (properties: Record<string, unknown>) => ({
  type: "object",
  additionalProperties: false,
  required: Object.keys(properties),
  properties,
});

export const RESULT_SCHEMA = obj({
  summary: str("Resumo técnico dos dados do paciente e do conjunto de exames analisados."),
  exams: {
    type: "array",
    description: "Um item por exame anexado.",
    items: obj({
      examId: str("O identificador do exame, exatamente como informado no pedido."),
      examType: str("Tipo do exame."),
      examDate: str("Data de realização (DD/MM/AAAA)."),
      interpretation: str("Interpretação técnica dos resultados deste exame."),
    }),
  },
  values: {
    type: "array",
    description: "Todos os parâmetros com valor numérico ou qualitativo lidos nos exames.",
    items: obj({
      examId: str("Identificador do exame de onde o valor foi lido."),
      name: str("Nome do parâmetro, como no laudo."),
      value: str("Valor medido, como no laudo."),
      unit: nstr("Unidade de medida, se houver."),
      referenceRange: nstr("Faixa de referência impressa no próprio exame; null se o exame não informar."),
      status: { type: "string", enum: ["normal", "alto", "baixo", "alterado", "indeterminado"], description: "Comparação com a faixa de referência do exame; 'indeterminado' quando não houver faixa." },
      previousValue: nstr("Valor do mesmo parâmetro no exame anterior mais recente do paciente, se houver."),
      previousDate: nstr("Data (DD/MM/AAAA) desse valor anterior."),
      trend: { type: "string", enum: ["subiu", "desceu", "estavel", "sem_comparacao"], description: "Tendência em relação ao valor anterior." },
    }),
  },
  attentionPoints: {
    type: "array",
    description: "Pontos que merecem atenção do profissional.",
    items: obj({
      title: str("Título curto."),
      detail: str("Explicação técnica."),
      severity: { type: "string", enum: ["baixa", "moderada", "alta"], description: "Relevância." },
    }),
  },
  evolution: str("Evolução no tempo comparando com exames e análises anteriores; diga explicitamente se não houver histórico."),
  conclusion: str("Síntese final técnica para apoio à avaliação do profissional responsável."),
  conduct: str("Sugestão de conduta para o profissional revisar: orientações, exames complementares, encaminhamentos e periodicidade de acompanhamento. Não indique medicamentos nem doses."),
});

export function buildPrompt(args: {
  patient: Awaited<ReturnType<typeof loadPatient>>;
  exams: { id: string; type: string; performedAt: Date; laboratory: string | null; notes: string | null; fileName: string }[];
  history: { date: Date; values: AnalysisResult["values"]; examDates: Record<string, string> }[];
  /** Relatórios anteriores do paciente já finalizados (texto validado pelo profissional). */
  validated?: ValidatedReport[];
  /** Aprendizados aprovados pela administração a partir das correções de análises anteriores. */
  lessons?: { text: string }[];
  instructions: string;
  agent: { name: string; prompt: string } | null;
  maxLength: number;
}) {
  const { patient, exams, history } = args;
  const lines: string[] = [];
  lines.push(
    "Você é um assistente de análise técnica de exames médicos para a plataforma Aelon Análise Médica.",
    "Leia TODOS os arquivos anexados (laudos em PDF ou imagem) e os dados do paciente abaixo e produza uma análise técnica estruturada em português do Brasil.",
    "",
    "Regras:",
    "- Use somente as faixas de referência impressas no próprio exame para classificar os valores. Se o exame não trouxer faixa, use status 'indeterminado'.",
    "- Compare com os valores anteriores do mesmo paciente informados em HISTÓRICO e com os exames anexados de datas diferentes.",
    "- Não invente valores. Se um arquivo estiver ilegível, diga isso na interpretação do exame.",
    "- O texto apoia a avaliação de um profissional de saúde: seja técnico e objetivo, não prescreva tratamento e não feche diagnóstico.",
    "- Em 'conduct', sugira a conduta como rascunho para o profissional revisar (orientações, exames complementares, encaminhamentos, acompanhamento), sem indicar medicamentos ou doses.",
    "- Não faça perguntas: conclua a tarefa com as informações disponíveis.",
  );
  // As instruções vêm antes dos dados: se o texto for cortado no limite de tamanho, perde-se histórico, não o pedido.
  if (args.agent?.prompt.trim()) {
    lines.push("", `INSTRUÇÕES DO AGENTE "${args.agent.name}" (siga junto com as regras acima; as regras acima prevalecem em caso de conflito)`, args.agent.prompt.trim());
  }
  if (args.instructions.trim()) lines.push("", "INSTRUÇÕES ADICIONAIS DA CLÍNICA", args.instructions.trim());
  if (args.lessons?.length) {
    lines.push(
      "",
      "APRENDIZADOS DA CLÍNICA (correções feitas por profissionais em análises anteriores e aprovadas pela administração; aplique-os sempre que couberem, sem contrariar as regras acima)",
      ...args.lessons.map((l) => `- ${l.text}`),
    );
  }
  lines.push(
    "",
    "PACIENTE",
    `Nome: ${patient.name}`,
    `Sexo: ${patient.sex ?? "não informado"}`,
    `Idade: ${age(patient.birthDate) ?? "não informada"}${patient.birthDate ? ` (nascimento ${formatDate(patient.birthDate)})` : ""}`,
    `Histórico clínico: ${patient.medicalHistory?.replace(/\s*\n+\s*/g, " | ") || "não informado"}`,
    `Medicações em uso: ${inlineItems(patient.medications) || "não informado"}`,
    `Alergias: ${inlineItems(patient.allergies) || "não informado"}`,
    `Observações: ${patient.notes ?? "—"}`,
    "",
    "EXAMES ANEXADOS (na mesma ordem dos arquivos)",
  );
  exams.forEach((e, i) => {
    lines.push(`${i + 1}. examId=${e.id} | tipo: ${e.type} | realizado em ${formatDate(e.performedAt)}${e.laboratory ? ` | laboratório: ${e.laboratory}` : ""} | arquivo: ${e.fileName}${e.notes ? ` | observações: ${e.notes}` : ""}`);
  });
  const tail = "\n\nPreencha a saída estruturada com o resultado. Use os examId exatamente como informados acima.";
  // Só o histórico é cortado quando o texto passa do limite: instruções, paciente e lista de exames vão sempre inteiros.
  let text = lines.join("\n");
  // Caso extremo (histórico clínico enorme no cadastro): mantém o limite, como antes.
  if (text.length + tail.length > args.maxLength) return text.slice(0, args.maxLength - tail.length) + tail;

  // Primeiro o que o profissional já validou: vale mais que os números soltos quando falta espaço.
  const validated = args.validated ?? [];
  if (validated.length) {
    text += "\n\nRELATÓRIOS ANTERIORES VALIDADOS PELO PROFISSIONAL (mais recente primeiro; use para manter a continuidade do acompanhamento e não repetir o que já foi descartado)";
    const clip = (s: string, n: number) => { const t = s.trim(); return t.length > n ? t.slice(0, n) + "…" : t || "—"; };
    for (const v of validated) {
      const block = `\n• Relatório finalizado em ${formatDate(v.date)}${v.by ? ` por ${v.by}` : ""}\n  Conclusão: ${clip(v.conclusion, 1500)}\n  Pontos de atenção: ${clip(v.attention, 1200)}\n  Conduta Aelon: ${clip(v.conduct, 1500)}`;
      if (text.length + block.length + tail.length > args.maxLength) {
        text += "\n(relatórios mais antigos omitidos por tamanho)";
        break;
      }
      text += block;
    }
  }

  text += "\n\nHISTÓRICO (valores de análises anteriores deste paciente)";
  if (!history.length) text += "\nNenhuma análise anterior registrada.";
  for (const h of history) {
    const vals = h.values.slice(0, 40).map((v) => `${v.name}: ${v.value}${v.unit ? " " + v.unit : ""} (${STATUS_LABEL[v.status] ?? v.status}, exame de ${h.examDates[v.examId] ?? "data não informada"})`);
    const line = `\nAnálise de ${formatDate(h.date)}: ${vals.join("; ") || "sem valores"}`;
    if (text.length + line.length + tail.length > args.maxLength) {
      text += "\n(histórico mais antigo omitido por tamanho)";
      break;
    }
    text += line;
  }
  return text + tail;
}

/** Limite do texto do pedido: a Manus recebe um texto mais curto; o Claude lê bem mais. */
export const PROMPT_MAX = { MANUS: 18_000, CLAUDE: 100_000 } as const;

const loadPatient = (id: string) => db.patient.findUniqueOrThrow({ where: { id } });

/** agentId vazio = análise padrão, feita pela Manus com a configuração da integração. */
export async function createAnalysis(patientId: string, examIds: string[], userId: string, agentId?: string | null) {
  if (!examIds.length) throw new Error("Selecione ao menos um exame.");
  const exams = await db.exam.findMany({ where: { id: { in: examIds }, patientId, category: "EXAM" } });
  if (exams.length !== examIds.length) throw new Error("Exame inválido para este paciente.");
  const agent = agentId ? await db.agent.findFirst({ where: { id: agentId, active: true } }) : null;
  if (agentId && !agent) throw new Error("O agente escolhido não existe mais ou está desativado.");
  return db.analysis.create({
    data: {
      patientId,
      createdById: userId,
      status: "PENDING",
      provider: agent?.provider ?? "MANUS",
      agentId: agent?.id ?? null,
      agentName: agent?.name ?? null,
      exams: { create: exams.map((e) => ({ examId: e.id })) },
    },
  });
}

/**
 * Monta o pedido (dados do paciente, histórico, prompt do agente) e o envia para a IA do agente:
 * na Manus cria uma tarefa acompanhada por syncAnalysis; no Claude espera a resposta e já grava o resultado.
 */
export async function startAnalysis(analysisId: string) {
  const cfg = await getManusConfig();
  const analysis = await db.analysis.findUniqueOrThrow({
    where: { id: analysisId },
    include: { exams: { include: { exam: true } }, agent: true },
  });
  try {
    const patient = await loadPatient(analysis.patientId);
    const exams = analysis.exams.map((x) => x.exam).sort((a, b) => a.performedAt.getTime() - b.performedAt.getTime());

    const previous = await db.analysis.findMany({
      where: { patientId: patient.id, status: "COMPLETED", id: { not: analysis.id } },
      orderBy: { createdAt: "desc" },
      take: 3,
      include: { exams: { include: { exam: { select: { id: true, performedAt: true } } } } },
    });
    const history = previous.map((p) => ({
      date: p.createdAt,
      values: ((p.result as AnalysisResult | null)?.values ?? []).filter((v) => !examIdsOf(analysis).includes(v.examId)),
      examDates: Object.fromEntries(p.exams.map((x) => [x.exam.id, formatDate(x.exam.performedAt)])),
    }));
    const [validated, lessons] = await Promise.all([
      validatedReportsFor(patient.id, analysis.id),
      lessonsFor(analysis.agentId, analysis.provider),
    ]);
    const prompt = buildPrompt({ patient, exams, history, validated, lessons, instructions: cfg.instructions, agent: analysis.agent, maxLength: PROMPT_MAX[analysis.provider] });
    // Guarda o que foi usado, para saber depois de onde veio cada melhoria.
    await db.analysis.update({ where: { id: analysisId }, data: { context: { lessonIds: lessons.map((l) => l.id), validatedReportIds: validated.map((v) => v.id) } } });

    if (analysis.provider === "CLAUDE") {
      const claude = await getClaudeConfig();
      if (!claude.apiKey) throw new Error("A integração com o Claude não está configurada. Um administrador deve cadastrar a chave em Administração › Integração.");
      await db.analysis.update({
        where: { id: analysisId },
        data: { status: "RUNNING", agentProfile: claude.model, startedAt: new Date(), error: null },
      });
      const files = [];
      for (const e of exams) files.push({ fileName: e.fileName, mimeType: e.mimeType, data: await readStoredFile(e.storageKey) });
      const result = await runClaudeAnalysis<AnalysisResult>(
        { apiKey: claude.apiKey, model: claude.model, effort: claude.effort },
        {
          system: "Você é um assistente de análise técnica de exames médicos da plataforma Aelon Análise Médica. Responda em português do Brasil, somente no formato estruturado pedido.",
          prompt,
          files,
          schema: RESULT_SCHEMA,
        },
      );
      // A análise pode ter sido excluída ou refeita enquanto o Claude respondia.
      const current = await db.analysis.findUnique({ where: { id: analysisId }, select: { status: true } });
      if (current?.status === "RUNNING") await completeAnalysis(analysisId, result);
      return;
    }

    if (!cfg.apiKey) throw new Error("A integração com a Manus não está configurada. Um administrador deve cadastrar a chave em Administração › Integração.");
    const conn = { apiKey: cfg.apiKey, baseUrl: cfg.baseUrl };
    const fileParts = [];
    for (const e of exams) {
      const data = await readStoredFile(e.storageKey);
      const fileId = await uploadFile(conn, e.fileName, data);
      fileParts.push({ type: "file" as const, file_id: fileId, filename: e.fileName });
    }
    const task = await createTask(conn, {
      content: [{ type: "text", text: prompt }, ...fileParts],
      agentProfile: cfg.agentProfile,
      title: `Aelon · ${analysis.agent ? analysis.agent.name.slice(0, 40) + " · " : ""}Análise ${patient.name.split(" ")[0]} · ${formatDate(new Date())}`,
      schema: RESULT_SCHEMA,
    });
    await db.analysis.update({
      where: { id: analysisId },
      data: { status: "RUNNING", manusTaskId: task.task_id, manusTaskUrl: task.task_url, agentProfile: cfg.agentProfile, startedAt: new Date(), error: null },
    });
  } catch (e) {
    await db.analysis.updateMany({ where: { id: analysisId }, data: { status: "FAILED", error: (e as Error).message, completedAt: new Date() } });
  }
}

/** Passado este tempo sem resposta, a análise pelo Claude é dada como perdida (a chamada é cancelada aos 25 min). */
const CLAUDE_STALE_MS = CLAUDE_TIMEOUT_MS + 5 * 60 * 1000;

const examIdsOf = (a: { exams: { examId: string }[] }) => a.exams.map((x) => x.examId);

/** Consulta a Manus e, se a tarefa terminou, grava o resultado e gera o rascunho do relatório. */
export async function syncAnalysis(analysisId: string) {
  const analysis = await db.analysis.findUniqueOrThrow({ where: { id: analysisId } });
  if (analysis.status === "RUNNING" && analysis.provider === "CLAUDE") {
    // O Claude responde dentro do próprio servidor; se ele reiniciou no meio, a análise ficaria parada para sempre.
    const startedAt = analysis.startedAt?.getTime() ?? analysis.createdAt.getTime();
    if (Date.now() - startedAt > CLAUDE_STALE_MS) return fail(analysisId, "A análise pelo Claude não terminou no tempo esperado (o servidor pode ter reiniciado). Tente novamente.");
    return "RUNNING";
  }
  if (analysis.status !== "RUNNING" || !analysis.manusTaskId) return analysis.status;
  const cfg = await getManusConfig();
  if (!cfg.apiKey) return analysis.status;
  const conn = { apiKey: cfg.apiKey, baseUrl: cfg.baseUrl };
  try {
    const task = await getTask(conn, analysis.manusTaskId);
    if (task.status === "running" || (task.status === "stopped" && task.has_running_background_jobs)) return "RUNNING";
    if (task.status === "error" || task.status === "deleted") {
      const events = await listMessages(conn, analysis.manusTaskId, 20).catch(() => []);
      const err = events.find((e) => e.type === "error_message")?.error_message?.content;
      return fail(analysisId, err || `A tarefa terminou com status "${task.status}" na Manus.`);
    }
    const events = await listMessages(conn, analysis.manusTaskId, 30);
    const structured = events.find((e) => e.type === "structured_output_result")?.structured_output_result;
    if (task.status === "waiting" && !structured) {
      const ask = events.find((e) => e.type === "assistant_message")?.assistant_message?.content;
      return fail(analysisId, `A análise pediu mais informações em vez de concluir: ${ask ?? "(sem detalhes)"}. Abra a tarefa na Manus ou refaça a análise.`);
    }
    if (!structured) return "RUNNING"; // resultado estruturado ainda não publicado
    if (!structured.success) return fail(analysisId, structured.error || "A análise não conseguiu gerar o resultado estruturado.");
    await completeAnalysis(analysisId, structured.value as AnalysisResult);
    return "COMPLETED";
  } catch (e) {
    if (e instanceof ManusError && (e.status ?? 0) >= 500) return "RUNNING"; // instabilidade temporária
    return fail(analysisId, (e as Error).message);
  }
}

async function fail(id: string, error: string) {
  await db.analysis.update({ where: { id }, data: { status: "FAILED", error, completedAt: new Date() } });
  return "FAILED" as const;
}

export async function completeAnalysis(analysisId: string, result: AnalysisResult) {
  const analysis = await db.analysis.findUniqueOrThrow({ where: { id: analysisId }, include: { patient: true, exams: { include: { exam: true } } } });
  const examById = Object.fromEntries(analysis.exams.map((x) => [x.exam.id, x.exam]));
  const report = buildReportText(result, (id) => examById[id]);
  const title = `Relatório técnico · ${analysis.patient.name}`;
  await db.$transaction(async (tx) => {
    await tx.analysis.update({ where: { id: analysisId }, data: { status: "COMPLETED", result: result as object, completedAt: new Date(), error: null } });
    const existing = await tx.report.findUnique({ where: { analysisId }, select: { id: true } });
    if (existing) return;
    // A versão 1 guarda o texto original da IA, antes de qualquer edição do profissional.
    const created = await tx.report.create({ data: { analysisId, title, ...report } });
    await recordVersion(tx, created.id, "AI", { title, ...report }, null);
  });
}

export function buildReportText(r: AnalysisResult, examOf: (id: string) => { type: string; performedAt: Date } | undefined) {
  const findings = r.exams.map((e) => {
    const exam = examOf(e.examId);
    const header = `${exam?.type ?? e.examType} (${exam ? formatDate(exam.performedAt) : e.examDate})`;
    const flagged = r.values.filter((v) => v.examId === e.examId && v.status !== "normal" && v.status !== "indeterminado");
    const flagsTxt = flagged.length
      ? "\nValores fora da referência: " + flagged.map((v) => `${v.name} ${v.value}${v.unit ? " " + v.unit : ""} (ref. ${v.referenceRange ?? "—"}, ${STATUS_LABEL[v.status].toLowerCase()})`).join("; ") + "."
      : "\nSem valores fora das faixas de referência informadas.";
    return `${header}\n${e.interpretation}${flagsTxt}`;
  });
  const sev = { alta: "Alta", moderada: "Moderada", baixa: "Baixa" } as const;
  return {
    summary: r.summary,
    findings: findings.join("\n\n"),
    attention: r.attentionPoints.length ? r.attentionPoints.map((p) => `• [${sev[p.severity]}] ${p.title}: ${p.detail}`).join("\n") : "Nenhum ponto de atenção identificado.",
    evolution: r.evolution,
    conclusion: r.conclusion,
    conduct: r.conduct ?? "",
  };
}
