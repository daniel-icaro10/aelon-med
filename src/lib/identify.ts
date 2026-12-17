import "server-only";
import { db } from "./db";
import { getManusConfig } from "./settings";
import { createTask, getTask, listMessages, uploadFile, ManusError } from "./manus";
import { readStoredFile } from "./storage";

/**
 * Identificação automática dos exames: logo após o upload, uma tarefa curta na Manus
 * lê o tipo, a data de realização e o laboratório de cada arquivo enviado.
 * Até terminar, o exame fica no mês do envio com o tipo provisório abaixo.
 */
export const PENDING_TYPE = "Identificando exame…";

const obj = (properties: Record<string, unknown>) => ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });

const IDENTIFY_SCHEMA = obj({
  exams: {
    type: "array",
    description: "Um item por arquivo anexado.",
    items: obj({
      examId: { type: "string", description: "O identificador do exame, exatamente como informado no pedido." },
      examType: { type: "string", description: "Tipo do exame, curto e padronizado (ex.: Hemograma completo, Perfil lipídico, Ultrassonografia de abdome)." },
      examDate: { type: ["string", "null"], description: "Data de realização ou coleta no formato DD/MM/AAAA; null se não constar no arquivo." },
      laboratory: { type: ["string", "null"], description: "Nome do laboratório ou clínica; null se não constar no arquivo." },
    }),
  },
});

type Identified = { exams: { examId: string; examType: string; examDate: string | null; laboratory: string | null }[] };

/** "28/11/2026" → 2026-11-28 ao meio-dia UTC (mesmo padrão das datas de calendário). */
function parseBrDate(s: string | null): Date | null {
  const m = s?.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const [, d, mo, y] = m.map(Number);
  const date = new Date(Date.UTC(y, mo - 1, d, 12));
  if (date.getUTCMonth() !== mo - 1 || date > new Date() || y < 1950) return null;
  return date;
}

async function failAll(where: { id: { in: string[] } } | { identifyTaskId: string }, error: string) {
  await db.exam.updateMany({ where, data: { identifyStatus: "FAILED", identifyError: error } });
}

/** Envia os arquivos para a Manus e cria a tarefa de identificação. */
export async function startIdentification(examIds: string[]) {
  if (!examIds.length) return;
  const exams = await db.exam.findMany({ where: { id: { in: examIds }, category: "EXAM" }, orderBy: { createdAt: "asc" } });
  try {
    const cfg = await getManusConfig();
    if (!cfg.apiKey) throw new Error("A integração com a Manus não está configurada. Informe tipo e data manualmente ou configure a integração.");
    const conn = { apiKey: cfg.apiKey, baseUrl: cfg.baseUrl };
    const files = [];
    for (const e of exams) files.push({ type: "file" as const, file_id: await uploadFile(conn, e.fileName, await readStoredFile(e.storageKey)), filename: e.fileName });
    const prompt = [
      "Identifique cada arquivo de exame médico anexado. Para cada um, informe o tipo do exame, a data de realização (ou de coleta) e o laboratório ou clínica.",
      "Não analise os resultados e não faça perguntas: apenas identifique. Se uma informação não constar no arquivo, use null.",
      "",
      "ARQUIVOS (na mesma ordem dos anexos)",
      ...exams.map((e, i) => `${i + 1}. examId=${e.id} | arquivo: ${e.fileName}`),
      "",
      "Preencha a saída estruturada usando os examId exatamente como informados.",
    ].join("\n");
    const task = await createTask(conn, { content: [{ type: "text", text: prompt }, ...files], agentProfile: cfg.agentProfile, title: `Aelon · Identificação de ${exams.length} exame(s)`, schema: IDENTIFY_SCHEMA });
    await db.exam.updateMany({ where: { id: { in: exams.map((e) => e.id) } }, data: { identifyStatus: "RUNNING", identifyTaskId: task.task_id, identifyError: null } });
  } catch (e) {
    await failAll({ id: { in: exams.map((x) => x.id) } }, (e as Error).message);
  }
}

/** Consulta a tarefa e, se terminou, grava tipo, data e laboratório nos exames. */
export async function syncIdentification(taskId: string) {
  const cfg = await getManusConfig();
  if (!cfg.apiKey) return;
  const conn = { apiKey: cfg.apiKey, baseUrl: cfg.baseUrl };
  try {
    const task = await getTask(conn, taskId);
    if (task.status === "running" || (task.status === "stopped" && task.has_running_background_jobs)) return;
    if (task.status === "error" || task.status === "deleted") return failAll({ identifyTaskId: taskId }, `A tarefa de identificação terminou com status "${task.status}".`);
    const events = await listMessages(conn, taskId, 30);
    const structured = events.find((e) => e.type === "structured_output_result")?.structured_output_result;
    if (!structured) return task.status === "waiting" ? failAll({ identifyTaskId: taskId }, "A identificação pediu mais informações em vez de concluir.") : undefined;
    if (!structured.success) return failAll({ identifyTaskId: taskId }, structured.error || "Não foi possível identificar os exames.");

    const found = new Map((structured.value as Identified).exams.map((x) => [x.examId, x]));
    const exams = await db.exam.findMany({ where: { identifyTaskId: taskId, identifyStatus: "RUNNING" } });
    for (const e of exams) {
      const x = found.get(e.id);
      const date = parseBrDate(x?.examDate ?? null);
      const type = x?.examType?.trim();
      await db.exam.update({
        where: { id: e.id },
        data: {
          type: type || e.type,
          performedAt: date ?? e.performedAt,
          laboratory: x?.laboratory?.trim() || null,
          identifyStatus: type && date ? "DONE" : "FAILED",
          identifyError: type && date ? null : !x ? "O arquivo não foi identificado." : !date ? "A data do exame não foi encontrada no arquivo." : "O tipo do exame não foi identificado.",
        },
      });
    }
  } catch (e) {
    if (e instanceof ManusError && (e.status ?? 0) >= 500) return; // instabilidade temporária: tenta na próxima consulta
    await failAll({ identifyTaskId: taskId }, (e as Error).message);
  }
}

/** Atualiza as identificações em andamento de um paciente. Devolve quantas ainda estão em andamento. */
export async function syncPatientIdentifications(patientId: string) {
  const running = await db.exam.findMany({ where: { patientId, identifyStatus: "RUNNING", identifyTaskId: { not: null } }, distinct: ["identifyTaskId"], select: { identifyTaskId: true } });
  for (const r of running) await syncIdentification(r.identifyTaskId!);
  return db.exam.count({ where: { patientId, identifyStatus: { in: ["PENDING", "RUNNING"] } } });
}
