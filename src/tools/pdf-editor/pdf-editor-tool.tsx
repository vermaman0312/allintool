"use client";

import { useEffect, useState } from "react";
import { FilePen, FileText, LoaderCircle, PenLine, RefreshCw } from "lucide-react";
import { Dropzone } from "../shared/dropzone";
import { errorMessage, formatBytes, isPdfFile } from "../shared/files";
import { Button, Notice, Panel, Steps, ToolHeader } from "../shared/ui";
import { inspectPdf } from "../pdf-to-images/render";
import { PdfEditor } from "./editor";

const MAX_FILE_MB = 100;
const STEPS = ["Upload", "Edit", "Download"];

type Loaded = { file: File; bytes: Uint8Array; pages?: number; thumbUrl?: string; error?: string; reading: boolean };

export function PdfEditorTool() {
  const [pdf, setPdf] = useState<Loaded | null>(null);
  const [editing, setEditing] = useState(false);

  useEffect(() => () => {
    if (pdf?.thumbUrl) URL.revokeObjectURL(pdf.thumbUrl);
  }, [pdf?.thumbUrl]);

  const load = async (file: File) => {
    setEditing(false);
    const bytes = new Uint8Array(await file.arrayBuffer());
    setPdf({ file, bytes, reading: true });
    try {
      const info = await inspectPdf(file);
      setPdf({ file, bytes, reading: false, ...info });
    } catch (err) {
      setPdf({ file, bytes, reading: false, error: errorMessage(err) });
    }
  };

  if (pdf && editing) {
    return <PdfEditor bytes={pdf.bytes} fileName={pdf.file.name} onClose={() => setEditing(false)} />;
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={FilePen}
        title="PDF Editor"
        description="Change existing text in the PDF's own font, add new text and images, white out or highlight anything."
      >
        <Steps steps={STEPS} current={pdf ? 1 : 0} />
      </ToolHeader>

      {!pdf ? (
        <Dropzone
          accept="application/pdf,.pdf"
          multiple={false}
          validate={(f) => (!isPdfFile(f) ? "not a PDF file" : f.size > MAX_FILE_MB * 1024 * 1024 ? `larger than ${MAX_FILE_MB} MB` : null)}
          onFiles={(files) => void load(files[0])}
          icon={FileText}
          title="Add the PDF to edit"
          hint={`One PDF, up to ${MAX_FILE_MB} MB`}
          buttonLabel="Choose PDF"
        />
      ) : (
        <Panel className="flex flex-col items-center gap-6 py-8 sm:flex-row sm:items-center sm:gap-8 sm:p-8">
          <div className="flex h-56 w-44 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-sidebar-accent shadow-inner ring-1 ring-sidebar-border">
            {pdf.thumbUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- local preview of a user file
              <img src={pdf.thumbUrl} alt="First page preview" className="max-h-full max-w-full object-contain shadow-md" />
            ) : pdf.reading ? (
              <LoaderCircle className="size-7 animate-spin text-sidebar-label" aria-hidden />
            ) : (
              <FileText className="size-10 text-(--tone-pdf)" aria-hidden />
            )}
          </div>
          <div className="flex min-w-0 flex-1 flex-col items-center gap-2 text-center sm:items-start sm:text-left">
            <p className="text-xs font-semibold tracking-wider text-sidebar-label uppercase">Ready to edit</p>
            <h3 className="max-w-full truncate text-xl font-semibold text-sidebar-fg-strong" title={pdf.file.name}>
              {pdf.file.name}
            </h3>
            <p className="text-sm text-sidebar-fg">
              {formatBytes(pdf.file.size)}
              {pdf.pages !== undefined && ` · ${pdf.pages} ${pdf.pages === 1 ? "page" : "pages"}`}
            </p>
            {pdf.error && <Notice className="mt-2">{pdf.error}</Notice>}
            <div className="mt-4 flex flex-wrap justify-center gap-3 sm:justify-start">
              <Button size="lg" onClick={() => setEditing(true)} disabled={pdf.reading || !!pdf.error}>
                <PenLine className="size-5" aria-hidden />
                Edit PDF
              </Button>
              <label className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-full border-2 border-sidebar-border px-6 text-sm font-semibold text-sidebar-fg-strong transition-colors hover:border-primary hover:text-primary has-focus-visible:ring-4 has-focus-visible:ring-primary/20">
                <RefreshCw className="size-4" aria-hidden />
                Choose another PDF
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f && isPdfFile(f)) void load(f);
                  }}
                />
              </label>
            </div>
          </div>
        </Panel>
      )}
    </div>
  );
}
