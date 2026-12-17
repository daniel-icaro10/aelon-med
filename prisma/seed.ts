/**
 * Dados de demonstração. Todos os pacientes, laudos e valores são FICTÍCIOS.
 * Rode com: npm run db:seed   (cria o admin a partir de SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD)
 * Para apenas o admin, sem dados de demonstração: SEED_DEMO=0 npm run db:seed
 */
import "dotenv/config";
import PDFDocument from "pdfkit";
import { db } from "@/lib/db";
import bcrypt from "bcryptjs";
const hashPassword = (p: string) => bcrypt.hash(p, 10);
import { saveFile } from "@/lib/storage";
import { buildReportText } from "@/lib/analysis";
import type { AnalysisResult } from "@/lib/analysis-types";

type Row = [name: string, value: string, unit: string, ref: string];

const day = (s: string) => new Date(`${s}T12:00:00Z`);
const at = (s: string) => new Date(s);

function labPdf(patient: string, birth: string, date: string, title: string, rows: Row[]): Promise<Buffer> {
  const doc = new PDFDocument({ size: "A4", margin: 50 });
  const chunks: Buffer[] = [];
  doc.on("data", (c) => chunks.push(c));
  const done = new Promise<Buffer>((r) => doc.on("end", () => r(Buffer.concat(chunks))));
  doc.rect(0, 0, doc.page.width, 70).fill("#eef2f6");
  doc.fillColor("#1e3a5f").font("Helvetica-Bold").fontSize(16).text("LABORATÓRIO DEMONSTRAÇÃO", 50, 24);
  doc.font("Helvetica").fontSize(8).fillColor("#556").text("Análises clínicas · Documento fictício para demonstração do sistema", 50, 45);
  doc.fillColor("#111").fontSize(10).text(`Paciente: ${patient}`, 50, 90).text(`Nascimento: ${birth}`, 350, 90)
    .text(`Data da coleta: ${date}`, 50, 106).text(`Material: sangue/soro`, 350, 106);
  doc.moveTo(50, 126).lineTo(545, 126).strokeColor("#ccd").stroke();
  doc.font("Helvetica-Bold").fontSize(13).text(title.toUpperCase(), 50, 140);
  let y = 168;
  doc.fontSize(9).fillColor("#556").text("EXAME", 50, y).text("RESULTADO", 250, y).text("UNIDADE", 340, y).text("VALORES DE REFERÊNCIA", 420, y);
  y += 16;
  for (const [n, v, u, r] of rows) {
    doc.font("Helvetica").fontSize(10).fillColor("#111").text(n, 50, y, { width: 190 }).font("Helvetica-Bold").text(v, 250, y).font("Helvetica").text(u, 340, y).text(r, 420, y, { width: 125 });
    y += 22;
    doc.moveTo(50, y - 5).lineTo(545, y - 5).strokeColor("#eef").stroke();
  }
  doc.fontSize(8).fillColor("#889").text("Responsável técnico: Dr(a). Exemplo Fictício · CRM 00000 · DOCUMENTO SEM VALIDADE CLÍNICA", 50, 770, { align: "center", width: 495 });
  doc.end();
  return done;
}

async function exam(patientId: string, patientName: string, birth: string, type: string, date: string, rows: Row[], notes?: string) {
  const [y, m, d] = date.split("-");
  const pdf = await labPdf(patientName, birth, `${d}/${m}/${y}`, type, rows);
  const storageKey = await saveFile(pdf, "application/pdf");
  const fileName = `${type.toLowerCase().normalize("NFD").replace(/[^\w\s]/g, "").replace(/\s+/g, "-")}-${date}.pdf`;
  return db.exam.create({ data: { patientId, type, performedAt: day(date), notes, fileName, mimeType: "application/pdf", sizeBytes: pdf.length, storageKey, createdAt: at(`${date}T15:00:00-03:00`) } });
}

