"use client";

import { useState } from "react";
import { PDFDocument } from "pdf-lib";
import { Download, FileText, Scissors, Trash2 } from "lucide-react";
import { toneStyle } from "@/lib/tones";
import { toolInputClass } from "../shared/copy-button";
import { buildZip, downloadBlob } from "../shared/download";
import { Dropzone } from "../shared/dropzone";
import { baseName, errorMessage, formatBytes, isPdfFile } from "../shared/files";
import { Button, Notice, OptionGroup, Panel, ProgressBar, Steps, ToolHeader } from "../shared/ui";

type SplitMode = "ranges" | "every-page" | "fixed";
const STEPS = ["Upload", "Split", "Download"];

/** Parses e.g. "1-3, 5, 7-9" into an array of 1-based page number groups. */
function parsePageRanges(spec: string, totalPages: number): { groups: number[][]; error?: string } {
  const parts = spec
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  if (!parts.length) return { groups: [], error: "Enter at least one page or range (e.g. 1-3, 5)." };

  const groups: number[][] = [];
  for (const part of parts) {
    const match = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(part);
    if (!match) return { groups: [], error: `Invalid range "${part}". Use numbers like 1-3, 5.` };
    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : start;
    if (start < 1 || end < 1 || start > totalPages || end > totalPages) {
      return { groups: [], error: `Page range "${part}" is out of bounds (1–${totalPages}).` };
    }
    if (start > end) return { groups: [], error: `Range "${part}" starts after it ends.` };
    const pages: number[] = [];
    for (let p = start; p <= end; p++) pages.push(p);
    groups.push(pages);
  }
  return { groups };
}

