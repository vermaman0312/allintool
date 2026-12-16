"use client";

import { useState } from "react";
import { strToU8, zipSync } from "fflate";
import { Download, FileText, Trash2 } from "lucide-react";
import { toneStyle } from "@/lib/tones";
import { downloadBlob } from "../shared/download";
import { Dropzone } from "../shared/dropzone";
import { baseName, errorMessage, formatBytes, isPdfFile } from "../shared/files";
import { Button, Notice, Panel, ProgressBar, Steps, ToolHeader } from "../shared/ui";
import { escapeXml, extractPdfPages, type ExtractedPage } from "./pdf-text-extract";

const STEPS = ["Upload", "Convert", "Download"];

function buildDocxBlob(pages: ExtractedPage[], title: string): Blob {
  const paragraphs: string[] = [];

  pages.forEach((page, pageIdx) => {
    if (pages.length > 1) {
      paragraphs.push(
        `<w:p><w:r><w:rPr><w:b/><w:color w:val="4B5563"/><w:sz w:val="18"/></w:rPr><w:t>${escapeXml(
          `Page ${page.pageNumber}`,
        )}</w:t></w:r></w:p>`,
      );
    }
    if (page.rows.length === 0) {
      paragraphs.push(`<w:p><w:r><w:t xml:space="preserve">(No selectable text on this page)</w:t></w:r></w:p>`);
    } else {
      for (const row of page.rows) {
        paragraphs.push(`<w:p><w:r><w:t xml:space="preserve">${escapeXml(row.text)}</w:t></w:r></w:p>`);
      }
    }
    if (pageIdx < pages.length - 1) {
      paragraphs.push(`<w:p><w:r><w:br w:type="page"/></w:r></w:p>`);
    }
  });

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${paragraphs.join("\n    ")}
    <w:sectPr/>
  </w:body>
</w:document>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
</Types>`;

  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
</Relationships>`;

  const coreXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <dc:title>${escapeXml(title)}</dc:title>
</cp:coreProperties>`;

  const archive = zipSync({
    "[Content_Types].xml": strToU8(contentTypesXml),
    "_rels/.rels": strToU8(relsXml),
    "docProps/core.xml": strToU8(coreXml),
    "word/document.xml": strToU8(documentXml),
  });

  return new Blob([new Uint8Array(archive)], {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}

export function PdfToWordTool() {
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState<ExtractedPage[] | null>(null);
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
      setError(errorMessage(err, "Could not read text from this PDF."));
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

  const totalLines = pages?.reduce((n, p) => n + p.rows.length, 0) ?? 0;

  const downloadDocx = () => {
    if (!file || !pages) return;
    const blob = buildDocxBlob(pages, baseName(file.name));
    downloadBlob(blob, `${baseName(file.name)}.docx`);
  };

  const downloadTxt = () => {
    if (!file || !pages) return;
    const text = pages
      .map((p) => (pages.length > 1 ? `--- Page ${p.pageNumber} ---\n` : "") + p.rows.map((r) => r.text).join("\n"))
      .join("\n\n");
    downloadBlob(new Blob([text], { type: "text/plain;charset=utf-8" }), `${baseName(file.name)}.txt`);
  };

  const step = !file ? 0 : pages ? 2 : 1;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={FileText}
        tone="pdf"
        title="PDF to WORD"
        description="Extract text from any PDF into an editable Word (.docx) document right inside your browser."
      >
        <Steps steps={STEPS} current={step} />
      </ToolHeader>

      {!file ? (
        <Dropzone
          accept=".pdf,application/pdf"
          multiple={false}
          icon={FileText}
          buttonLabel="Choose PDF"
          validate={(f) => (isPdfFile(f) ? null : "Please select a .pdf file.")}
          onFiles={handleFile}
          title="Drop a PDF here to convert to Word (.docx)"
          hint="Extracts selectable text per page and preserves reading order."
        />
      ) : (
        <div className="flex flex-col gap-4">
          <Panel className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span
                style={toneStyle("pdf")}
                className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-(--tone)/12 text-(--tone) ring-1 ring-(--tone)/20"
              >
                <FileText className="size-5" aria-hidden />
              </span>
              <div>
                <p className="text-sm font-semibold text-sidebar-fg-strong">{file.name}</p>
                <p className="text-xs text-sidebar-fg">
                  {formatBytes(file.size)}
                  {pages ? ` · ${pages.length} pages · ${totalLines} extracted lines` : ""}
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
              <ProgressBar value={progress} label="Extracting PDF text..." />
            </Panel>
          )}

          {pages && (
            <Panel className="flex flex-col gap-4">
              {totalLines === 0 && (
                <Notice tone="warn">
                  No selectable text was found in this PDF. Scanned image-only PDFs do not contain embedded text.
                </Notice>
              )}

              <div className="max-h-72 overflow-y-auto rounded-2xl border border-sidebar-border bg-sidebar-accent/50 p-4 text-xs leading-relaxed text-sidebar-fg-strong scrollbar-themed">
                {pages.slice(0, 5).map((page) => (
                  <div key={page.pageNumber} className="mb-4 last:mb-0">
                    <p className="mb-1 text-[11px] font-semibold tracking-wider text-sidebar-label uppercase">
                      Page {page.pageNumber}
                    </p>
                    {page.rows.length ? (
                      page.rows.map((r, idx) => <p key={idx}>{r.text}</p>)
                    ) : (
                      <p className="italic text-sidebar-fg">(No text on this page)</p>
                    )}
                  </div>
                ))}
                {pages.length > 5 && (
                  <p className="mt-2 text-[11px] text-sidebar-fg">Showing first 5 pages of {pages.length} in preview...</p>
                )}
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="outline" size="md" onClick={downloadTxt}>
                  Download .TXT
                </Button>
                <Button variant="primary" size="lg" onClick={downloadDocx}>
                  <Download className="size-4" aria-hidden />
                  Download Word (.docx)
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
