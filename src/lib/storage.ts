import "server-only";
import { mkdir, readFile, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

const root = () => path.resolve(/* turbopackIgnore: true */ process.env.UPLOAD_DIR || "./storage/uploads");

export const ALLOWED_MIME: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
};
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

export async function saveFile(data: Buffer, mimeType: string) {
  const ext = ALLOWED_MIME[mimeType];
  if (!ext) throw new Error("Tipo de arquivo não permitido.");
  const now = new Date();
  const key = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, "0")}/${randomUUID()}.${ext}`;
  const full = path.join(root(), key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, data);
  return key;
}

function resolveKey(key: string) {
  const full = path.resolve(root(), key);
  if (!full.startsWith(root())) throw new Error("Caminho inválido.");
  return full;
}

export const readStoredFile = (key: string) => readFile(/* turbopackIgnore: true */ resolveKey(key));
export const deleteStoredFile = (key: string) => unlink(resolveKey(key)).catch(() => {});

/** Confere a assinatura do arquivo para não confiar só no Content-Type enviado. */
export function sniffMime(buf: Buffer): string | null {
  if (buf.subarray(0, 4).toString() === "%PDF") return "application/pdf";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  return null;
}
