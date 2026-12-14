import "server-only";
import { readFile, unlink } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { db } from "./db";

// Os arquivos de exame ficam no PostgreSQL (tabela StoredFile), assim o deploy
// não depende de disco permanente. Arquivos antigos gravados em disco
// (UPLOAD_DIR) continuam sendo lidos e apagados normalmente.
const root = () => path.resolve(/* turbopackIgnore: true */ process.env.UPLOAD_DIR || "./storage/uploads");

export const ALLOWED_MIME: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "text/csv": "csv",
};
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

export async function saveFile(data: Buffer, mimeType: string) {
  const ext = ALLOWED_MIME[mimeType];
  if (!ext) throw new Error("Tipo de arquivo não permitido.");
  const now = new Date();
  const key = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, "0")}/${randomUUID()}.${ext}`;
  await db.storedFile.create({ data: { key, data: new Uint8Array(data) } });
  return key;
}

function resolveKey(key: string) {
  const full = path.resolve(root(), key);
  if (!full.startsWith(root())) throw new Error("Caminho inválido.");
  return full;
}

export async function readStoredFile(key: string): Promise<Buffer> {
  const row = await db.storedFile.findUnique({ where: { key } });
  if (row) return Buffer.from(row.data);
  return readFile(/* turbopackIgnore: true */ resolveKey(key));
}

export async function deleteStoredFile(key: string) {
  await db.storedFile.deleteMany({ where: { key } });
  await unlink(resolveKey(key)).catch(() => {});
}

/** Confere a assinatura do arquivo para não confiar só no Content-Type enviado. */
export function sniffMime(buf: Buffer): string | null {
  if (buf.subarray(0, 4).toString() === "%PDF") return "application/pdf";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  return null;
}

/** CSV (exportação do WHOOP): extensão .csv e conteúdo de texto UTF-8, sem bytes nulos. */
export function isCsv(fileName: string, buf: Buffer) {
  if (!/\.csv$/i.test(fileName) || buf.includes(0)) return false;
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(buf);
    return true;
  } catch {
    return false;
  }
}
