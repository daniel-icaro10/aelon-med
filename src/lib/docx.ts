import "server-only";
import {
  AlignmentType, BorderStyle, Document, Footer, Header, HorizontalPositionRelativeFrom, ImageRun, LineRuleType, Packer,
  PageNumber, Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, VerticalPositionRelativeFrom, WidthType,
  type IBorderOptions,
} from "docx";
import sharp from "sharp";
import { readFileSync } from "node:fs";
import path from "node:path";
import { STATUS_LABEL } from "./analysis-types";
import { age, formatCpf, formatDate, formatDateTime } from "./format";
import { FOOTER_MAX_PT, HEADER_MAX_PT, fitLetterhead, type LetterheadImage } from "./letterhead";
import { REPORT_SECTIONS, type ReportExport } from "./report-export";
import { crmLabel } from "./responsibles";

const BRAND = "3B8CF0";
const INK = "12202A";
const MUTED = "5B6B77";
const LINE = "E3E8EC";
const SOFT = "F5F7F9";

const PAGE_W = 595.28; // A4 em pontos
const PAGE_H = 841.89;
const M = 56;
const tw = (pt: number) => Math.round(pt * 20); // pontos → twips
const px = (pt: number) => Math.round((pt * 96) / 72); // pontos → pixels (tamanho das imagens no docx)
const emu = (pt: number) => Math.round(pt * 12700); // pontos → EMU (posição das imagens soltas)

/** Faixa azul padrão com o logo AELON branco, gerada uma vez como PNG (mesmo desenho do PDF). */
let defaultBand: Promise<LetterheadImage | null> | null = null;
function getDefaultBand() {
  defaultBand ??= (async () => {
    try {
      const W = 2480;
      const s = W / PAGE_W;
      const H = Math.round(66.5 * s);
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${Math.round(64 * s)}" fill="#3b8cf0"/><rect y="${Math.round(64 * s)}" width="${W}" height="${H - Math.round(64 * s)}" fill="#b9d6fa"/></svg>`;
      const logo = readFileSync(path.join(/* turbopackIgnore: true */ process.cwd(), "public", "aelon-branco.png"));
      const logoPng = await sharp(logo).resize({ height: Math.round(24 * s) }).png().toBuffer();
      const data = await sharp(Buffer.from(svg)).composite([{ input: logoPng, left: Math.round(M * s), top: Math.round(20 * s) }]).png().toBuffer();
      return { data, mime: "image/png" as const, width: W, height: H };
    } catch {
      return null;
    }
  })();
  return defaultBand;
}

/** Imagem solta (atrás do texto) presa à página, na largura da folha. */
function pageImage(img: LetterheadImage, fit: { width: number; height: number; x: number }, top: number) {
  return new ImageRun({
    type: img.mime === "image/png" ? "png" : "jpg",
    data: img.data,
    transformation: { width: px(fit.width), height: px(fit.height) },
    floating: {
      horizontalPosition: { relative: HorizontalPositionRelativeFrom.PAGE, offset: emu(fit.x) },
      verticalPosition: { relative: VerticalPositionRelativeFrom.PAGE, offset: emu(top) },
      behindDocument: true,
      allowOverlap: true,
    },
  });
}

const run = (text: string, o: { bold?: boolean; size?: number; color?: string; caps?: boolean; spacing?: number } = {}) =>
  new TextRun({ text, bold: o.bold, size: o.size ? o.size * 2 : undefined, color: o.color, allCaps: o.caps, characterSpacing: o.spacing });

/** Texto corrido: um parágrafo por linha, justificado e com espaçamento 1,5. */
const bodyParagraphs = (text: string) =>
  (text.trim() || "—").split(/\r?\n/).map((line) =>
    new Paragraph({ alignment: AlignmentType.JUSTIFIED, spacing: { line: 360, lineRule: LineRuleType.AUTO, after: 0 }, children: [run(line)] }));

const sectionTitle = (title: string) =>
  new Paragraph({
    spacing: { before: 320, after: 140 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: LINE, space: 3 } },
    keepNext: true,
    children: [run(title, { bold: true, size: 9, color: BRAND, caps: true, spacing: 20 })],
  });

const line: IBorderOptions = { style: BorderStyle.SINGLE, size: 4, color: LINE };
const none: IBorderOptions = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };

