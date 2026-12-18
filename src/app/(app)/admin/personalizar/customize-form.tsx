"use client";
import { useActionState, useEffect, useState } from "react";
import { ImagePlus, Save } from "lucide-react";
import { saveCustomization, type CustomizeState } from "./actions";
import { submitKeepingValues } from "@/lib/form";
import { ResponsiblesField } from "@/components/responsibles-field";
import { LogoWordmark } from "@/components/logo";
import { Alert, Card } from "@/components/ui";
import type { Responsible } from "@/lib/responsibles";

type Slot = "header" | "footer";
const SLOT_LABEL: Record<Slot, string> = { header: "Cabeçalho", footer: "Rodapé" };
const MAX_BYTES = 5 * 1024 * 1024; // igual a MAX_LETTERHEAD_BYTES no servidor

/** Imagem mostrada na prévia: a nova escolhida, a gravada no servidor ou nenhuma. */
function useSlotImage(slot: Slot, saved: boolean, version: string) {
  const [picked, setPicked] = useState<{ file: File; url: string } | null>(null);
  const [remove, setRemove] = useState(false);
  const setFile = (file: File | null) => {
    if (picked) URL.revokeObjectURL(picked.url);
    setPicked(file ? { file, url: URL.createObjectURL(file) } : null);
  };
  const src = picked?.url ?? (saved && !remove ? `/api/letterhead/${slot}?v=${version}` : null);
  return { src, file: picked?.file ?? null, setFile, remove, setRemove };
}

function SlotInput({ slot, saved, img, hint }: { slot: Slot; saved: boolean; img: ReturnType<typeof useSlotImage>; hint: string }) {
  return (
    <div>
      <label className="label" htmlFor={`${slot}File`}>{SLOT_LABEL[slot]}</label>
      <p className="-mt-0.5 mb-2 text-xs text-muted">{hint}</p>
      <label htmlFor={`${slot}File`} className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-line-strong px-4 py-3 text-sm hover:border-brand hover:bg-brand/5">
        <ImagePlus className="h-5 w-5 shrink-0 text-brand" />
        <span className="min-w-0 truncate">{img.file ? img.file.name : saved ? "Trocar a imagem (PNG ou JPG, até 5 MB)" : "Escolher imagem (PNG ou JPG, até 5 MB)"}</span>
      </label>
      <input id={`${slot}File`} name={`${slot}File`} type="file" accept="image/png,image/jpeg" className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0] ?? null;
          // O servidor recusa acima de 5 MB: avisa aqui, antes de enviar.
          if (file && file.size > MAX_BYTES) {
            alert("A imagem passa de 5 MB. Reduza o tamanho e tente de novo.");
            e.target.value = "";
            return;
          }
          img.setFile(file);
          img.setRemove(false);
        }} />
      {saved && !img.file && (
        <label className="mt-2 flex items-center gap-2 text-sm text-muted">
          <input type="checkbox" name={`${slot}Remove`} checked={img.remove} onChange={(e) => img.setRemove(e.target.checked)} />
          Remover a imagem do {SLOT_LABEL[slot].toLowerCase()}{slot === "header" ? " (volta para a faixa azul padrão)" : ""}
        </label>
      )}
    </div>
  );
}

