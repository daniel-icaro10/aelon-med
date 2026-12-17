/** Trecho de uma comparação: igual, removido (só no antes) ou incluído (só no depois). */
export type DiffPart = { kind: "same" | "del" | "ins"; text: string };

/** Acima disso (palavras antes × depois) a comparação fina fica cara: devolve o bloco inteiro trocado. */
const MAX_CELLS = 4_000_000;

/** Separa em palavras mantendo espaços e quebras de linha, para remontar o texto igual. */
const tokenize = (s: string) => s.match(/\s+|[^\s]+/g) ?? [];

/** Comparação palavra a palavra (maior subsequência comum). */
export function diffWords(before: string, after: string): DiffPart[] {
  before = before.replace(/\r\n?/g, "\n");
  after = after.replace(/\r\n?/g, "\n");
  if (before === after) return before ? [{ kind: "same", text: before }] : [];
  const a = tokenize(before);
  const b = tokenize(after);
  // Prefixo e sufixo iguais ficam fora da tabela: costuma sobrar só o trecho editado.
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length, endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB--; }
  const midA = a.slice(start, endA);
  const midB = b.slice(start, endB);
  const parts: DiffPart[] = [];
  const push = (kind: DiffPart["kind"], text: string) => {
    if (!text) return;
    const last = parts[parts.length - 1];
    if (last?.kind === kind) last.text += text;
    else parts.push({ kind, text });
  };
  push("same", a.slice(0, start).join(""));

  if (midA.length * midB.length > MAX_CELLS) {
    push("del", midA.join(""));
    push("ins", midB.join(""));
  } else {
    const n = midA.length, m = midB.length;
    // lcs[i][j] = tamanho da maior subsequência comum de midA[i..] e midB[j..]
    const lcs = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
    for (let i = n - 1; i >= 0; i--)
      for (let j = m - 1; j >= 0; j--)
        lcs[i][j] = midA[i] === midB[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (midA[i] === midB[j]) { push("same", midA[i]); i++; j++; }
      else if (lcs[i + 1][j] >= lcs[i][j + 1]) { push("del", midA[i]); i++; }
      else { push("ins", midB[j]); j++; }
    }
    while (i < n) push("del", midA[i++]);
    while (j < m) push("ins", midB[j++]);
  }
  push("same", a.slice(endA).join(""));
  return parts;
}

/** Quanto do texto mudou (0 a 1), contando palavras removidas e incluídas. */
export function changeRatio(parts: DiffPart[]) {
  const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
  let same = 0, changed = 0;
  for (const p of parts) {
    if (p.kind === "same") same += words(p.text);
    else changed += words(p.text);
  }
  return same + changed ? changed / (same + changed) : 0;
}
