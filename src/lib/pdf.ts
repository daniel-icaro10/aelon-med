import "server-only";
import PDFDocument from "pdfkit";
import type { AnalysisResult } from "./analysis-types";
import { STATUS_LABEL } from "./analysis-types";
import { age, formatCpf, formatDate, formatDateTime } from "./format";
import { readFileSync } from "node:fs";
import path from "node:path";

let logo: Buffer | null = null;
try { logo = readFileSync(path.join(/* turbopackIgnore: true */ process.cwd(), "public", "aelon-branco.png")); } catch { logo = null; }

type Input = {
  report: { title: string; summary: string; findings: string; attention: string; evolution: string; conclusion: string; conduct: string; status: "DRAFT" | "FINAL"; finalizedAt: Date | null; finalizedBy: string | null; createdAt: Date };
  patient: { name: string; document: string | null; birthDate: Date | null; sex: string | null };
  exams: { id: string; type: string; performedAt: Date }[];
  result: AnalysisResult | null;
};

const BRAND = "#3b8cf0"; // azul da marca
const ACCENT = "#b9d6fa";
const INK = "#12202a";
const MUTED = "#5b6b77";
const LINE = "#e3e8ec";

// As fontes padrão do PDF usam WinAnsi: troca símbolos fora dessa tabela.
const clean = (s: string) => s.replace(/[↑]/g, "+").replace(/[↓]/g, "-").replace(/[→]/g, "->").replace(/[≥]/g, ">=").replace(/[≤]/g, "<=").replace(/[^\x00-\xFF•–—“”‘’…]/g, "");

export function renderReportPdf({ report, patient, exams, result }: Input): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A4", margins: { top: 56, bottom: 60, left: 56, right: 56 }, bufferPages: true, info: { Title: report.title, Author: "Aelon Análise Médica" } });
  const chunks: Buffer[] = [];
  doc.on("data", (c) => chunks.push(c));
  const done = new Promise<Buffer>((res) => doc.on("end", () => res(Buffer.concat(chunks))));
  const W = doc.page.width - 112;

  // Cabeçalho: faixa azul com o logo AELON branco e filete claro
  doc.rect(0, 0, doc.page.width, 64).fill(BRAND);
  doc.rect(0, 64, doc.page.width, 2.5).fill(ACCENT);
  if (logo) doc.image(logo, 56, 20, { height: 24 });
  else doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(16).text("AELON", 56, 24);
  doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(8).text("ANÁLISE MÉDICA", 56, 30, { width: W, align: "right", characterSpacing: 2 });
  doc.y = 92;
  doc.x = 56;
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
  doc.roundedRect(56, boxY, W, 58, 6).fillAndStroke("#f5f7f9", LINE);
  doc.fillColor(MUTED).fontSize(8).text("PACIENTE", 70, boxY + 10).text("DOCUMENTO", 70 + W * 0.5, boxY + 10);
  doc.fillColor(INK).font("Helvetica-Bold").fontSize(11).text(clean(patient.name), 70, boxY + 22, { width: W * 0.5 - 20 });
  doc.font("Helvetica").fontSize(10).text(formatCpf(patient.document), 70 + W * 0.5, boxY + 22);
  doc.fillColor(MUTED).fontSize(9).text([years != null ? `${years} anos` : null, patient.sex, patient.birthDate ? `nasc. ${formatDate(patient.birthDate)}` : null].filter(Boolean).join(" · "), 70, boxY + 38);
  doc.text(`Exames: ${exams.map((e) => `${e.type} (${formatDate(e.performedAt)})`).join("; ")}`.slice(0, 120), 70 + W * 0.5, boxY + 38, { width: W * 0.5 - 24, ellipsis: true, height: 12 });
  doc.y = boxY + 74;
  doc.x = 56;

  const section = (title: string, body: string) => {
    if (doc.y > doc.page.height - 140) doc.addPage();
    doc.fillColor(BRAND).font("Helvetica-Bold").fontSize(9).text(title.toUpperCase(), 56, doc.y, { characterSpacing: 1 });
    doc.moveTo(56, doc.y + 3).lineTo(56 + W, doc.y + 3).lineWidth(0.5).strokeColor(LINE).stroke();
    doc.moveDown(0.6);
    doc.fillColor(INK).font("Helvetica").fontSize(10).text(clean(body || "—"), 56, doc.y, { width: W, lineGap: 2.5 });
    doc.moveDown(1.2);
  };

  section("Resumo dos dados", report.summary);
  section("Achados por exame", report.findings);

  // Tabela de valores fora da referência
  const flagged = result?.values.filter((v) => v.status !== "normal" && v.status !== "indeterminado") ?? [];
  if (flagged.length) {
    if (doc.y > doc.page.height - 160) doc.addPage();
    doc.fillColor(BRAND).font("Helvetica-Bold").fontSize(9).text("VALORES FORA DA REFERÊNCIA", 56, doc.y, { characterSpacing: 1 });
    doc.moveDown(0.6);
    const cols = [{ h: "Parâmetro", w: 0.3 }, { h: "Resultado", w: 0.17 }, { h: "Referência", w: 0.23 }, { h: "Situação", w: 0.12 }, { h: "Anterior", w: 0.18 }];
    const drawRow = (cells: string[], header = false) => {
      const y = doc.y;
      const heights = cells.map((c, i) => doc.font(header ? "Helvetica-Bold" : "Helvetica").fontSize(8.5).heightOfString(clean(c), { width: cols[i].w * W - 10 }));
      const h = Math.max(...heights) + 8;
      if (y + h > doc.page.height - 70) { doc.addPage(); return drawRow(cells, header); }
      if (header) doc.rect(56, y, W, h).fill("#f5f7f9");
      let x = 56;
      cells.forEach((c, i) => {
        doc.fillColor(header ? MUTED : i === 1 ? "#b42318" : INK).font(header || i === 1 ? "Helvetica-Bold" : "Helvetica").fontSize(8.5).text(clean(c), x + 5, y + 4, { width: cols[i].w * W - 10 });
        x += cols[i].w * W;
      });
      doc.moveTo(56, y + h).lineTo(56 + W, y + h).lineWidth(0.5).strokeColor(LINE).stroke();
      doc.y = y + h;
    };
    drawRow(cols.map((c) => c.h), true);
    for (const v of flagged) {
      drawRow([v.name, `${v.value}${v.unit ? " " + v.unit : ""}`, v.referenceRange ?? "—", STATUS_LABEL[v.status], v.previousValue ? `${v.previousValue}${v.previousDate ? ` (${v.previousDate})` : ""}` : "—"]);
    }
    doc.x = 56;
    doc.moveDown(1.2);
  }

  section("Pontos de atenção", report.attention);
  section("Evolução no tempo", report.evolution);
  section("Conclusão", report.conclusion);
  section("Conduta Aelon", report.conduct);

  // Rodapé em todas as páginas
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const y = doc.page.height - 40;
    doc.page.margins.bottom = 0;
    doc.fillColor(MUTED).font("Helvetica").fontSize(7.5)
      .text("Relatório técnico. Não substitui a avaliação do profissional responsável.", 56, y, { width: W - 60, lineBreak: false })
      .text(`${i + 1}/${range.count}`, 56 + W - 50, y, { width: 50, align: "right", lineBreak: false });
  }
  doc.end();
  return done;
}
