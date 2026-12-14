import "server-only";
/**
 * Cliente mínimo da API Manus v2 (https://open.manus.ai/docs/v2).
 * Autenticação pelo cabeçalho x-manus-api-key; todas as respostas trazem { ok, request_id, ... }.
 */

export class ManusError extends Error {
  constructor(message: string, public code?: string, public status?: number) {
    super(message);
  }
}

type Cfg = { apiKey: string; baseUrl: string };

async function call<T>(cfg: Cfg, method: "GET" | "POST", path: string, body?: unknown, query?: Record<string, string>): Promise<T> {
  const url = new URL(path, cfg.baseUrl.endsWith("/") ? cfg.baseUrl : cfg.baseUrl + "/");
  if (query) for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: { "x-manus-api-key": cfg.apiKey, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(60_000),
    });
  } catch (e) {
    throw new ManusError(`Não foi possível conectar à Manus: ${(e as Error).message}`);
  }
  const text = await res.text();
  let json: { ok?: boolean; error?: { code?: string; message?: string } } & Record<string, unknown>;
  try { json = JSON.parse(text); } catch {
    throw new ManusError(`Resposta inválida da Manus (HTTP ${res.status}).`, undefined, res.status);
  }
  if (!res.ok || json.ok === false) {
    const msg = json.error?.message || `HTTP ${res.status}`;
    throw new ManusError(`Manus: ${msg}`, json.error?.code, res.status);
  }
  return json as T;
}

export type ManusContentPart =
  | { type: "text"; text: string }
  | { type: "file"; file_id: string; filename?: string };

/** Envia um arquivo: pede a URL pré-assinada e faz o PUT dos bytes. Retorna o file_id. */
export async function uploadFile(cfg: Cfg, filename: string, data: Buffer) {
  const r = await call<{ file: { id: string }; upload_url: string }>(cfg, "POST", "v2/file.upload", { filename });
  const put = await fetch(r.upload_url, { method: "PUT", body: new Uint8Array(data), signal: AbortSignal.timeout(120_000) });
  if (!put.ok) throw new ManusError(`Falha ao enviar o arquivo ${filename} para a Manus (HTTP ${put.status}).`);
  return r.file.id;
}

export async function createTask(cfg: Cfg, args: {
  content: ManusContentPart[];
  agentProfile: string;
  title: string;
  schema: Record<string, unknown>;
}) {
  return call<{ task_id: string; task_url: string }>(cfg, "POST", "v2/task.create", {
    message: { content: args.content },
    agent_profile: args.agentProfile,
    title: args.title,
    locale: "pt-BR",
    hide_in_task_list: false,
    structured_output_schema: args.schema,
  });
}

export type ManusTask = {
  id: string;
  status: "running" | "stopped" | "waiting" | "error" | "deleted";
  has_running_background_jobs?: boolean;
  task_url?: string;
  credit_usage?: number;
};

export async function getTask(cfg: Cfg, taskId: string) {
  const r = await call<{ task: ManusTask }>(cfg, "GET", "v2/task.detail", undefined, { task_id: taskId });
  return r.task;
}

export type ManusEvent = {
  id: string;
  type: string;
  timestamp: number;
  assistant_message?: { content: string };
  error_message?: { error_type?: string; content: string };
  status_update?: { agent_status: string; brief?: string; description?: string };
  structured_output_result?: { success: boolean; value: unknown; error?: string | null };
};

export async function listMessages(cfg: Cfg, taskId: string, limit = 30) {
  const r = await call<{ messages: ManusEvent[] }>(cfg, "GET", "v2/task.listMessages", undefined, {
    task_id: taskId,
    order: "desc",
    limit: String(limit),
  });
  return r.messages;
}

/** Usa uma chamada barata para validar a chave (task inexistente => not_found, chave ruim => 401/permissão). */
export async function testConnection(cfg: Cfg) {
  try {
    await getTask(cfg, "aelonconnectiontest0000");
    return { ok: true as const };
  } catch (e) {
    const err = e as ManusError;
    if (err.code === "not_found" || err.code === "invalid_argument" || err.status === 404) return { ok: true as const };
    return { ok: false as const, message: err.message };
  }
}
