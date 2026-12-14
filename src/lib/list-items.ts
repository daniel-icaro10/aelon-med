/**
 * Campos clínicos em lista (histórico, medicações, alergias) são gravados como
 * texto, um item por linha. Textos antigos separados por ";" também viram itens.
 */
export function splitItems(text: string | null | undefined): string[] {
  if (!text) return [];
  return text.split(/\r?\n|;/).map((s) => s.trim().replace(/\.$/, "").trim()).filter(Boolean);
}

export const joinItems = (items: string[]) => items.map((s) => s.trim()).filter(Boolean).join("\n");

/** Para frases corridas (IA, PDF, resumo): "item 1; item 2". */
export const inlineItems = (text: string | null | undefined) => splitItems(text).join("; ");
