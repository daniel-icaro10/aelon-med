import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import sharp from "sharp";

/** Teto de uma requisição à API do Claude é 32 MB; reserva folga para o prompt e o JSON da requisição. */
const MAX_REQUEST_FILES_BASE64 = 30 * 1024 * 1024;

/** A API aceita até 5 MB por imagem (já em base64). */
const MAX_IMAGE_BASE64 = 5 * 1024 * 1024;
/** Lado maior da imagem enviada: acima disso o servidor reduziria de qualquer forma. */
const IMAGE_MAX_SIDE = 2400;

/** Tempo máximo de uma análise no Claude; depois disso a chamada é cancelada. */
export const CLAUDE_TIMEOUT_MS = 25 * 60 * 1000;

/** Modelos com fallback no servidor quando um classificador de segurança recusa o pedido. */
const FALLBACK_MODELS = new Set(["claude-opus-5-5", "claude-sonnet-5-5"]);

export type ClaudeConn = { apiKey: string; model: string; effort: string };

export type ClaudeFile = { fileName: string; mimeType: string; data: Buffer };

const client = (apiKey: string) => new Anthropic({ apiKey, maxRetries: 3 });

/**
 * A saída estruturada do Claude aceita "anyOf", mas não lista "type": ["string", "null"].
 * Converte o schema da análise (escrito para a Manus) para a forma aceita, sem alterar o original.
 */
export function toClaudeSchema(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(toClaudeSchema);
  if (!node || typeof node !== "object") return node;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(node)) out[k] = toClaudeSchema(v);
  if (Array.isArray(out.type)) {
    const { type, ...rest } = out;
    return { ...rest, anyOf: (type as string[]).map((t) => ({ type: t })) };
  }
  return out;
}

/**
 * Fotos de celular costumam passar de 5 MB e vir giradas (orientação EXIF).
 * Endireita e reduz para JPEG quando a imagem é grande demais para a API.
 */
async function prepareImage(f: ClaudeFile): Promise<{ media_type: "image/jpeg" | "image/png"; data: string }> {
  const original = { media_type: f.mimeType as "image/jpeg" | "image/png", data: f.data.toString("base64") };
  if (original.data.length <= MAX_IMAGE_BASE64) return original;
  for (const [side, quality] of [[IMAGE_MAX_SIDE, 85], [1800, 75], [1400, 70]] as const) {
    const buf = await sharp(f.data).rotate().resize({ width: side, height: side, fit: "inside", withoutEnlargement: true }).jpeg({ quality }).toBuffer();
    const data = buf.toString("base64");
    if (data.length <= MAX_IMAGE_BASE64) return { media_type: "image/jpeg", data };
  }
  throw new Error(`A imagem "${f.fileName}" é grande demais para o Claude mesmo depois de reduzida. Envie o exame em PDF.`);
}

async function fileBlock(f: ClaudeFile): Promise<Anthropic.Beta.BetaContentBlockParam> {
  if (f.mimeType === "application/pdf") {
    return { type: "document", title: f.fileName, source: { type: "base64", media_type: "application/pdf", data: f.data.toString("base64") } };
  }
  if (f.mimeType === "image/jpeg" || f.mimeType === "image/png") {
    let img;
    try {
      img = await prepareImage(f);
    } catch (e) {
      throw e instanceof Error && e.message.startsWith("A imagem") ? e : new Error(`Não foi possível ler a imagem "${f.fileName}".`);
    }
    return { type: "image", source: { type: "base64", ...img } };
  }
  // CSV e outros textos vão como documento de texto simples.
  return { type: "document", title: f.fileName, source: { type: "text", media_type: "text/plain", data: f.data.toString("utf8") } };
}

/** Mensagem de erro em português para as falhas da API do Claude. */
export function claudeErrorMessage(e: unknown): string {
  if (e instanceof Anthropic.APIUserAbortError || (e instanceof Error && (e.name === "AbortError" || e.name === "TimeoutError"))) return `O Claude não terminou a análise em ${CLAUDE_TIMEOUT_MS / 60000} minutos. Selecione menos exames ou use um esforço menor.`;
  if (e instanceof Anthropic.AuthenticationError) return "A chave da API do Claude foi recusada. Confira em Administração › Integração.";
  if (e instanceof Anthropic.PermissionDeniedError) return "A chave da API do Claude não tem permissão para este modelo.";
  if (e instanceof Anthropic.NotFoundError) return "O modelo do Claude configurado não foi encontrado para esta conta.";
  if (e instanceof Anthropic.RateLimitError) return "Limite de uso da API do Claude atingido. Tente novamente em alguns minutos.";
  if (e instanceof Anthropic.BadRequestError) return `A API do Claude recusou o pedido: ${e.message}`;
  if (e instanceof Anthropic.APIConnectionError) return "Não foi possível conectar à API do Claude.";
  if (e instanceof Anthropic.APIError) return `Erro na API do Claude (${e.status ?? "sem status"}): ${e.message}`;
  return (e as Error).message;
}

/** Confere a chave e o acesso ao modelo sem gastar tokens. */
export async function testClaude(conn: { apiKey: string; model: string }) {
  try {
    await client(conn.apiKey).models.retrieve(conn.model);
    return { ok: true as const };
  } catch (e) {
    return { ok: false as const, message: claudeErrorMessage(e) };
  }
}

/**
 * Executa a análise no Claude: arquivos dos exames + prompt, com resposta no formato do schema.
 * Roda em streaming porque a leitura de vários laudos pode passar de alguns minutos.
 */
export async function runClaudeAnalysis<T>(conn: ClaudeConn, args: { system: string; prompt: string; files: ClaudeFile[]; schema: object }): Promise<T> {
  const fileBlocks: Anthropic.Beta.BetaContentBlockParam[] = [];
  for (const f of args.files) fileBlocks.push(await fileBlock(f));
  const total = fileBlocks.reduce((n, b) => n + JSON.stringify(b).length, 0);
  if (total > MAX_REQUEST_FILES_BASE64) {
    throw new Error(`Os arquivos somam cerca de ${Math.ceil((total * 3) / 4 / 1024 / 1024)} MB e o Claude aceita por volta de 22 MB por análise. Selecione menos exames ou use um agente da Manus.`);
  }
  const useFallback = FALLBACK_MODELS.has(conn.model);
  const stream = client(conn.apiKey).beta.messages.stream({
    model: conn.model,
    max_tokens: 64000,
    output_config: {
      effort: conn.effort as "medium" | "high" | "xhigh",
      format: { type: "json_schema", schema: toClaudeSchema(args.schema) as Record<string, unknown> },
    },
    ...(useFallback ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
    system: args.system,
    messages: [{ role: "user", content: [...fileBlocks, { type: "text", text: args.prompt }] }],
  }, { signal: AbortSignal.timeout(CLAUDE_TIMEOUT_MS) });

  let message: Anthropic.Beta.BetaMessage;
  try {
    message = await stream.finalMessage();
  } catch (e) {
    throw new Error(claudeErrorMessage(e));
  }
  if (message.stop_reason === "refusal") {
    const why = message.stop_details?.explanation;
    throw new Error(`O Claude recusou a análise${why ? `: ${why}` : "."} Tente outro agente ou a Manus.`);
  }
  if (message.stop_reason === "max_tokens") throw new Error("A resposta do Claude passou do tamanho máximo. Selecione menos exames por análise.");
  const text = message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error("O Claude não devolveu o resultado no formato esperado. Tente novamente.");
  }
}