export async function renderReportDocx({ report, patient, exams, result, responsibles, letterhead }: ReportExport): Promise<Buffer> {
  const headerImg = letterhead.header ?? (await getDefaultBand());
  const header = headerImg ? { img: headerImg, ...fitLetterhead(headerImg, PAGE_W, HEADER_MAX_PT) } : null;
  const footer = letterhead.footer ? { img: letterhead.footer, ...fitLetterhead(letterhead.footer, PAGE_W, FOOTER_MAX_PT) } : null;
  const footerText = letterhead.footerText.trim();
  const footerImgH = footer?.height ?? 0;
  const topMargin = header ? header.height + 24 : M;
  const footerDistance = footerImgH + 12;
  const bottomMargin = Math.max(60, footerDistance + (footerText ? 30 : 12) + 16);

  const years = age(patient.birthDate);
  const cell = (label: string, value: string, sub?: string) =>
    new TableCell({
      width: { size: 50, type: WidthType.PERCENTAGE },
      shading: { type: ShadingType.CLEAR, fill: SOFT, color: "auto" },
      margins: { top: 120, bottom: 120, left: 200, right: 200 },
      children: [
        new Paragraph({ children: [run(label, { size: 8, color: MUTED })] }),
        new Paragraph({ spacing: { before: 40 }, children: [run(value, { bold: true, size: 11 })] }),
        ...(sub ? [new Paragraph({ spacing: { before: 40 }, children: [run(sub, { size: 9, color: MUTED })] })] : []),
      ],
    });
  const patientBox = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: { top: line, bottom: line, left: line, right: line, insideHorizontal: none, insideVertical: none },
    rows: [new TableRow({ children: [
      cell("PACIENTE", patient.name, [years != null ? `${years} anos` : null, patient.sex, patient.birthDate ? `nasc. ${formatDate(patient.birthDate)}` : null].filter(Boolean).join(" · ")),
      cell("DOCUMENTO", formatCpf(patient.document), `Exames: ${exams.map((e) => `${e.type} (${formatDate(e.performedAt)})`).join("; ")}`),
    ] })],
  });

  const children: (Paragraph | Table)[] = [
    new Paragraph({ spacing: { after: 80 }, children: [run(report.title, { bold: true, size: 18 })] }),
    new Paragraph({
      spacing: { after: 240 },
      children: [run(report.status === "FINAL"
        ? `Relatório finalizado em ${formatDateTime(report.finalizedAt)}${report.finalizedBy ? ` por ${report.finalizedBy}` : ""}`
        : `RASCUNHO · gerado em ${formatDateTime(report.createdAt)}`, { size: 9, color: MUTED })],
    }),
    patientBox,
  ];

  const { before, after } = REPORT_SECTIONS(report);
  for (const [t, b] of before) children.push(sectionTitle(t), ...bodyParagraphs(b));

  const flagged = result?.values.filter((v) => v.status !== "normal" && v.status !== "indeterminado") ?? [];
  if (flagged.length) {
    const widths = [30, 17, 23, 12, 18];
    const row = (cells: string[], head = false) =>
      new TableRow({
        tableHeader: head,
        cantSplit: true,
        children: cells.map((c, i) => new TableCell({
          width: { size: widths[i], type: WidthType.PERCENTAGE },
          shading: head ? { type: ShadingType.CLEAR, fill: SOFT, color: "auto" } : undefined,
          margins: { top: 60, bottom: 60, left: 100, right: 100 },
          children: [new Paragraph({ children: [run(c, { size: 8.5, bold: head || i === 1, color: head ? MUTED : i === 1 ? "B42318" : INK })] })],
        })),
      });
    children.push(
      sectionTitle("Valores fora da referência"),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: { top: none, left: none, right: none, insideVertical: none, bottom: line, insideHorizontal: line },
        rows: [
          row(["Parâmetro", "Resultado", "Referência", "Situação", "Anterior"], true),
          ...flagged.map((v) => row([v.name, `${v.value}${v.unit ? " " + v.unit : ""}`, v.referenceRange ?? "—", STATUS_LABEL[v.status], v.previousValue ? `${v.previousValue}${v.previousDate ? ` (${v.previousDate})` : ""}` : "—"])),
        ],
      }),
    );
  }

  for (const [t, b] of after) children.push(sectionTitle(t), ...bodyParagraphs(b));

  // Assinaturas dos médicos responsáveis, duas por linha
  if (responsibles.length) {
    children.push(sectionTitle(responsibles.length > 1 ? "Médicos responsáveis" : "Médico responsável"));
    const sign = (r: (typeof responsibles)[number] | undefined) =>
      new TableCell({
        width: { size: 50, type: WidthType.PERCENTAGE },
        margins: { left: 300, right: 300 },
        children: r
          ? [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 720 },
                border: { top: { style: BorderStyle.SINGLE, size: 6, color: MUTED, space: 4 } },
                children: [run(r.name || " ", { bold: true })],
              }),
              ...(r.crm ? [new Paragraph({ alignment: AlignmentType.CENTER, children: [run(crmLabel(r.crm), { size: 9, color: MUTED })] })] : []),
            ]
          : [new Paragraph({})],
      });
    const rows: TableRow[] = [];
    if (responsibles.length === 1) {
      rows.push(new TableRow({ cantSplit: true, children: [new TableCell({ width: { size: 25, type: WidthType.PERCENTAGE }, children: [new Paragraph({})] }), sign(responsibles[0]), new TableCell({ width: { size: 25, type: WidthType.PERCENTAGE }, children: [new Paragraph({})] })] }));
    } else {
      for (let i = 0; i < responsibles.length; i += 2) rows.push(new TableRow({ cantSplit: true, children: [sign(responsibles[i]), sign(responsibles[i + 1])] }));
    }
    children.push(new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none },
      rows,
    }));
  }

  const doc = new Document({
    creator: "Aelon Análise Médica",
    title: report.title,
    styles: { default: { document: { run: { font: "Arial", size: 20, color: INK } } } },
    sections: [{
      properties: {
        page: {
          size: { width: tw(PAGE_W), height: tw(PAGE_H) },
          margin: { top: tw(topMargin), bottom: tw(bottomMargin), left: tw(M), right: tw(M), header: tw(12), footer: tw(footerDistance) },
        },
      },
      headers: {
        default: new Header({ children: [new Paragraph({ children: header ? [pageImage(header.img, header, 0)] : [] })] }),
      },
      footers: {
        default: new Footer({
          children: [
            ...(footerText ? [new Paragraph({ alignment: AlignmentType.CENTER, children: [run(footerText, { size: 7.5, color: MUTED })] })] : []),
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              children: [
                ...(footer ? [pageImage(footer.img, footer, PAGE_H - footer.height)] : []),
                new TextRun({ children: [PageNumber.CURRENT, "/", PageNumber.TOTAL_PAGES], size: 15, color: MUTED }),
              ],
            }),
          ],
        }),
      },
      children,
    }],
  });
  return Packer.toBuffer(doc);
}
