/** Opções de agente compartilhadas entre servidor e tela. */
export const PROVIDERS = [
  { value: "MANUS", label: "Manus IA", hint: "Tarefa na conta Manus; o resultado chega em alguns minutos e pode ser acompanhado na Manus." },
  { value: "CLAUDE", label: "Claude (Anthropic)", hint: "Os laudos são lidos pelo Claude direto pela API da Anthropic." },
] as const;

export const PROVIDER_LABEL: Record<"MANUS" | "CLAUDE", string> = { MANUS: "Manus IA", CLAUDE: "Claude" };

export const AGENT_PROMPT_MAX = 8000;