async function analysis(opts: {
  patientId: string; userId: string; exams: { id: string; type: string; performedAt: Date }[]; createdAt: string;
  result?: AnalysisResult; status?: "COMPLETED" | "RUNNING"; final?: { by: string; at: string }; title: string;
}) {
  const a = await db.analysis.create({
    data: {
      patientId: opts.patientId, createdById: opts.userId, status: opts.status ?? "COMPLETED", agentProfile: "standard",
      createdAt: at(opts.createdAt), startedAt: at(opts.createdAt),
      completedAt: opts.result ? new Date(at(opts.createdAt).getTime() + 6 * 60_000) : null,
      result: opts.result as object | undefined,
      exams: { create: opts.exams.map((e) => ({ examId: e.id })) },
    },
  });
  if (opts.result) {
    const byId = Object.fromEntries(opts.exams.map((e) => [e.id, e]));
    const text = buildReportText(opts.result, (id) => byId[id]);
    await db.report.create({
      data: {
        analysisId: a.id, title: opts.title, ...text,
        status: opts.final ? "FINAL" : "DRAFT",
        finalizedAt: opts.final ? at(opts.final.at) : null, finalizedBy: opts.final?.by ?? null,
        createdAt: a.completedAt!, updatedAt: opts.final ? at(opts.final.at) : a.completedAt!,
        // Histórico: o texto da IA e, se finalizado, a versão final (igual, nos dados de demonstração).
        versions: {
          create: [
            { number: 1, kind: "AI", title: opts.title, ...text, createdAt: a.completedAt! },
            ...(opts.final ? [{ number: 2, kind: "FINAL" as const, title: opts.title, ...text, authorName: opts.final.by, createdAt: at(opts.final.at) }] : []),
          ],
        },
      },
    });
  }
  return a;
}

const v = (examId: string, name: string, value: string, unit: string | null, referenceRange: string | null, status: AnalysisResult["values"][number]["status"], previousValue: string | null = null, previousDate: string | null = null, trend: AnalysisResult["values"][number]["trend"] = "sem_comparacao") =>
  ({ examId, name, value, unit, referenceRange, status, previousValue, previousDate, trend });

