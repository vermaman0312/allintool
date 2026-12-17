import { strToU8, zipSync } from "fflate";
import { downloadBlob } from "../../shared/download";

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function colName(indexZeroBased: number): string {
  let n = indexZeroBased + 1;
  let name = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    name = String.fromCharCode(65 + rem) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

function buildWorksheetXml(rows: (string | number)[][]): string {
  const xmlRows = rows
    .map((cells, rIdx) => {
      const rNum = rIdx + 1;
      const xmlCells = cells
        .map((raw, cIdx) => {
          const ref = `${colName(cIdx)}${rNum}`;
          if (typeof raw === "number" && Number.isFinite(raw)) {
            return `<c r="${ref}"><v>${raw}</v></c>`;
          }
          const str = String(raw ?? "");
          return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(str)}</t></is></c>`;
        })
        .join("");
      return `<row r="${rNum}">${xmlCells}</row>`;
    })
    .join("\n      ");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
      ${xmlRows}
  </sheetData>
</worksheet>`;
}

/** Downloads an OpenXML .xlsx workbook generated directly in the browser. */
export function downloadXlsx(
  filename: string,
  sheets: { name: string; rows: (string | number)[][] }[],
): void {
  const files: Record<string, Uint8Array> = {};
  const sheetOverrides: string[] = [];
  const sheetEntries: string[] = [];
  const workbookRels: string[] = [];

  sheets.forEach((sheet, idx) => {
    const num = idx + 1;
    const safeName = sheet.name.replace(/[\\/?*[\]:]/g, "").slice(0, 31) || `Sheet${num}`;
    files[`xl/worksheets/sheet${num}.xml`] = strToU8(buildWorksheetXml(sheet.rows));
    sheetOverrides.push(
      `<Override PartName="/xl/worksheets/sheet${num}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    );
    sheetEntries.push(`<sheet name="${escapeXml(safeName)}" sheetId="${num}" r:id="rId${num}"/>`);
    workbookRels.push(
      `<Relationship Id="rId${num}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${num}.xml"/>`,
    );
  });

  files["[Content_Types].xml"] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  ${sheetOverrides.join("\n  ")}
</Types>`);

  files["_rels/.rels"] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`);

  files["xl/workbook.xml"] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    ${sheetEntries.join("\n    ")}
  </sheets>
</workbook>`);

  files["xl/_rels/workbook.xml.rels"] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${workbookRels.join("\n  ")}
</Relationships>`);

  const archive = zipSync(files);
  const blob = new Blob([new Uint8Array(archive)], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  downloadBlob(blob, filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`);
}

/** Downloads a clean CSV file. */
export function downloadCsv(filename: string, rows: (string | number)[][]): void {
  const csv = rows
    .map((row) =>
      row
        .map((cell) => {
          const val = String(cell ?? "");
          return /[",\n\r]/.test(val) ? `"${val.replace(/"/g, '""')}"` : val;
        })
        .join(","),
    )
    .join("\n");
  downloadBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), filename);
}

/** Strips non-WinAnsi glyphs cleanly so pdf-lib StandardFonts never fail on Unicode currency symbols. */
function pdfSafe(text: string): string {
  return text
    .replace(/₹/g, "INR ")
    .replace(/€/g, "EUR ")
    .replace(/£/g, "GBP ")
    .replace(/—|–/g, "-")
    .replace(/[^\x20-\x7E]/g, "?");
}

/** Exports a formatted summary + data table PDF directly in the browser using pdf-lib. */
export async function downloadTablePdf(
  filename: string,
  opts: {
    title: string;
    subtitle?: string;
    summaryLines?: string[];
    columns: string[];
    rows: string[][];
  },
): Promise<void> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  doc.setTitle(pdfSafe(opts.title));
  doc.setCreator("Pryzkit");
  doc.setProducer("Pryzkit");

  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 42;
  const contentWidth = pageWidth - margin * 2;
  const colWidth = contentWidth / Math.max(1, opts.columns.length);

  let page = doc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;

  page.drawText(pdfSafe(opts.title), { x: margin, y, size: 18, font: bold, color: rgb(0.15, 0.2, 0.55) });
  y -= 20;
  if (opts.subtitle) {
    page.drawText(pdfSafe(opts.subtitle), { x: margin, y, size: 10, font, color: rgb(0.4, 0.44, 0.52) });
    y -= 18;
  }

  if (opts.summaryLines?.length) {
    y -= 4;
    for (const line of opts.summaryLines) {
      page.drawText(pdfSafe(line), { x: margin, y, size: 10.5, font: bold, color: rgb(0.1, 0.12, 0.18) });
      y -= 15;
    }
    y -= 8;
  }

  const drawHeader = () => {
    page.drawRectangle({
      x: margin,
      y: y - 16,
      width: contentWidth,
      height: 22,
      color: rgb(0.92, 0.94, 0.99),
    });
    opts.columns.forEach((col, i) => {
      page.drawText(pdfSafe(col).slice(0, 24), {
        x: margin + i * colWidth + 6,
        y: y - 9,
        size: 9.5,
        font: bold,
        color: rgb(0.15, 0.2, 0.55),
      });
    });
    y -= 24;
  };

  drawHeader();

  for (const row of opts.rows) {
    if (y < margin + 28) {
      page = doc.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
      drawHeader();
    }
    row.forEach((cell, i) => {
      page.drawText(pdfSafe(cell).slice(0, 26), {
        x: margin + i * colWidth + 6,
        y: y - 10,
        size: 9,
        font,
        color: rgb(0.14, 0.16, 0.22),
      });
    });
    page.drawLine({
      start: { x: margin, y: y - 16 },
      end: { x: margin + contentWidth, y: y - 16 },
      thickness: 0.5,
      color: rgb(0.86, 0.88, 0.93),
    });
    y -= 19;
  }

  const bytes = await doc.save();
  downloadBlob(
    new Blob([new Uint8Array(bytes)], { type: "application/pdf" }),
    filename.endsWith(".pdf") ? filename : `${filename}.pdf`,
  );
}

/** Exports a clean client invoice PDF via pdf-lib. */
export async function downloadInvoicePdf(
  filename: string,
  invoice: {
    invoiceNumber: string;
    issueDate: string;
    dueDate: string;
    fromName: string;
    clientName: string;
    clientCompany: string;
    clientEmail: string;
    currency: string;
    items: { description: string; amount: number }[];
    taxPercent: number;
    status: string;
    notes?: string;
  },
): Promise<void> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  doc.setTitle(pdfSafe(`Invoice ${invoice.invoiceNumber}`));
  doc.setCreator("Pryzkit");
  doc.setProducer("Pryzkit");

  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const page = doc.addPage([595.28, 841.89]);
  const margin = 48;
  const width = 595.28 - margin * 2;
  let y = 841.89 - margin;

  page.drawText("INVOICE", { x: margin, y, size: 24, font: bold, color: rgb(0.23, 0.31, 0.84) });
  page.drawText(pdfSafe(`#${invoice.invoiceNumber}`), {
    x: 595.28 - margin - 140,
    y: y + 4,
    size: 12,
    font: bold,
    color: rgb(0.15, 0.17, 0.24),
  });
  y -= 24;

  page.drawText(pdfSafe(`From: ${invoice.fromName || "Freelancer Studio"}`), {
    x: margin,
    y,
    size: 10.5,
    font: bold,
    color: rgb(0.12, 0.14, 0.2),
  });
  page.drawText(pdfSafe(`Status: ${invoice.status.toUpperCase()}`), {
    x: 595.28 - margin - 140,
    y,
    size: 10.5,
    font: bold,
    color: rgb(0.23, 0.31, 0.84),
  });
  y -= 18;

  page.drawText(pdfSafe(`Issue Date: ${invoice.issueDate}    Due Date: ${invoice.dueDate}`), {
    x: margin,
    y,
    size: 9.5,
    font,
    color: rgb(0.4, 0.44, 0.52),
  });
  y -= 28;

  page.drawRectangle({ x: margin, y: y - 48, width, height: 54, color: rgb(0.95, 0.96, 0.99) });
  page.drawText("BILL TO", { x: margin + 12, y: y - 14, size: 8.5, font: bold, color: rgb(0.42, 0.46, 0.55) });
  page.drawText(pdfSafe(`${invoice.clientName}${invoice.clientCompany ? ` (${invoice.clientCompany})` : ""}`), {
    x: margin + 12,
    y: y - 28,
    size: 11,
    font: bold,
    color: rgb(0.1, 0.12, 0.18),
  });
  if (invoice.clientEmail) {
    page.drawText(pdfSafe(invoice.clientEmail), {
      x: margin + 12,
      y: y - 41,
      size: 9.5,
      font,
      color: rgb(0.35, 0.4, 0.48),
    });
  }
  y -= 74;

  page.drawRectangle({ x: margin, y: y - 18, width, height: 22, color: rgb(0.23, 0.31, 0.84) });
  page.drawText("Description / Milestone", { x: margin + 10, y: y - 11, size: 10, font: bold, color: rgb(1, 1, 1) });
  page.drawText("Amount", { x: margin + width - 90, y: y - 11, size: 10, font: bold, color: rgb(1, 1, 1) });
  y -= 26;

  let subtotal = 0;
  for (const item of invoice.items) {
    subtotal += item.amount;
    page.drawText(pdfSafe(item.description).slice(0, 62), {
      x: margin + 10,
      y: y - 10,
      size: 10,
      font,
      color: rgb(0.12, 0.14, 0.2),
    });
    page.drawText(pdfSafe(`${invoice.currency} ${item.amount.toFixed(2)}`), {
      x: margin + width - 95,
      y: y - 10,
      size: 10,
      font: bold,
      color: rgb(0.12, 0.14, 0.2),
    });
    page.drawLine({
      start: { x: margin, y: y - 18 },
      end: { x: margin + width, y: y - 18 },
      thickness: 0.5,
      color: rgb(0.86, 0.88, 0.93),
    });
    y -= 22;
  }

  const taxAmt = (subtotal * Math.max(0, invoice.taxPercent)) / 100;
  const total = subtotal + taxAmt;
  y -= 14;
  page.drawText(pdfSafe(`Subtotal: ${invoice.currency} ${subtotal.toFixed(2)}`), {
    x: margin + width - 170,
    y,
    size: 10,
    font,
    color: rgb(0.3, 0.34, 0.42),
  });
  y -= 16;
  page.drawText(pdfSafe(`Tax (${invoice.taxPercent}%): ${invoice.currency} ${taxAmt.toFixed(2)}`), {
    x: margin + width - 170,
    y,
    size: 10,
    font,
    color: rgb(0.3, 0.34, 0.42),
  });
  y -= 20;
  page.drawText(pdfSafe(`TOTAL: ${invoice.currency} ${total.toFixed(2)}`), {
    x: margin + width - 170,
    y,
    size: 13,
    font: bold,
    color: rgb(0.23, 0.31, 0.84),
  });

  if (invoice.notes) {
    y -= 38;
    page.drawText("Notes:", { x: margin, y, size: 9.5, font: bold, color: rgb(0.35, 0.39, 0.47) });
    y -= 14;
    page.drawText(pdfSafe(invoice.notes).slice(0, 120), {
      x: margin,
      y,
      size: 9.5,
      font,
      color: rgb(0.3, 0.34, 0.42),
    });
  }

  const bytes = await doc.save();
  downloadBlob(
    new Blob([new Uint8Array(bytes)], { type: "application/pdf" }),
    filename.endsWith(".pdf") ? filename : `${filename}.pdf`,
  );
}

/** Formats currency cleanly with fallback symbol. */
export function formatCurrency(amount: number, currency = "₹"): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${currency}${safe.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}
