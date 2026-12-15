"use client";

import { useEffect, useRef, useState } from "react";
import { Dialog } from "radix-ui";
import { ChevronLeft, ChevronRight, Download, FileText, ImageDown, Images, LoaderCircle, Maximize2, RotateCcw, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Dropzone } from "../shared/dropzone";
import { buildZip, downloadBlob } from "../shared/download";
import { DoneBadge, DownloadPanel, ZIP_KIND } from "../shared/download-panel";
import { baseName, errorMessage, formatBytes, isPdfFile, safeFileName, uid } from "../shared/files";
import { Button, Notice, OptionGroup, Panel, ProgressBar, Steps, ToolHeader } from "../shared/ui";
import { inspectPdf, QUALITY_DPI, renderPdf, type ImageFormat, type PageImage, type Quality } from "./render";

const MAX_FILE_MB = 200;
const MAX_FILES = 20;
const STEPS = ["Upload", "Convert", "Download"];

type PdfItem = {
  id: string;
  file: File;
  status: "reading" | "ready" | "error";
  pages?: number;
  thumbUrl?: string;
  error?: string;
};

type Phase =
  | { name: "setup" }
  | { name: "converting"; done: number; total: number; current: string }
  | { name: "done" }
  | { name: "error"; message: string };

export function PdfToImagesTool() {
  const [pdfs, setPdfs] = useState<PdfItem[]>([]);
  const [images, setImages] = useState<PageImage[]>([]);
  const [phase, setPhase] = useState<Phase>({ name: "setup" });
  const [format, setFormat] = useState<ImageFormat>("png");
  const [quality, setQuality] = useState<Quality>("high");
  const [preview, setPreview] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Free object URLs when leaving the page.
  const urls = useRef({ pdfs, images });
  useEffect(() => {
    urls.current = { pdfs, images };
  }, [pdfs, images]);
  useEffect(
    () => () => {
      abortRef.current?.abort();
      urls.current.pdfs.forEach((p) => p.thumbUrl && URL.revokeObjectURL(p.thumbUrl));
      urls.current.images.forEach((i) => URL.revokeObjectURL(i.url));
    },
    [],
  );

  const clearImages = () => {
    images.forEach((i) => URL.revokeObjectURL(i.url));
    setImages([]);
  };

  const addFiles = (files: File[]) => {
    const added = files.slice(0, MAX_FILES - pdfs.length).map((file) => ({ id: uid("pdf"), file, status: "reading" as const }));
    if (!added.length) return;
    setPdfs((prev) => [...prev, ...added]);
    if (phase.name !== "converting") {
      clearImages();
      setPhase({ name: "setup" });
    }
    for (const item of added) {
      inspectPdf(item.file).then(
        (info) => setPdfs((prev) => prev.map((p) => (p.id === item.id ? { ...p, status: "ready", ...info } : p))),
        (err) => setPdfs((prev) => prev.map((p) => (p.id === item.id ? { ...p, status: "error", error: errorMessage(err) } : p))),
      );
    }
  };

  const validate = (file: File) => {
    if (!isPdfFile(file)) return "not a PDF file";
    if (file.size > MAX_FILE_MB * 1024 * 1024) return `larger than ${MAX_FILE_MB} MB`;
    if (pdfs.length >= MAX_FILES) return `you can add up to ${MAX_FILES} PDFs at once`;
    return null;
  };

  const removePdf = (id: string) => {
    setPdfs((prev) => {
      const gone = prev.find((p) => p.id === id);
      if (gone?.thumbUrl) URL.revokeObjectURL(gone.thumbUrl);
      return prev.filter((p) => p.id !== id);
    });
    clearImages();
    setPhase({ name: "setup" });
  };

  const startOver = () => {
    pdfs.forEach((p) => p.thumbUrl && URL.revokeObjectURL(p.thumbUrl));
    setPdfs([]);
    clearImages();
    setPhase({ name: "setup" });
  };

  const ready = pdfs.filter((p) => p.status === "ready");
  const totalPages = ready.reduce((n, p) => n + (p.pages ?? 0), 0);
  const reading = pdfs.some((p) => p.status === "reading");

  const convert = async () => {
    clearImages();
    const abort = new AbortController();
    abortRef.current = abort;
    let done = 0;
    setPhase({ name: "converting", done, total: totalPages, current: ready[0]?.file.name ?? "" });
    try {
      for (const pdf of ready) {
        await renderPdf(
          pdf,
          { format, quality },
          (image) => {
            done += 1;
            setImages((prev) => [...prev, image]);
            setPhase({ name: "converting", done, total: totalPages, current: pdf.file.name });
          },
          abort.signal,
        );
      }
      setPhase({ name: "done" });
    } catch (err) {
      if (abort.signal.aborted) setPhase({ name: "done" }); // keep what finished
      else setPhase({ name: "error", message: errorMessage(err) });
    } finally {
      abortRef.current = null;
    }
  };

  const busy = phase.name === "converting";
  const step = pdfs.length === 0 ? 0 : phase.name === "done" ? 2 : 1;
  const multi = new Set(images.map((i) => i.pdfId)).size > 1;
  const zipName = ready.length === 1 ? `${safeFileName(baseName(ready[0].file.name), "pdf")}-images.zip` : "pdf-images.zip";

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={Images}
        title="PDF to Images"
        description="Turn every page of your PDFs into PNG or JPG images. Download them one by one, or all together as a ZIP."
      >
        <Steps steps={STEPS} current={step} />
      </ToolHeader>

      {pdfs.length === 0 ? (
        <Dropzone
          accept="application/pdf,.pdf"
          multiple
          validate={validate}
          onFiles={addFiles}
          icon={FileText}
          title="Add your PDFs"
          hint={`Up to ${MAX_FILES} PDFs, ${MAX_FILE_MB} MB each`}
          buttonLabel="Choose PDFs"
        />
      ) : (
        <>
          <Panel aria-label="PDF files">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold text-sidebar-fg-strong">
                {pdfs.length} {pdfs.length === 1 ? "PDF" : "PDFs"}
                {totalPages > 0 && <span className="font-normal text-sidebar-fg"> · {totalPages} pages in total</span>}
              </h3>
              <Button variant="danger" size="sm" disabled={busy} onClick={startOver}>
                <Trash2 className="size-4" aria-hidden />
                Remove all
              </Button>
            </div>
            <ul className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {pdfs.map((p) => (
                <PdfCard key={p.id} item={p} disabled={busy} onRemove={() => removePdf(p.id)} />
              ))}
              {pdfs.length < MAX_FILES && (
                <li>
                  <Dropzone
                    compact
                    accept="application/pdf,.pdf"
                    multiple
                    disabled={busy}
                    validate={validate}
                    onFiles={addFiles}
                    title="Add more PDFs"
                    hint="Click or drop files"
                  />
                </li>
              )}
            </ul>
          </Panel>

          <Panel aria-label="Conversion" className="flex flex-col gap-5">
            {phase.name === "converting" ? (
              <div className="flex items-end gap-3">
                <div className="min-w-0 flex-1">
                  <ProgressBar
                    label={`Converting page ${Math.min(phase.done + 1, phase.total)} of ${phase.total}…`}
                    value={phase.total ? phase.done / phase.total : null}
                    detail={phase.current}
                  />
                </div>
                <Button variant="ghost" size="sm" onClick={() => abortRef.current?.abort()}>
                  <X className="size-4" aria-hidden />
                  Stop
                </Button>
              </div>
            ) : (
              <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
                <div className="flex flex-col gap-5 sm:flex-row sm:gap-8">
                  <OptionGroup
                    label="Image format"
                    value={format}
                    onChange={(v) => setFormat(v)}
                    options={[
                      { value: "png", label: "PNG", hint: "Sharpest, larger files" },
                      { value: "jpg", label: "JPG", hint: "Smaller files" },
                    ]}
                  />
                  <OptionGroup
                    label="Quality"
                    value={quality}
                    onChange={(v) => setQuality(v)}
                    options={[
                      { value: "standard", label: `Standard · ${QUALITY_DPI.standard} DPI` },
                      { value: "high", label: `High · ${QUALITY_DPI.high} DPI` },
                      { value: "print", label: `Print · ${QUALITY_DPI.print} DPI` },
                    ]}
                  />
                </div>
                <Button size="lg" onClick={convert} disabled={!ready.length || reading} loading={reading} className="w-full lg:w-auto">
                  {!reading && <ImageDown className="size-5" aria-hidden />}
                  {phase.name === "done" ? "Convert again" : `Convert to ${format.toUpperCase()}`}
                </Button>
              </div>
            )}
            {phase.name === "error" && <Notice>{phase.message}</Notice>}
          </Panel>

          {images.length > 0 && (
            <Panel aria-label="Images" className="flex flex-col gap-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-3">
                  <h3 className="text-lg font-semibold text-sidebar-fg-strong">
                    {images.length} {images.length === 1 ? "image" : "images"}
                  </h3>
                  {phase.name === "done" && <DoneBadge>Ready</DoneBadge>}
                </div>
                {phase.name === "done" && (
                  <div className="w-full sm:w-auto sm:min-w-80">
                    <DownloadPanel
                      size="md"
                      filename={zipName}
                      kind={ZIP_KIND}
                      label="Download all (ZIP)"
                      prepareLabel="Creating ZIP…"
                      prepare={(onProgress, signal) =>
                        buildZip(
                          images.map((img) => ({
                            name: multi ? `${safeFileName(baseName(pdfs.find((p) => p.id === img.pdfId)?.file.name ?? "pdf"))}/${img.name}` : img.name,
                            blob: img.blob,
                          })),
                          onProgress,
                          signal,
                        )
                      }
                    />
                  </div>
                )}
              </div>

              {pdfs
                .filter((p) => images.some((i) => i.pdfId === p.id))
                .map((pdf) => (
                  <section key={pdf.id} aria-label={pdf.file.name}>
                    {multi && (
                      <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold text-sidebar-fg-strong">
                        <FileText className="size-4 text-(--tone-pdf)" aria-hidden />
                        <span className="truncate">{pdf.file.name}</span>
                      </h4>
                    )}
                    <ul className="grid grid-cols-2 gap-3 min-[520px]:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
                      {images
                        .filter((i) => i.pdfId === pdf.id)
                        .map((img) => (
                          <ImageCard key={img.id} image={img} onOpen={() => setPreview(images.indexOf(img))} />
                        ))}
                    </ul>
                  </section>
                ))}

              {phase.name === "done" && (
                <div className="flex justify-center">
                  <Button variant="ghost" onClick={startOver}>
                    <RotateCcw className="size-4" aria-hidden />
                    Start over with new PDFs
                  </Button>
                </div>
              )}
            </Panel>
          )}
        </>
      )}

      <Lightbox images={images} index={preview} onIndex={setPreview} />
    </div>
  );
}

