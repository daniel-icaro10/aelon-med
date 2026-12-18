"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { MAX_LETTERHEAD_BYTES, MAX_FOOTER_TEXT, removeLetterheadImage, saveLetterheadTexts, setLetterheadImage, type LetterheadSlot } from "@/lib/letterhead";
import { responsiblesFromForm } from "@/lib/responsibles";
import { normalizeText } from "@/lib/learning";

export type CustomizeState = { ok?: string; error?: string };

export async function saveCustomization(_: CustomizeState, fd: FormData): Promise<CustomizeState> {
  await requireAdmin();
  const slots: LetterheadSlot[] = ["header", "footer"];
  const uploads: [LetterheadSlot, Buffer][] = [];
  for (const slot of slots) {
    const file = fd.get(`${slot}File`);
    if (file instanceof File && file.size > 0) {
      if (file.size > MAX_LETTERHEAD_BYTES) return { error: `A imagem do ${slot === "header" ? "cabeçalho" : "rodapé"} passa de 5 MB.` };
      uploads.push([slot, Buffer.from(await file.arrayBuffer())]);
    }
  }
  try {
    for (const slot of slots) {
      const upload = uploads.find(([s]) => s === slot);
      if (upload) await setLetterheadImage(slot, upload[1]);
      else if (fd.get(`${slot}Remove`) === "on") await removeLetterheadImage(slot);
    }
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Não foi possível gravar a imagem." };
  }
  await saveLetterheadTexts({
    footerText: normalizeText(String(fd.get("footerText") ?? "")).trim().slice(0, MAX_FOOTER_TEXT),
    defaultResponsibles: responsiblesFromForm(fd),
  });
  revalidatePath("/admin/personalizar");
  return { ok: "Personalização salva. Os próximos PDF e Word já saem com ela." };
}
