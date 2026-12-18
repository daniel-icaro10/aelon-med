import "server-only";
import PDFDocument from "pdfkit";
import { STATUS_LABEL } from "./analysis-types";
import { age, formatCpf, formatDate, formatDateTime } from "./format";
import { FOOTER_MAX_PT, HEADER_MAX_PT, fitLetterhead } from "./letterhead";
import { REPORT_SECTIONS, type ReportExport } from "./report-export";
import { crmLabel } from "./responsibles";
import { readFileSync } from "node:fs";
import path from "node:path";

let logo: Buffer | null = null;
try { logo = readFileSync(path.join(/* turbopackIgnore: true */ process.cwd(), "public", "aelon-branco.png")); } catch { logo = null; }

const BRAND = "#3b8cf0"; // azul da marca
const ACCENT = "#b9d6fa";
const INK = "#12202a";
const MUTED = "#5b6b77";
const LINE = "#e3e8ec";

const PAGE_W = 595.28; // A4
const M = 56; // margens laterais
const BODY_SIZE = 10;
// Espaçamento 1,5: a linha simples da Helvetica tem ~1,15 × o corpo; 1,5 × isso dá ~0,575 × o corpo a mais.
const BODY_GAP = BODY_SIZE * 0.575;

// As fontes padrão do PDF usam WinAnsi: troca símbolos fora dessa tabela.
const clean = (s: string) => s.replace(/[↑]/g, "+").replace(/[↓]/g, "-").replace(/[→]/g, "->").replace(/[≥]/g, ">=").replace(/[≤]/g, "<=").replace(/[^\x00-\xFF•–—“”‘’…]/g, "");

