import { deflateRawSync } from "node:zlib";
import type { PnlStatement } from "@/lib/accounting";
import { moneyExact } from "@/lib/format";

export type ExportLabels = {
  title: string;
  period: string;
  income: string;
  contra: string;
  cogs: string;
  expenses: string;
  incomeTotal: string;
  expenseTotal: string;
  profit: string;
  liabilities: string;
  payouts: string;
  contributions: string;
  combined: string;
  location: string;
  account: string;
  amount: string;
  prior: string;
  priorProfit: string;
};

export type ExportStatement = {
  statement: PnlStatement;
  priorProfit: number;
  labels: ExportLabels;
  locationNames: Record<string, string>;
};

function rows(report: ExportStatement): string[][] {
  const { statement: pnl, labels } = report;
  const out: string[][] = [
    [labels.title],
    [labels.period, `${pnl.range.start} – ${pnl.range.end}`],
    pnl.combined ? [labels.combined] : [labels.location, report.locationNames[pnl.scope] ?? pnl.scope],
    [],
    [labels.account, labels.amount],
    [labels.income],
  ];
  for (const row of pnl.income) out.push([`${row.code} ${row.name}`, moneyExact(row.amount)]);
  out.push([labels.contra]);
  for (const row of pnl.contra) out.push([`${row.code} ${row.name}`, moneyExact(row.amount)]);
  out.push([labels.incomeTotal, moneyExact(pnl.incomeTotal)]);
  out.push([]);
  out.push([labels.cogs]);
  for (const row of pnl.cogs) out.push([`${row.code} ${row.name}`, moneyExact(row.amount)]);
  out.push([labels.expenses]);
  for (const row of pnl.expenses) out.push([`${row.code} ${row.name}`, moneyExact(row.amount)]);
  out.push([labels.expenseTotal, moneyExact(pnl.expenseTotal)]);
  out.push([]);
  out.push([labels.profit, moneyExact(pnl.profit)]);
  out.push([labels.priorProfit, moneyExact(report.priorProfit)]);
  out.push([]);
  out.push([labels.contributions, moneyExact(pnl.equityTotal)]);
  for (const part of pnl.byLocation) {
    if (!pnl.combined) continue;
    out.push([`${labels.contributions} · ${report.locationNames[part.locationId] ?? part.locationId}`, moneyExact(part.contributions)]);
  }
  out.push([]);
  out.push([labels.liabilities]);
  for (const row of pnl.liabilities) out.push([`${row.code} ${row.name}`, moneyExact(row.amount)]);
  out.push([labels.payouts]);
  for (const row of pnl.memos) out.push([`${row.code} ${row.name}`, moneyExact(row.amount)]);
  if (pnl.combined) {
    out.push([]);
    for (const part of pnl.byLocation) {
      out.push([report.locationNames[part.locationId] ?? part.locationId, moneyExact(part.profit)]);
    }
  }
  return out;
}