export function CustomizeForm({ hasHeader, hasFooter, version, footerText, responsibles }: { hasHeader: boolean; hasFooter: boolean; version: string; footerText: string; responsibles: Responsible[] }) {
  const [state, action, pending] = useActionState<CustomizeState, FormData>(saveCustomization, {});
  const header = useSlotImage("header", hasHeader, version);
  const footer = useSlotImage("footer", hasFooter, version);
  const [text, setText] = useState(footerText);

  // Depois de salvar, a prévia passa a mostrar o que está gravado no servidor.
  useEffect(() => {
    if (!state.ok) return;
    header.setFile(null); header.setRemove(false);
    footer.setFile(null); footer.setRemove(false);
    document.querySelectorAll<HTMLInputElement>('input[type="file"]').forEach((i) => { i.value = ""; });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  return (
    <form onSubmit={submitKeepingValues(action)} className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="space-y-6">
        <Card title="Papel timbrado do relatório">
          <div className="space-y-6">
            <SlotInput slot="header" saved={hasHeader} img={header}
              hint="Faixa do topo de todas as páginas, na largura da folha. Ex.: logo e nome da clínica. Ideal: 2480 px de largura (A4 em 300 dpi)." />
            <SlotInput slot="footer" saved={hasFooter} img={footer}
              hint="Faixa do pé de todas as páginas, na largura da folha. Opcional." />
            <div>
              <label className="label" htmlFor="footerText">Texto do rodapé</label>
              <p className="-mt-0.5 mb-2 text-xs text-muted">Opcional. Ex.: endereço, telefone e site da clínica. Sai em letra pequena, acima da imagem do rodapé.</p>
              <textarea id="footerText" name="footerText" rows={2} maxLength={300} value={text} onChange={(e) => setText(e.target.value)} className="input"
                placeholder="Rua Exemplo, 100 · São Paulo/SP · (11) 0000-0000 · clinica.com.br" />
            </div>
          </div>
        </Card>
        <Card title="Médicos responsáveis padrão">
          <p className="mb-3 text-sm text-muted">Já vêm preenchidos em cada relatório novo. Dá para trocar em cada relatório antes de finalizar.</p>
          <ResponsiblesField defaultValue={responsibles} />
        </Card>
        {state.error && <Alert>{state.error}</Alert>}
        {state.ok && !pending && <Alert tone="green">{state.ok}</Alert>}
        <div className="flex justify-end">
          <button className="btn-primary" disabled={pending}><Save className="h-4 w-4" />{pending ? "Salvando…" : "Salvar personalização"}</button>
        </div>
      </div>

      {/* Prévia de uma página do relatório */}
      <div className="xl:sticky xl:top-6 xl:self-start">
        <p className="label">Prévia</p>
        <div className="relative mx-auto flex aspect-[210/297] w-full max-w-[360px] flex-col overflow-hidden rounded-md border border-line bg-white shadow-[0_8px_30px_#0f1e3314]">
          {header.src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={header.src} alt="Cabeçalho" className="block max-h-[19%] w-full object-contain" />
          ) : (
            <div className="relative h-[8%] shrink-0 bg-brand after:absolute after:inset-x-0 after:bottom-0 after:h-[4%] after:bg-[#b9d6fa]">
              <div className="flex h-full items-center px-[9.4%]"><LogoWordmark className="h-[38%] bg-white" /></div>
            </div>
          )}
          <div className="flex-1 space-y-[3%] px-[9.4%] pt-[5%]">
            <div className="h-2.5 w-2/3 rounded bg-ink/80" />
            <div className="h-6 rounded bg-[#f5f7f9] ring-1 ring-line" />
            {[0, 1, 2].map((k) => (
              <div key={k} className="space-y-1.5 pt-1">
                <div className="h-1.5 w-1/3 rounded bg-brand/70" />
                {[100, 100, 100, 72].map((w, j) => <div key={j} className="h-1 rounded bg-line-strong" style={{ width: `${w}%` }} />)}
              </div>
            ))}
          </div>
          <div className="shrink-0">
            <div className="flex items-end gap-2 px-[9.4%] pb-[2.5%]">
              <p className="flex-1 text-center text-[6px] leading-tight text-muted">{text}</p>
              <span className="text-[6px] text-muted">1/2</span>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {footer.src && <img src={footer.src} alt="Rodapé" className="block max-h-[13%] w-full object-contain" />}
          </div>
        </div>
        <p className="mt-2 text-center text-xs text-muted">Vale para o PDF e para o Word.</p>
      </div>
    </form>
  );
}
