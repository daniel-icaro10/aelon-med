/** Médico responsável que assina o relatório. Usado no servidor e no navegador. */
export type Responsible = { name: string; crm: string };

export const MAX_RESPONSIBLES = 6;

/** "123456-SP" vira "CRM 123456-SP"; quem já escreveu "CRM/SP 123456" fica como está. */
export const crmLabel = (crm: string) => (/^crm/i.test(crm.trim()) ? crm.trim() : `CRM ${crm.trim()}`);

/** Lê a lista gravada (JSON) aceitando só itens válidos. */
export function parseResponsibles(value: unknown): Responsible[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((r) => ({ name: String(r?.name ?? "").trim(), crm: String(r?.crm ?? "").trim() }))
    .filter((r) => r.name || r.crm)
    .slice(0, MAX_RESPONSIBLES);
}

/** Lê os campos respName/respCrm de um formulário (um par por médico). */
export function responsiblesFromForm(fd: FormData): Responsible[] {
  const names = fd.getAll("respName").map((v) => String(v));
  const crms = fd.getAll("respCrm").map((v) => String(v));
  return parseResponsibles(names.map((name, i) => ({ name: name.slice(0, 120), crm: (crms[i] ?? "").slice(0, 40) })));
}