function xmlEscape(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function colName(index: number): string {
  let n = index + 1;
  let name = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    name = String.fromCharCode(65 + rem) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

export type WorkbookSheet = { name: string; rows: string[][] };

function sheetXml(rows: string[][]): string {
  const body = rows
    .map((row, rowIndex) => {
      const cells = row
        .map((value, column) => {
          const ref = `${colName(column)}${rowIndex + 1}`;
          return `<c r="${ref}" t="inlineStr"><is><t>${xmlEscape(value)}</t></is></c>`;
        })
        .join("");
      return `<row r="${rowIndex + 1}">${cells}</row>`;
    })
    .join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${body}</sheetData></worksheet>`;
}

export function workbookXlsx(sheets: WorkbookSheet[]): Buffer {
  const safe = sheets.slice(0, 20).map((sheet, index) => ({
    file: `sheet${index + 1}.xml`,
    name: sheet.name.replace(/[\\/?*[\]:]/g, " ").slice(0, 31) || `Sheet${index + 1}`,
    xml: sheetXml(sheet.rows),
  }));
  const overrides = safe
    .map((sheet) => `<Override PartName="/xl/worksheets/${sheet.file}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
    .join("");
  const sheetTags = safe
    .map((sheet, index) => `<sheet name="${xmlEscape(sheet.name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`)
    .join("");
  const rels = safe
    .map((sheet, index) => `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/${sheet.file}"/>`)
    .join("");
  const files = new Map<string, string>([
    ["[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${overrides}</Types>`],
    ["_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheetTags}</sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>`],
  ]);
  for (const sheet of safe) {
    files.set(`xl/worksheets/${sheet.file}`, sheet.xml);
    files.set(`worksheets/${sheet.file}`, sheet.xml);
  }
  return zipStored(files);
}

export function pnlToXlsx(report: ExportStatement): Buffer {
  return workbookXlsx([{ name: "P&L", rows: rows(report) }]);
}

const WIN_ANSI: Record<string, number> = {
  "á": 0xe1, "é": 0xe9, "í": 0xed, "ó": 0xf3, "ú": 0xfa, "ñ": 0xf1, "Á": 0xc1, "É": 0xc9, "Í": 0xcd, "Ó": 0xd3, "Ú": 0xda, "Ñ": 0xd1, "ü": 0xfc, "Ü": 0xdc, "¿": 0xbf, "¡": 0xa1, "–": 0x96, "—": 0x97,
};

function pdfText(value: string): string {
  let out = "";
  for (const char of value) {
    const code = WIN_ANSI[char] ?? char.charCodeAt(0);
    const byte = code > 255 ? 63 : code;
    out += byte === 0x28 || byte === 0x29 || byte === 0x5c ? `\\${String.fromCharCode(byte)}` : String.fromCharCode(byte);
  }
  return out;
}

export function pnlToPdf(report: ExportStatement): Buffer {
  const lines = rows(report).map((row) => row.filter(Boolean).join("  "));
  const commands = ["BT", "/F1 11 Tf", "48 780 Td", "14 TL"];
  lines.slice(0, 48).forEach((line, index) => {
    if (index === 0) commands.push(`(${pdfText(line)}) Tj`);
    else commands.push(`T* (${pdfText(line)}) Tj`);
  });
  commands.push("ET");
  const stream = commands.join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
  ];
  let body = "%PDF-1.4\n";
  const offsets: number[] = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(body, "latin1"));
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = Buffer.byteLength(body, "latin1");
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) body += `${String(offset).padStart(10, "0")} 00000 n \n`;
  body += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(body, "latin1");
}

export function linesToPdf(lines: string[]): Buffer {
  const commands = ["BT", "/F1 10 Tf", "48 760 Td", "13 TL"];
  lines.slice(0, 52).forEach((line, index) => {
    if (index === 0) commands.push(`(${pdfText(line)}) Tj`);
    else commands.push(`T* (${pdfText(line)}) Tj`);
  });
  commands.push("ET");
  const stream = commands.join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
  ];
  let body = "%PDF-1.4\n";
  const offsets: number[] = [0];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(body, "latin1"));
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = Buffer.byteLength(body, "latin1");
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) body += `${String(offset).padStart(10, "0")} 00000 n \n`;
  body += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(body, "latin1");
}

export function zipBuffers(files: { name: string; data: Buffer }[]): Buffer {
  return zipStored(new Map(files.map((file) => [file.name, file.data])));
}

function zipStored(files: Map<string, Buffer | string>): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, raw] of files) {
    const data = typeof raw === "string" ? Buffer.from(raw, "utf8") : raw;
    const compressed = deflateRawSync(data);
    const nameBuf = Buffer.from(name, "utf8");
    const crc = crc32(data);
    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    nameBuf.copy(local, 30);
    locals.push(local, compressed);
    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);
    centrals.push(central);
    offset += local.length + compressed.length;
  }
  const centralBuf = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.size, 8);
  end.writeUInt16LE(files.size, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBuf, end]);
}

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}
