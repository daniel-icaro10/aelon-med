import "server-only";
import sharp from "sharp";
import { db } from "./db";
import { deleteStoredFile, readStoredFile, saveFile, sniffMime } from "./storage";
import { parseResponsibles, type Responsible } from "./responsibles";

// Papel timbrado do relatório (tela Personalizar): imagem do cabeçalho, imagem do rodapé
// e texto do rodapé. Sem imagem de cabeçalho, o PDF usa a faixa azul padrão da Aelon.
// As imagens ficam na tabela StoredFile; aqui guardamos só a chave delas.

export type LetterheadSlot = "header" | "footer";
export type LetterheadImage = { data: Buffer; mime: "image/png" | "image/jpeg"; width: number; height: number };
export type Letterhead = {
  header: LetterheadImage | null;
  footer: LetterheadImage | null;
  footerText: string;
  defaultResponsibles: Responsible[];
};

const K = {
  header: "letterhead.header",
  footer: "letterhead.footer",
  footerText: "letterhead.footerText",
  responsibles: "report.defaultResponsibles",
} as const;

export const MAX_LETTERHEAD_BYTES = 5 * 1024 * 1024;
export const MAX_FOOTER_TEXT = 300;

async function loadImage(key: string | null): Promise<LetterheadImage | null> {
  if (!key) return null;
  try {
    const data = await readStoredFile(key);
    const mime = sniffMime(data);
    if (mime !== "image/png" && mime !== "image/jpeg") return null;
    const meta = await sharp(data).metadata();
    if (!meta.width || !meta.height) return null;
    return { data, mime, width: meta.width, height: meta.height };
  } catch {
    return null;
  }
}

export async function getLetterhead(): Promise<Letterhead> {
  const rows = await db.setting.findMany({ where: { key: { in: Object.values(K) } } });
  const get = (k: string) => rows.find((r) => r.key === k)?.value ?? null;
  let responsibles: Responsible[] = [];
  try { responsibles = parseResponsibles(JSON.parse(get(K.responsibles) ?? "[]")); } catch { responsibles = []; }
  const [header, footer] = await Promise.all([loadImage(get(K.header)), loadImage(get(K.footer))]);
  return { header, footer, footerText: get(K.footerText) ?? "", defaultResponsibles: responsibles };
}

/** Só os médicos padrão (sem ler as imagens), para pré-preencher o relatório. */
export async function getDefaultResponsibles(): Promise<Responsible[]> {
  const row = await db.setting.findUnique({ where: { key: K.responsibles } });
  try { return parseResponsibles(JSON.parse(row?.value ?? "[]")); } catch { return []; }
}

export async function getLetterheadImage(slot: LetterheadSlot) {
  const row = await db.setting.findUnique({ where: { key: K[slot] } });
  return loadImage(row?.value ?? null);
}

/**
 * Valida e grava a imagem de um lado do papel timbrado (PNG ou JPG).
 * Corrige a rotação da foto e reduz imagens muito grandes para o PDF não pesar.
 */
export async function setLetterheadImage(slot: LetterheadSlot, input: Buffer) {
  const mime = sniffMime(input);
  if (mime !== "image/png" && mime !== "image/jpeg") throw new Error("Envie uma imagem PNG ou JPG.");
  const img = sharp(input).rotate().resize({ width: 2480, withoutEnlargement: true });
  const data = mime === "image/png" ? await img.png().toBuffer() : await img.jpeg({ quality: 90 }).toBuffer();
  const key = await saveFile(data, mime);
  const old = await db.setting.findUnique({ where: { key: K[slot] } });
  await db.setting.upsert({ where: { key: K[slot] }, create: { key: K[slot], value: key }, update: { value: key } });
  if (old?.value) await deleteStoredFile(old.value);
}

export async function removeLetterheadImage(slot: LetterheadSlot) {
  const old = await db.setting.findUnique({ where: { key: K[slot] } });
  if (!old) return;
  await db.setting.delete({ where: { key: K[slot] } });
  await deleteStoredFile(old.value);
}

export async function saveLetterheadTexts(input: { footerText: string; defaultResponsibles: Responsible[] }) {
  const upsert = (key: string, value: string) => db.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
  await db.$transaction([
    upsert(K.footerText, input.footerText.slice(0, MAX_FOOTER_TEXT)),
    upsert(K.responsibles, JSON.stringify(input.defaultResponsibles)),
  ]);
}

/**
 * Tamanho em pontos com que uma imagem do papel timbrado ocupa a página:
 * largura total da folha, com a altura limitada (se passar, reduz e centraliza).
 */
export function fitLetterhead(img: { width: number; height: number }, pageWidth: number, maxHeight: number) {
  let w = pageWidth;
  let h = (img.height / img.width) * w;
  if (h > maxHeight) { w = (maxHeight / h) * w; h = maxHeight; }
  return { width: w, height: h, x: (pageWidth - w) / 2 };
}

export const HEADER_MAX_PT = 160;
export const FOOTER_MAX_PT = 110;