/* ------------------------------------------------------------------ */

function PdfCard({ item, disabled, onRemove }: { item: PdfItem; disabled: boolean; onRemove: () => void }) {
  return (
    <li className="flex items-center gap-3 rounded-2xl border border-sidebar-border bg-sidebar p-3">
      <div className="flex h-20 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-sidebar-accent ring-1 ring-sidebar-border">
        {item.thumbUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- local preview of a user file
          <img src={item.thumbUrl} alt="" className="max-h-full max-w-full object-contain" />
        ) : item.status === "reading" ? (
          <LoaderCircle className="size-5 animate-spin text-sidebar-label" aria-hidden />
        ) : (
          <FileText className="size-6 text-(--tone-pdf)" aria-hidden />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-sidebar-fg-strong" title={item.file.name}>
          {item.file.name}
        </p>
        <p className="text-xs text-sidebar-fg">
          {formatBytes(item.file.size)}
          {item.status === "ready" && ` · ${item.pages} ${item.pages === 1 ? "page" : "pages"}`}
          {item.status === "reading" && " · reading…"}
        </p>
        {item.status === "error" && <p className="mt-1 text-xs text-danger">{item.error}</p>}
      </div>
      <Button variant="ghost" size="icon" aria-label={`Remove ${item.file.name}`} disabled={disabled} onClick={onRemove}>
        <X className="size-4" aria-hidden />
      </Button>
    </li>
  );
}

function ImageCard({ image, onOpen }: { image: PageImage; onOpen: () => void }) {
  return (
    <li className="group flex flex-col overflow-hidden rounded-2xl border border-sidebar-border bg-sidebar animate-in fade-in-0 zoom-in-95">
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Preview page ${image.page}`}
        className="relative flex aspect-[3/4] items-center justify-center overflow-hidden bg-sidebar-accent p-2 outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- generated locally */}
        <img src={image.url} alt="" loading="lazy" decoding="async" className="max-h-full max-w-full rounded object-contain shadow-md" />
        <span className="absolute top-2 left-2 rounded-full bg-black/60 px-2 py-0.5 text-xs font-semibold text-white">{image.page}</span>
        <span className="absolute inset-0 flex items-center justify-center bg-black/0 text-white opacity-0 transition group-hover:bg-black/25 group-hover:opacity-100">
          <Maximize2 className="size-6" aria-hidden />
        </span>
      </button>
      <div className="flex items-center gap-2 px-3 py-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-sidebar-fg-strong">Page {image.page}</p>
          <p className="truncate text-xs text-sidebar-fg">
            {image.width}×{image.height} · {formatBytes(image.blob.size)}
          </p>
        </div>
        <Button variant="soft" size="icon" aria-label={`Download page ${image.page}`} title="Download" onClick={() => downloadBlob(image.blob, image.name)}>
          <Download className="size-4" aria-hidden />
        </Button>
      </div>
    </li>
  );
}

function Lightbox({ images, index, onIndex }: { images: PageImage[]; index: number | null; onIndex: (i: number | null) => void }) {
  const image = index === null ? undefined : images[index];
  const go = (by: number) => index !== null && onIndex(Math.min(images.length - 1, Math.max(0, index + by)));

  return (
    <Dialog.Root open={!!image} onOpenChange={(open) => !open && onIndex(null)}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") go(1);
            if (e.key === "ArrowLeft") go(-1);
          }}
          className="fixed inset-0 z-50 flex flex-col p-3 font-sans outline-none sm:p-6"
        >
          {image && (
            <>
              <div className="flex items-center gap-3 text-white">
                <div className="min-w-0 flex-1">
                  <Dialog.Title className="truncate font-semibold">{image.name}</Dialog.Title>
                  <Dialog.Description className="text-sm text-white/70">
                    Page {image.page} · {image.width}×{image.height} · {formatBytes(image.blob.size)}
                  </Dialog.Description>
                </div>
                <Button size="sm" onClick={() => downloadBlob(image.blob, image.name)}>
                  <Download className="size-4" aria-hidden />
                  <span className="hidden sm:inline">Download</span>
                </Button>
                <Dialog.Close className="flex size-9 items-center justify-center rounded-full text-white hover:bg-white/15" aria-label="Close preview">
                  <X className="size-5" aria-hidden />
                </Dialog.Close>
              </div>
              <div className="relative mt-3 flex min-h-0 flex-1 items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element -- generated locally */}
                <img src={image.url} alt={`Page ${image.page}`} className="max-h-full max-w-full rounded-lg bg-white object-contain shadow-2xl" />
                <NavButton side="left" disabled={index === 0} onClick={() => go(-1)} />
                <NavButton side="right" disabled={index === images.length - 1} onClick={() => go(1)} />
              </div>
              <p className="mt-2 text-center text-sm text-white/70">
                {(index ?? 0) + 1} / {images.length}
              </p>
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function NavButton({ side, disabled, onClick }: { side: "left" | "right"; disabled: boolean; onClick: () => void }) {
  const Icon = side === "left" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={side === "left" ? "Previous image" : "Next image"}
      className={cn(
        "absolute top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white ring-1 ring-white/20 backdrop-blur transition hover:bg-black/70 disabled:opacity-0",
        side === "left" ? "left-1 sm:left-3" : "right-1 sm:right-3",
      )}
    >
      <Icon className="size-6" aria-hidden />
    </button>
  );
}