export function renderReportPdf({ report, patient, exams, result, responsibles, letterhead }: ReportExport): Promise<Buffer> {
  const W = PAGE_W - 2 * M;

  // Papel timbrado: cabeçalho e rodapé personalizados ocupam a largura da folha em todas as páginas.
  const header = letterhead.header ? { img: letterhead.header, ...fitLetterhead(letterhead.header, PAGE_W, HEADER_MAX_PT) } : null;
  const footer = letterhead.footer ? { img: letterhead.footer, ...fitLetterhead(letterhead.footer, PAGE_W, FOOTER_MAX_PT) } : null;
  const footerText = clean(letterhead.footerText.trim());
  const footerImgH = footer?.height ?? 0;

  const topMargin = header ? header.height + 24 : M;
  // Mede o texto do rodapé antes de criar o documento final, para reservar o espaço certo.
  const footerTextH = footerText ? new PDFDocument({ size: "A4" }).font("Helvetica").fontSize(7.5).heightOfString(footerText, { width: W - 120, align: "center" }) : 0;
  const bottomMargin = Math.max(60, footerImgH + 12 + Math.max(footerTextH, 10) + 22);

  const doc = new PDFDocument({ size: "A4", margins: { top: topMargin, bottom: bottomMargin, left: M, right: M }, bufferPages: true, info: { Title: report.title, Author: "Aelon Análise Médica" } });
  const chunks: Buffer[] = [];
  doc.on("data", (c) => chunks.push(c));
  const done = new Promise<Buffer>((res) => doc.on("end", () => res(Buffer.concat(chunks))));
  const limit = () => doc.page.height - bottomMargin;

  const drawHeader = () => {
    if (!header) return;
    const { x, y } = doc;
    doc.image(header.img.data, header.x, 0, { width: header.width, height: header.height });
    doc.x = x;
    doc.y = y;
  };
  doc.on("pageAdded", drawHeader);

  if (header) {
    drawHeader();
    doc.y = topMargin;
  } else {
    // Cabeçalho padrão (só na primeira página): faixa azul com o logo AELON branco e filete claro
    doc.rect(0, 0, doc.page.width, 64).fill(BRAND);
    doc.rect(0, 64, doc.page.width, 2.5).fill(ACCENT);
    if (logo) doc.image(logo, M, 20, { height: 24 });
    else doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(16).text("AELON", M, 24);
    doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(8).text("ANÁLISE MÉDICA", M, 30, { width: W, align: "right", characterSpacing: 2 });
    doc.y = 92;
  }
  doc.x = M;
  doc.fillColor(INK).font("Helvetica-Bold").fontSize(18).text(clean(report.title), { width: W });
  doc.moveDown(0.3);
  doc.font("Helvetica").fontSize(9).fillColor(MUTED).text(
    report.status === "FINAL"
      ? `Relatório finalizado em ${formatDateTime(report.finalizedAt)}${report.finalizedBy ? ` por ${report.finalizedBy}` : ""}`
      : `RASCUNHO · gerado em ${formatDateTime(report.createdAt)}`,
  );
  doc.moveDown(0.8);

  // Caixa do paciente
  const boxY = doc.y;
  const years = age(patient.birthDate);
  doc.roundedRect(M, boxY, W, 58, 6).fillAndStroke("#f5f7f9", LINE);
  doc.fillColor(MUTED).fontSize(8).text("PACIENTE", M + 14, boxY + 10).text("DOCUMENTO", M + 14 + W * 0.5, boxY + 10);
  doc.fillColor(INK).font("Helvetica-Bold").fontSize(11).text(clean(patient.name), M + 14, boxY + 22, { width: W * 0.5 - 20 });
  doc.font("Helvetica").fontSize(10).text(formatCpf(patient.document), M + 14 + W * 0.5, boxY + 22);
  doc.fillColor(MUTED).fontSize(9).text([years != null ? `${years} anos` : null, patient.sex, patient.birthDate ? `nasc. ${formatDate(patient.birthDate)}` : null].filter(Boolean).join(" · "), M + 14, boxY + 38);
  doc.text(clean(`Exames: ${exams.map((e) => `${e.type} (${formatDate(e.performedAt)})`).join("; ")}`.slice(0, 120)), M + 14 + W * 0.5, boxY + 38, { width: W * 0.5 - 24, ellipsis: true, height: 12 });
  doc.y = boxY + 74;
  doc.x = M;

  const sectionTitle = (title: string) => {
    doc.fillColor(BRAND).font("Helvetica-Bold").fontSize(9).text(title.toUpperCase(), M, doc.y, { characterSpacing: 1 });
    doc.moveTo(M, doc.y + 3).lineTo(M + W, doc.y + 3).lineWidth(0.5).strokeColor(LINE).stroke();
    doc.moveDown(0.6);
  };
  const section = (title: string, body: string) => {
    if (doc.y > limit() - 80) doc.addPage();
    sectionTitle(title);
    doc.fillColor(INK).font("Helvetica").fontSize(BODY_SIZE).text(clean(body.trim() || "—"), M, doc.y, { width: W, align: "justify", lineGap: BODY_GAP });
    doc.moveDown(1.2);
  };

  const { before, after } = REPORT_SECTIONS(report);
  before.forEach(([t, b]) => section(t, b));

  // Tabela de valores fora da referência
  const flagged = result?.values.filter((v) => v.status !== "normal" && v.status !== "indeterminado") ?? [];
  if (flagged.length) {
    if (doc.y > limit() - 100) doc.addPage();
    doc.fillColor(BRAND).font("Helvetica-Bold").fontSize(9).text("VALORES FORA DA REFERÊNCIA", M, doc.y, { characterSpacing: 1 });
    doc.moveDown(0.6);
    const cols = [{ h: "Parâmetro", w: 0.3 }, { h: "Resultado", w: 0.17 }, { h: "Referência", w: 0.23 }, { h: "Situação", w: 0.12 }, { h: "Anterior", w: 0.18 }];
    const drawRow = (cells: string[], header = false) => {
      const y = doc.y;
      const heights = cells.map((c, i) => doc.font(header ? "Helvetica-Bold" : "Helvetica").fontSize(8.5).heightOfString(clean(c), { width: cols[i].w * W - 10 }));
      const h = Math.max(...heights) + 8;
      if (y + h > limit()) { doc.addPage(); return drawRow(cells, header); }
      if (header) doc.rect(M, y, W, h).fill("#f5f7f9");
      let x = M;
      cells.forEach((c, i) => {
        doc.fillColor(header ? MUTED : i === 1 ? "#b42318" : INK).font(header || i === 1 ? "Helvetica-Bold" : "Helvetica").fontSize(8.5).text(clean(c), x + 5, y + 4, { width: cols[i].w * W - 10 });
        x += cols[i].w * W;
      });
      doc.moveTo(M, y + h).lineTo(M + W, y + h).lineWidth(0.5).strokeColor(LINE).stroke();
      doc.y = y + h;
    };
    drawRow(cols.map((c) => c.h), true);
    for (const v of flagged) {
      drawRow([v.name, `${v.value}${v.unit ? " " + v.unit : ""}`, v.referenceRange ?? "—", STATUS_LABEL[v.status], v.previousValue ? `${v.previousValue}${v.previousDate ? ` (${v.previousDate})` : ""}` : "—"]);
    }
    doc.x = M;
    doc.moveDown(1.2);
  }

  after.forEach(([t, b]) => section(t, b));

  // Assinaturas dos médicos responsáveis, duas por linha
  if (responsibles.length) {
    if (doc.y + 100 > limit()) doc.addPage();
    sectionTitle(responsibles.length > 1 ? "Médicos responsáveis" : "Médico responsável");
    const colW = responsibles.length === 1 ? W * 0.5 : (W - 40) / 2;
    // Altura de cada assinatura: nomes longos quebram em mais de uma linha.
    const nameH = (name: string) => doc.font("Helvetica-Bold").fontSize(10).heightOfString(clean(name || " "), { width: colW });
    for (let i = 0; i < responsibles.length; i += 2) {
      const pair = responsibles.slice(i, i + 2);
      const h = Math.max(...pair.map((r) => nameH(r.name)));
      if (doc.y + 34 + h + 30 > limit()) doc.addPage();
      const y = doc.y + 34;
      pair.forEach((r, j) => {
        const x = responsibles.length === 1 ? M + (W - colW) / 2 : M + j * (colW + 40);
        doc.moveTo(x + 10, y).lineTo(x + colW - 10, y).lineWidth(0.7).strokeColor(MUTED).stroke();
        doc.fillColor(INK).font("Helvetica-Bold").fontSize(10).text(clean(r.name || " "), x, y + 6, { width: colW, align: "center" });
        if (r.crm) doc.fillColor(MUTED).font("Helvetica").fontSize(9).text(clean(crmLabel(r.crm)), x, y + 8 + h, { width: colW, align: "center" });
      });
      doc.y = y + h + 30;
      doc.x = M;
    }
  }

  // Rodapé em todas as páginas: imagem e texto do papel timbrado e número da página
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc.page.margins.bottom = 0;
    const H = doc.page.height;
    if (footer) doc.image(footer.img.data, footer.x, H - footer.height, { width: footer.width, height: footer.height });
    const rowY = H - footerImgH - 12 - Math.max(footerTextH, 10);
    if (footerText) doc.fillColor(MUTED).font("Helvetica").fontSize(7.5).text(footerText, M + 60, rowY, { width: W - 120, align: "center" });
    doc.fillColor(MUTED).font("Helvetica").fontSize(7.5).text(`${i + 1}/${range.count}`, M + W - 50, rowY, { width: 50, align: "right", lineBreak: false });
  }
  doc.end();
  return done;
}