async function main() {
  const email = (process.env.SEED_ADMIN_EMAIL || "admin@aelon.com.br").toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD || "Aelon@2026";
  const admin = await db.user.upsert({
    where: { email },
    create: { email, name: "Administrador Aelon", role: "ADMIN", passwordHash: await hashPassword(password) },
    update: {},
  });
  console.log(`Admin: ${email}`);
  if (process.env.SEED_DEMO === "0") return;
  // A carga de demonstração roda uma única vez por banco: se os pacientes fictícios
  // forem apagados, não voltam na próxima subida do serviço.
  const DEMO_FLAG = "demo.seeded";
  if (await db.setting.findUnique({ where: { key: DEMO_FLAG } })) { console.log("Dados de demonstração já carregados antes; nada a fazer."); return; }
  const markDemo = () => db.setting.upsert({ where: { key: DEMO_FLAG }, create: { key: DEMO_FLAG, value: new Date().toISOString() }, update: {} });
  if (await db.patient.count()) { await markDemo(); console.log("Já existem pacientes; dados de demonstração não foram criados."); return; }

  const doctor = await db.user.upsert({
    where: { email: "dra.camila@aelon.com.br" },
    create: { email: "dra.camila@aelon.com.br", name: "Dra. Camila Rezende", role: "USER", passwordHash: await hashPassword(password) },
    update: {},
  });

  // 1. Maria Helena: dois momentos, comparação de evolução
  const maria = await db.patient.create({ data: {
    name: "Maria Helena Duarte", document: "12345678909", birthDate: day("1968-03-14"), sex: "Feminino", phone: "(11) 98765-4321", email: "maria.duarte@exemplo.com",
    address: "Rua das Acácias, 120 · São Paulo/SP",
    medicalHistory: "Hipertensão arterial há 10 anos\nDiabetes tipo 2 diagnosticado em 2021\nMãe com doença renal crônica",
    medications: "Losartana 50 mg 1x/dia; Metformina 850 mg 2x/dia; Sinvastatina 20 mg à noite", allergies: "Dipirona",
    notes: "Acompanhamento semestral. Relata cansaço nas últimas semanas.", createdAt: at("2026-06-08T10:00:00-03:00"),
  } });
  const mb = "14/03/1968";
  const mHem1 = await exam(maria.id, maria.name, mb, "Hemograma completo", "2026-06-10", [["Hemoglobina", "13,1", "g/dL", "12,0 a 16,0"], ["Hematócrito", "39,4", "%", "36 a 46"], ["Leucócitos", "6.800", "/mm³", "4.000 a 11.000"], ["Plaquetas", "245.000", "/mm³", "150.000 a 450.000"]], "Jejum de 12 h");
  const mBio1 = await exam(maria.id, maria.name, mb, "Bioquímica", "2026-06-10", [["Glicose em jejum", "138", "mg/dL", "70 a 99"], ["Hemoglobina glicada", "7,4", "%", "< 5,7"], ["Creatinina", "1,0", "mg/dL", "0,5 a 1,1"], ["Potássio", "4,5", "mEq/L", "3,5 a 5,1"], ["Colesterol total", "212", "mg/dL", "< 190"], ["LDL", "132", "mg/dL", "< 130"], ["HDL", "48", "mg/dL", "> 40"], ["Triglicerídeos", "160", "mg/dL", "< 150"]], "Jejum de 12 h");
  const mHem2 = await exam(maria.id, maria.name, mb, "Hemograma completo", "2026-11-28", [["Hemoglobina", "11,6", "g/dL", "12,0 a 16,0"], ["Hematócrito", "35,1", "%", "36 a 46"], ["Leucócitos", "7.100", "/mm³", "4.000 a 11.000"], ["Plaquetas", "251.000", "/mm³", "150.000 a 450.000"]]);
  const mBio2 = await exam(maria.id, maria.name, mb, "Bioquímica", "2026-11-28", [["Glicose em jejum", "121", "mg/dL", "70 a 99"], ["Hemoglobina glicada", "6,9", "%", "< 5,7"], ["Creatinina", "1,2", "mg/dL", "0,5 a 1,1"], ["TFG estimada", "52", "mL/min/1,73m²", "> 60"], ["Potássio", "5,3", "mEq/L", "3,5 a 5,1"], ["Colesterol total", "188", "mg/dL", "< 190"], ["LDL", "112", "mg/dL", "< 130"], ["HDL", "50", "mg/dL", "> 40"], ["Triglicerídeos", "142", "mg/dL", "< 150"]]);

  await analysis({
    patientId: maria.id, userId: doctor.id, exams: [mHem1, mBio1], createdAt: "2026-06-11T09:20:00-03:00", title: "Relatório técnico · Maria Helena Duarte",
    final: { by: doctor.name, at: "2026-06-11T11:05:00-03:00" },
    result: {
      summary: "Paciente feminina, 58 anos, hipertensa e diabética tipo 2 em uso de losartana, metformina e sinvastatina. Avaliados hemograma completo e painel bioquímico de 10/06/2026 em jejum de 12 horas.",
      exams: [
        { examId: mHem1.id, examType: "Hemograma completo", examDate: "10/06/2026", interpretation: "Série vermelha, leucócitos e plaquetas dentro das faixas de referência do laboratório. Sem sinais laboratoriais de anemia ou alterações hematológicas." },
        { examId: mBio1.id, examType: "Bioquímica", examDate: "10/06/2026", interpretation: "Glicemia de jejum e hemoglobina glicada acima da referência, indicando controle glicêmico insuficiente no período. Perfil lipídico com colesterol total, LDL e triglicerídeos discretamente elevados apesar do uso de estatina. Função renal e potássio preservados." },
      ],
      values: [
        v(mHem1.id, "Hemoglobina", "13,1", "g/dL", "12,0 a 16,0", "normal"), v(mHem1.id, "Hematócrito", "39,4", "%", "36 a 46", "normal"),
        v(mHem1.id, "Leucócitos", "6.800", "/mm³", "4.000 a 11.000", "normal"), v(mHem1.id, "Plaquetas", "245.000", "/mm³", "150.000 a 450.000", "normal"),
        v(mBio1.id, "Glicose em jejum", "138", "mg/dL", "70 a 99", "alto"), v(mBio1.id, "Hemoglobina glicada", "7,4", "%", "< 5,7", "alto"),
        v(mBio1.id, "Creatinina", "1,0", "mg/dL", "0,5 a 1,1", "normal"), v(mBio1.id, "Potássio", "4,5", "mEq/L", "3,5 a 5,1", "normal"),
        v(mBio1.id, "Colesterol total", "212", "mg/dL", "< 190", "alto"), v(mBio1.id, "LDL", "132", "mg/dL", "< 130", "alto"),
        v(mBio1.id, "HDL", "48", "mg/dL", "> 40", "normal"), v(mBio1.id, "Triglicerídeos", "160", "mg/dL", "< 150", "alto"),
      ],
      attentionPoints: [
        { title: "Controle glicêmico", detail: "HbA1c de 7,4% e glicemia de jejum de 138 mg/dL acima da referência.", severity: "moderada" },
        { title: "Perfil lipídico", detail: "Colesterol total, LDL e triglicerídeos acima da referência em vigência de sinvastatina 20 mg.", severity: "moderada" },
      ],
      evolution: "Primeira análise registrada para a paciente; não há exames anteriores no sistema para comparação.",
      conclusion: "Exames indicam controle glicêmico e lipídico abaixo das metas de referência do laboratório, com hemograma e função renal preservados. Recomenda-se reavaliação pelo profissional responsável e controle laboratorial evolutivo.",
    },
  });

  await analysis({
    patientId: maria.id, userId: doctor.id, exams: [mHem2, mBio2], createdAt: "2026-11-29T08:40:00-03:00", title: "Relatório técnico · Maria Helena Duarte",
    result: {
      summary: "Paciente feminina, 58 anos, hipertensa e diabética tipo 2, em uso de losartana, metformina e sinvastatina, com queixa recente de cansaço. Avaliados hemograma e bioquímica de 28/11/2026, comparados aos exames de 10/06/2026.",
      exams: [
        { examId: mHem2.id, examType: "Hemograma completo", examDate: "28/11/2026", interpretation: "Hemoglobina de 11,6 g/dL e hematócrito de 35,1%, ambos discretamente abaixo da referência, compatível com anemia leve. Leucócitos e plaquetas normais. Em junho os valores estavam dentro da faixa." },
        { examId: mBio2.id, examType: "Bioquímica", examDate: "28/11/2026", interpretation: "Melhora do controle glicêmico (HbA1c de 7,4% para 6,9%) e do perfil lipídico, que voltou à faixa de referência. Em contrapartida, creatinina subiu para 1,2 mg/dL, TFG estimada de 52 mL/min/1,73m² e potássio de 5,3 mEq/L, acima da referência." },
      ],
      values: [
        v(mHem2.id, "Hemoglobina", "11,6", "g/dL", "12,0 a 16,0", "baixo", "13,1 g/dL", "10/06/2026", "desceu"),
        v(mHem2.id, "Hematócrito", "35,1", "%", "36 a 46", "baixo", "39,4 %", "10/06/2026", "desceu"),
        v(mHem2.id, "Leucócitos", "7.100", "/mm³", "4.000 a 11.000", "normal", "6.800 /mm³", "10/06/2026", "estavel"),
        v(mHem2.id, "Plaquetas", "251.000", "/mm³", "150.000 a 450.000", "normal", "245.000 /mm³", "10/06/2026", "estavel"),
        v(mBio2.id, "Glicose em jejum", "121", "mg/dL", "70 a 99", "alto", "138 mg/dL", "10/06/2026", "desceu"),
        v(mBio2.id, "Hemoglobina glicada", "6,9", "%", "< 5,7", "alto", "7,4 %", "10/06/2026", "desceu"),
        v(mBio2.id, "Creatinina", "1,2", "mg/dL", "0,5 a 1,1", "alto", "1,0 mg/dL", "10/06/2026", "subiu"),
        v(mBio2.id, "TFG estimada", "52", "mL/min/1,73m²", "> 60", "baixo"),
        v(mBio2.id, "Potássio", "5,3", "mEq/L", "3,5 a 5,1", "alto", "4,5 mEq/L", "10/06/2026", "subiu"),
        v(mBio2.id, "Colesterol total", "188", "mg/dL", "< 190", "normal", "212 mg/dL", "10/06/2026", "desceu"),
        v(mBio2.id, "LDL", "112", "mg/dL", "< 130", "normal", "132 mg/dL", "10/06/2026", "desceu"),
        v(mBio2.id, "HDL", "50", "mg/dL", "> 40", "normal", "48 mg/dL", "10/06/2026", "estavel"),
        v(mBio2.id, "Triglicerídeos", "142", "mg/dL", "< 150", "normal", "160 mg/dL", "10/06/2026", "desceu"),
      ],
      attentionPoints: [
        { title: "Queda da função renal", detail: "Creatinina subiu de 1,0 para 1,2 mg/dL e TFG estimada de 52 mL/min/1,73m², abaixo da referência. Relevante pelo uso de losartana e metformina e pelo histórico familiar de doença renal.", severity: "alta" },
        { title: "Potássio elevado", detail: "Potássio de 5,3 mEq/L, acima da faixa, em paciente com função renal reduzida e uso de bloqueador do receptor de angiotensina.", severity: "alta" },
        { title: "Anemia leve", detail: "Hemoglobina e hematócrito abaixo da referência, valores que estavam normais em junho; pode se relacionar à queixa de cansaço.", severity: "moderada" },
        { title: "Glicemia ainda acima da referência", detail: "HbA1c melhorou de 7,4% para 6,9%, porém segue acima do valor de referência do laboratório.", severity: "baixa" },
      ],
      evolution: "Comparando 10/06/2026 com 28/11/2026: melhora da glicemia de jejum (138 → 121 mg/dL), da HbA1c (7,4 → 6,9%) e normalização do perfil lipídico (LDL 132 → 112 mg/dL; triglicerídeos 160 → 142 mg/dL). Piora da função renal (creatinina 1,0 → 1,2 mg/dL), aumento do potássio (4,5 → 5,3 mEq/L) e queda da hemoglobina (13,1 → 11,6 g/dL).",
      conclusion: "Evolução favorável do controle metabólico, porém com novos achados de redução da função renal, potássio elevado e anemia leve em relação ao exame anterior. Os achados merecem avaliação prioritária pelo profissional responsável, considerando as medicações em uso e a queixa de cansaço.",
    },
  });

  // 2. Carlos: perfil lipídico + tireoide, relatório final
  const carlos = await db.patient.create({ data: {
    name: "Carlos Eduardo Nogueira", document: "98765432100", birthDate: day("1980-08-22"), sex: "Masculino", phone: "(21) 99876-1122",
    medicalHistory: "Dislipidemia\nSedentário\nPai com infarto aos 55 anos", medications: "Nenhuma medicação contínua", createdAt: at("2026-11-18T14:00:00-03:00"),
  } });
  const cb = "22/08/1980";
  const cLip = await exam(carlos.id, carlos.name, cb, "Perfil lipídico", "2026-11-20", [["Colesterol total", "246", "mg/dL", "< 190"], ["LDL", "168", "mg/dL", "< 130"], ["HDL", "36", "mg/dL", "> 40"], ["Triglicerídeos", "210", "mg/dL", "< 150"]]);
  const cTsh = await exam(carlos.id, carlos.name, cb, "Função tireoidiana", "2026-11-20", [["TSH", "2,1", "µUI/mL", "0,4 a 4,0"], ["T4 livre", "1,2", "ng/dL", "0,8 a 1,8"]]);
  await analysis({
    patientId: carlos.id, userId: admin.id, exams: [cLip, cTsh], createdAt: "2026-11-21T10:10:00-03:00", title: "Relatório técnico · Carlos Eduardo Nogueira",
    final: { by: "Dra. Camila Rezende", at: "2026-11-21T16:30:00-03:00" },
    result: {
      summary: "Paciente masculino, 46 anos, com dislipidemia, sedentário e com história familiar de doença coronariana precoce. Sem medicações contínuas. Avaliados perfil lipídico e função tireoidiana de 20/11/2026.",
      exams: [
        { examId: cLip.id, examType: "Perfil lipídico", examDate: "20/11/2026", interpretation: "Colesterol total, LDL e triglicerídeos acima da referência e HDL abaixo, configurando perfil lipídico alterado em todas as frações avaliadas." },
        { examId: cTsh.id, examType: "Função tireoidiana", examDate: "20/11/2026", interpretation: "TSH e T4 livre dentro da referência, sem indício laboratorial de disfunção tireoidiana como causa secundária da dislipidemia." },
      ],
      values: [
        v(cLip.id, "Colesterol total", "246", "mg/dL", "< 190", "alto"), v(cLip.id, "LDL", "168", "mg/dL", "< 130", "alto"),
        v(cLip.id, "HDL", "36", "mg/dL", "> 40", "baixo"), v(cLip.id, "Triglicerídeos", "210", "mg/dL", "< 150", "alto"),
        v(cTsh.id, "TSH", "2,1", "µUI/mL", "0,4 a 4,0", "normal"), v(cTsh.id, "T4 livre", "1,2", "ng/dL", "0,8 a 1,8", "normal"),
      ],
      attentionPoints: [
        { title: "LDL elevado com história familiar", detail: "LDL de 168 mg/dL em paciente com pai que teve infarto aos 55 anos.", severity: "alta" },
        { title: "HDL baixo e triglicerídeos altos", detail: "HDL de 36 mg/dL e triglicerídeos de 210 mg/dL, padrão associado a sedentarismo.", severity: "moderada" },
      ],
      evolution: "Primeira análise registrada; não há exames anteriores no sistema para comparação.",
      conclusion: "Perfil lipídico alterado em todas as frações, com função tireoidiana normal. Considerando o histórico familiar, os achados merecem avaliação do risco cardiovascular pelo profissional responsável.",
    },
  });

  // 3. Ana Beatriz: análise em andamento
  const ana = await db.patient.create({ data: {
    name: "Ana Beatriz Moreira", document: "45678912334", birthDate: day("1992-01-30"), sex: "Feminino", phone: "(31) 98111-2233", email: "ana.moreira@exemplo.com",
    medicalHistory: "Sem comorbidades conhecidas", medications: "Anticoncepcional oral", notes: "Check-up anual.", createdAt: at("2026-12-01T09:00:00-03:00"),
  } });
  const aHem = await exam(ana.id, ana.name, "30/01/1992", "Hemograma completo", "2026-12-02", [["Hemoglobina", "12,8", "g/dL", "12,0 a 16,0"], ["Hematócrito", "38,0", "%", "36 a 46"], ["Ferritina", "14", "ng/mL", "15 a 150"], ["Leucócitos", "5.900", "/mm³", "4.000 a 11.000"]]);
  const aVit = await exam(ana.id, ana.name, "30/01/1992", "Vitaminas e minerais", "2026-12-02", [["Vitamina D (25-OH)", "22", "ng/mL", "30 a 100"], ["Vitamina B12", "410", "pg/mL", "200 a 900"]]);
  await analysis({ patientId: ana.id, userId: doctor.id, exams: [aHem, aVit], createdAt: new Date(Date.now() - 3 * 60_000).toISOString(), status: "RUNNING", title: "" });

  // 4. João Pedro: exames sem análise
  const joao = await db.patient.create({ data: {
    name: "João Pedro Almeida", document: "32165498700", birthDate: day("1955-05-09"), sex: "Masculino", phone: "(41) 3333-4455",
    medicalHistory: "Doença renal crônica estágio 3\nHipertensão\nGota", medications: "Anlodipino 5 mg; Alopurinol 100 mg", allergies: "Nenhuma conhecida", createdAt: at("2026-10-14T11:00:00-03:00"),
  } });
  await exam(joao.id, joao.name, "09/05/1955", "Função renal", "2026-10-15", [["Ureia", "68", "mg/dL", "15 a 45"], ["Creatinina", "1,8", "mg/dL", "0,7 a 1,3"], ["Ácido úrico", "7,9", "mg/dL", "3,4 a 7,0"], ["Potássio", "4,9", "mEq/L", "3,5 a 5,1"]]);
  await exam(joao.id, joao.name, "09/05/1955", "Urina tipo 1", "2026-10-15", [["Densidade", "1,012", "", "1,005 a 1,030"], ["Proteínas", "Traços", "", "Ausente"], ["Glicose", "Ausente", "", "Ausente"]]);

  // 5. Roberto: relatório final de glicemia
  const roberto = await db.patient.create({ data: {
    name: "Roberto Siqueira Santos", document: "15975345682", birthDate: day("1963-11-02"), sex: "Masculino", phone: "(51) 99600-7788",
    medicalHistory: "Pré-diabetes identificado em 2025\nSobrepeso", medications: "Nenhuma", createdAt: at("2026-09-03T08:00:00-03:00"),
  } });
  const rGli = await exam(roberto.id, roberto.name, "02/11/1963", "Glicemia / HbA1c", "2026-09-05", [["Glicose em jejum", "112", "mg/dL", "70 a 99"], ["Hemoglobina glicada", "6,1", "%", "< 5,7"], ["Insulina", "18", "µUI/mL", "2,6 a 24,9"]]);
  await analysis({
    patientId: roberto.id, userId: doctor.id, exams: [rGli], createdAt: "2026-09-06T13:00:00-03:00", title: "Relatório técnico · Roberto Siqueira Santos",
    final: { by: "Dra. Camila Rezende", at: "2026-09-06T17:45:00-03:00" },
    result: {
      summary: "Paciente masculino, 63 anos, com pré-diabetes identificado em 2025 e sobrepeso, sem medicações. Avaliado painel glicêmico de 05/09/2026.",
      exams: [{ examId: rGli.id, examType: "Glicemia / HbA1c", examDate: "05/09/2026", interpretation: "Glicemia de jejum e HbA1c acima da referência, em faixa compatível com o diagnóstico prévio de pré-diabetes. Insulina dentro da faixa do laboratório." }],
      values: [v(rGli.id, "Glicose em jejum", "112", "mg/dL", "70 a 99", "alto"), v(rGli.id, "Hemoglobina glicada", "6,1", "%", "< 5,7", "alto"), v(rGli.id, "Insulina", "18", "µUI/mL", "2,6 a 24,9", "normal")],
      attentionPoints: [{ title: "Glicemia alterada", detail: "Glicose de jejum de 112 mg/dL e HbA1c de 6,1%, acima da referência.", severity: "moderada" }],
      evolution: "Primeira análise registrada; sem exames anteriores no sistema.",
      conclusion: "Painel glicêmico mantém alteração compatível com o quadro já conhecido. Recomenda-se acompanhamento laboratorial evolutivo a critério do profissional responsável.",
    },
  });

  // 6. Fernanda: recém-cadastrada
  await db.patient.create({ data: {
    name: "Fernanda Lima Costa", document: "74185296310", birthDate: day("1997-07-18"), sex: "Feminino", phone: "(85) 98222-3344", email: "fernanda.costa@exemplo.com",
    medicalHistory: "Gestante, 12 semanas", medications: "Ácido fólico 5 mg", createdAt: at("2026-12-10T16:20:00-03:00"),
  } });

  await markDemo();
  console.log("Dados de demonstração criados (todos fictícios).");
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
