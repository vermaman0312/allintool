"use client";

import { useMemo, useState } from "react";
import { strToU8, zipSync } from "fflate";
import { Download, FileSpreadsheet, Trash2 } from "lucide-react";
import { toneStyle } from "@/lib/tones";
import { downloadBlob } from "../shared/download";
import { Dropzone } from "../shared/dropzone";
import { baseName, errorMessage, formatBytes, isPdfFile } from "../shared/files";
import { Button, Notice, OptionGroup, Panel, ProgressBar, Steps, ToolHeader } from "../shared/ui";
import { escapeXml, extractPdfPages, type ExtractedPage } from "./pdf-text-extract";

type SheetMode = "per-page" | "combined";
const STEPS = ["Upload", "Convert", "Download"];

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

function buildWorksheetXml(rows: string[][]): string {
  const xmlRows = rows
    .map((cells, rIdx) => {
      const rNum = rIdx + 1;
      const xmlCells = cells
        .map((val, cIdx) => {
          const ref = `${colName(cIdx)}${rNum}`;
          const num = val.trim() !== "" && Number.isFinite(Number(val.replace(/,/g, ""))) && !/^0\d+$/.test(val.trim())
            ? Number(val.replace(/,/g, ""))
            : null;
          if (num !== null) {
            return `<c r="${ref}"><v>${num}</v></c>`;
          }
          return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(val)}</t></is></c>`;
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

function buildXlsxBlob(sheets: { name: string; rows: string[][] }[]): Blob {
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
  return new Blob([new Uint8Array(archive)], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

function toCsv(rows: string[][]): string {
  return rows
    .map((row) =>
      row
        .map((cell) => {
          const needsQuotes = /[",\n\r]/.test(cell);
          const escaped = cell.replace(/"/g, '""');
          return needsQuotes ? `"${escaped}"` : escaped;
        })
        .join(","),
    )
    .join("\n");
}

export function PdfToExcelTool() {
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState<ExtractedPage[] | null>(null);
  const [sheetMode, setSheetMode] = useState<SheetMode>("per-page");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (files: File[]) => {
    const picked = files[0];
    if (!picked) return;
    setError(null);
    setFile(picked);
    setPages(null);
    setBusy(true);
    setProgress(0);
    try {
      const bytes = await picked.arrayBuffer();
      const extracted = await extractPdfPages(bytes, setProgress);
      setPages(extracted);
    } catch (err) {
      setFile(null);
      setError(errorMessage(err, "Could not read table data from this PDF."));
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setFile(null);
    setPages(null);
    setError(null);
    setProgress(0);
  };

  const sheets = useMemo(() => {
    if (!pages) return [];
    if (sheetMode === "combined") {
      const allRows = pages.flatMap((p) => p.rows.map((r) => r.cells.map((c) => c.text)));
      return [{ name: "Combined", rows: allRows.length ? allRows : [[""]] }];
    }
    return pages.map((p) => ({
      name: `Page ${p.pageNumber}`,
      rows: p.rows.length ? p.rows.map((r) => r.cells.map((c) => c.text)) : [[""]],
    }));
  }, [pages, sheetMode]);

  const previewRows = useMemo(() => (sheets[0]?.rows ?? []).slice(0, 12), [sheets]);
  const totalRows = pages?.reduce((n, p) => n + p.rows.length, 0) ?? 0;

  const downloadXlsx = () => {
    if (!file || !sheets.length) return;
    const blob = buildXlsxBlob(sheets);
    downloadBlob(blob, `${baseName(file.name)}.xlsx`);
  };

  const downloadCsv = () => {
    if (!file || !pages) return;
    const allRows = pages.flatMap((p) => p.rows.map((r) => r.cells.map((c) => c.text)));
    downloadBlob(new Blob([toCsv(allRows)], { type: "text/csv;charset=utf-8" }), `${baseName(file.name)}.csv`);
  };

  const step = !file ? 0 : pages ? 2 : 1;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={FileSpreadsheet}
        tone="pdf"
        title="PDF to EXCEL"
        description="Convert PDF rows and columns into an Excel (.xlsx) workbook or CSV file directly on your device."
      >
        <Steps steps={STEPS} current={step} />
      </ToolHeader>

      {!file ? (
        <Dropzone
          accept=".pdf,application/pdf"
          multiple={false}
          icon={FileSpreadsheet}
          buttonLabel="Choose PDF"
          validate={(f) => (isPdfFile(f) ? null : "Please select a .pdf file.")}
          onFiles={handleFile}
          title="Drop a PDF here to convert to Excel (.xlsx)"
          hint="Groups horizontally separated columns into spreadsheet cells."
        />
      ) : (
        <div className="flex flex-col gap-4">
          <Panel className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span
                style={toneStyle("pdf")}
                className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-(--tone)/12 text-(--tone) ring-1 ring-(--tone)/20"
              >
                <FileSpreadsheet className="size-5" aria-hidden />
              </span>
              <div>
                <p className="text-sm font-semibold text-sidebar-fg-strong">{file.name}</p>
                <p className="text-xs text-sidebar-fg">
                  {formatBytes(file.size)}
                  {pages ? ` · ${pages.length} pages · ${totalRows} rows` : ""}
                </p>
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={reset} disabled={busy}>
              <Trash2 className="size-4" aria-hidden />
              Change file
            </Button>
          </Panel>

          {busy && (
            <Panel>
              <ProgressBar value={progress} label="Extracting rows and columns..." />
            </Panel>
          )}

          {pages && (
            <Panel className="flex flex-col gap-4">
              {totalRows === 0 && (
                <Notice tone="warn">
                  No selectable text was found in this PDF. Scanned image-only PDFs cannot be extracted without OCR.
                </Notice>
              )}

              <OptionGroup<SheetMode>
                label="Workbook layout"
                value={sheetMode}
                onChange={setSheetMode}
                options={[
                  { value: "per-page", label: "One sheet per page", hint: `${pages.length} worksheets` },
                  { value: "combined", label: "Single sheet", hint: "All pages stacked" },
                ]}
              />

              <div className="overflow-x-auto rounded-2xl border border-sidebar-border bg-sidebar-accent/50 scrollbar-themed">
                <table className="w-full border-collapse text-left text-xs">
                  <tbody>
                    {previewRows.map((row, rIdx) => (
                      <tr key={rIdx} className="border-b border-sidebar-border/70 last:border-b-0">
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className="border-r border-sidebar-border/50 px-3 py-2 text-sidebar-fg-strong last:border-r-0">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="outline" size="md" onClick={downloadCsv}>
                  Download .CSV
                </Button>
                <Button variant="primary" size="lg" onClick={downloadXlsx}>
                  <Download className="size-4" aria-hidden />
                  Download Excel (.xlsx)
                </Button>
              </div>
            </Panel>
          )}
        </div>
      )}

      {error && <Notice tone="danger">{error}</Notice>}
    </div>
  );
}