export function SplitPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number>(0);
  const [mode, setMode] = useState<SplitMode>("ranges");
  const [rangeText, setRangeText] = useState("1-2");
  const [mergeRanges, setMergeRanges] = useState(false);
  const [pagesPerChunk, setPagesPerChunk] = useState(2);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);

  const handleFile = async (files: File[]) => {
    const picked = files[0];
    if (!picked) return;
    setError(null);
    setDoneMsg(null);
    setFile(picked);
    try {
      const bytes = await picked.arrayBuffer();
      const doc = await PDFDocument.load(bytes);
      const count = doc.getPageCount();
      setPageCount(count);
      setRangeText(count > 1 ? `1-${Math.ceil(count / 2)}` : "1");
    } catch (err) {
      setFile(null);
      setError(errorMessage(err, "Could not open this PDF. It may be damaged or password-protected."));
    }
  };

  const reset = () => {
    setFile(null);
    setPageCount(0);
    setError(null);
    setDoneMsg(null);
    setProgress(null);
  };

  const handleSplit = async () => {
    if (!file || pageCount < 1) return;
    setError(null);
    setDoneMsg(null);

    let outputGroups: { label: string; pages: number[] }[] = [];

    if (mode === "ranges") {
      const parsed = parsePageRanges(rangeText, pageCount);
      if (parsed.error) {
        setError(parsed.error);
        return;
      }
      if (mergeRanges) {
        const combined = parsed.groups.flat();
        outputGroups = [{ label: "extracted", pages: combined }];
      } else {
        outputGroups = parsed.groups.map((pages, i) => ({
          label: pages.length === 1 ? `page-${pages[0]}` : `pages-${pages[0]}-${pages[pages.length - 1]}-${i + 1}`,
          pages,
        }));
      }
    } else if (mode === "every-page") {
      outputGroups = Array.from({ length: pageCount }, (_, i) => ({
        label: `page-${i + 1}`,
        pages: [i + 1],
      }));
    } else {
      const step = Math.max(1, Math.min(pageCount, Math.floor(pagesPerChunk) || 1));
      for (let start = 1; start <= pageCount; start += step) {
        const end = Math.min(pageCount, start + step - 1);
        const pages: number[] = [];
        for (let p = start; p <= end; p++) pages.push(p);
        outputGroups.push({ label: `pages-${start}-${end}`, pages });
      }
    }

    setBusy(true);
    setProgress(0);
    try {
      const bytes = await file.arrayBuffer();
      const src = await PDFDocument.load(bytes);
      const stem = baseName(file.name);
      const entries: { name: string; blob: Blob }[] = [];

      for (let i = 0; i < outputGroups.length; i++) {
        const group = outputGroups[i];
        const out = await PDFDocument.create();
        const copied = await out.copyPages(
          src,
          group.pages.map((p) => p - 1),
        );
        for (const page of copied) out.addPage(page);
        const outBytes = await out.save();
        entries.push({
          name: `${stem}-${group.label}.pdf`,
          blob: new Blob([new Uint8Array(outBytes)], { type: "application/pdf" }),
        });
        setProgress(((i + 1) / outputGroups.length) * (outputGroups.length > 1 ? 0.7 : 1));
      }

      if (entries.length === 1) {
        downloadBlob(entries[0].blob, entries[0].name);
        setDoneMsg(`Saved ${entries[0].name} (${outputGroups[0].pages.length} pages).`);
      } else {
        const zipBlob = await buildZip(entries, (p) => setProgress(0.7 + p * 0.3));
        const zipName = `${stem}-split.zip`;
        downloadBlob(zipBlob, zipName);
        setDoneMsg(`Saved ${entries.length} PDFs inside ${zipName}.`);
      }
    } catch (err) {
      setError(errorMessage(err, "Failed to split this PDF."));
    } finally {
      setBusy(false);
    }
  };

  const step = !file ? 0 : doneMsg ? 2 : 1;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={Scissors}
        tone="pdf"
        title="Split PDF"
        description="Extract specific page ranges or split every page into separate PDF files in your browser."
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
          title="Drop a PDF here to split it"
          hint="Split by page range, fixed page chunks, or one file per page."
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
                  {formatBytes(file.size)} · {pageCount} {pageCount === 1 ? "page" : "pages"}
                </p>
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={reset} disabled={busy}>
              <Trash2 className="size-4" aria-hidden />
              Change file
            </Button>
          </Panel>

          <Panel className="flex flex-col gap-5">
            <OptionGroup<SplitMode>
              label="Split method"
              value={mode}
              onChange={setMode}
              options={[
                { value: "ranges", label: "Custom ranges", hint: "e.g. 1-3, 5, 8-10" },
                { value: "every-page", label: "Every page", hint: `${pageCount} separate PDFs` },
                { value: "fixed", label: "Fixed chunks", hint: "N pages per file" },
              ]}
            />

            {mode === "ranges" && (
              <div className="flex flex-col gap-3">
                <label className="flex flex-col gap-1.5 text-sm font-medium text-sidebar-fg-strong">
                  Page ranges (1–{pageCount}, comma separated)
                  <input
                    type="text"
                    value={rangeText}
                    onChange={(e) => setRangeText(e.target.value)}
                    placeholder="1-3, 5, 7-9"
                    className={toolInputClass}
                  />
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-sidebar-fg-strong">
                  <input
                    type="checkbox"
                    checked={mergeRanges}
                    onChange={(e) => setMergeRanges(e.target.checked)}
                    className="size-4 accent-primary"
                  />
                  Merge all extracted ranges into a single PDF
                </label>
              </div>
            )}

            {mode === "fixed" && (
              <label className="flex max-w-xs flex-col gap-1.5 text-sm font-medium text-sidebar-fg-strong">
                Pages per PDF file
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, pageCount)}
                  value={pagesPerChunk}
                  onChange={(e) => setPagesPerChunk(Number(e.target.value))}
                  className={toolInputClass}
                />
              </label>
            )}

            {progress !== null && busy && <ProgressBar value={progress} label="Splitting pages..." />}

            <div className="flex justify-end">
              <Button variant="primary" size="lg" loading={busy} onClick={handleSplit}>
                <Download className="size-4" aria-hidden />
                {busy ? "Splitting..." : "Split & Download"}
              </Button>
            </div>
          </Panel>
        </div>
      )}

      {error && <Notice tone="danger">{error}</Notice>}
      {doneMsg && <Notice tone="success">{doneMsg}</Notice>}
    </div>
  );
}
