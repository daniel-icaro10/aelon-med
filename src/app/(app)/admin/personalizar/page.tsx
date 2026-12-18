import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { getLetterhead } from "@/lib/letterhead";
import { PageHeader } from "@/components/ui";
import { CustomizeForm } from "./customize-form";

export const metadata = { title: "Personalizar" };

export default async function CustomizePage() {
  await requireAdmin();
  const [lh, rows] = await Promise.all([
    getLetterhead(),
    db.setting.findMany({ where: { key: { in: ["letterhead.header", "letterhead.footer"] } }, select: { updatedAt: true } }),
  ]);
  // Muda quando uma imagem é trocada, para a prévia não mostrar a imagem antiga do cache.
  const version = String(Math.max(0, ...rows.map((r) => r.updatedAt.getTime())));
  return (
    <>
      <PageHeader title="Personalizar" subtitle="Papel timbrado e médicos responsáveis dos relatórios exportados em PDF e Word." />
      <CustomizeForm hasHeader={!!lh.header} hasFooter={!!lh.footer} version={version} footerText={lh.footerText} responsibles={lh.defaultResponsibles} />
    </>
  );
}
