import type { PDFDocumentProxy } from "pdfjs-dist";

// Loads pdf.js (only in the browser, only when a tool needs it) with its
// worker and the support files copied to /public/pdfjs.

type PdfJs = typeof import("pdfjs-dist");

let loading: Promise<PdfJs> | null = null;

export function loadPdfjs(): Promise<PdfJs> {
  loading ??= import("pdfjs-dist").then((pdfjs) => {
    if (!pdfjs.GlobalWorkerOptions.workerPort) {
      pdfjs.GlobalWorkerOptions.workerPort = new Worker(
        new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url),
        { type: "module" },
      );
    }
    return pdfjs;
  });
  return loading;
}

export class PdfOpenError extends Error {}

export type OpenedPdf = {
  doc: PDFDocumentProxy;
  /** Frees the document in the worker. Call when done with it. */
  close: () => Promise<void>;
};

/**
 * Opens a PDF from bytes. The bytes are copied, because pdf.js transfers the
 * buffer it is given to its worker.
 */
export async function openPdf(bytes: ArrayBuffer | Uint8Array, opts: { keepFonts?: boolean } = {}): Promise<OpenedPdf> {
  const pdfjs = await loadPdfjs();
  const data = bytes instanceof Uint8Array ? bytes.slice() : new Uint8Array(bytes.slice(0));
  const task = pdfjs.getDocument({
    data,
    cMapUrl: "/pdfjs/cmaps/",
    standardFontDataUrl: "/pdfjs/standard_fonts/",
    wasmUrl: "/pdfjs/wasm/",
    iccUrl: "/pdfjs/iccs/",
    // The editor reads embedded font files to reuse the PDF's own fonts.
    fontExtraProperties: !!opts.keepFonts,
    enableXfa: false,
  });
  try {
    const doc = await task.promise;
    return { doc, close: () => task.destroy() };
  } catch (err) {
    void task.destroy();
    const name = (err as { name?: string })?.name;
    if (name === "PasswordException") {
      throw new PdfOpenError("This PDF is password-protected. Remove the password and try again.");
    }
    if (name === "InvalidPDFException") {
      throw new PdfOpenError("This file isn't a valid PDF or it is damaged.");
    }
    throw new PdfOpenError("This PDF couldn't be opened.");
  }
}

/** Largest canvas side and area browsers reliably support. */
export const MAX_CANVAS_SIDE = 8192;
export const MAX_CANVAS_AREA = 8192 * 8192 * 0.5;

/** Scales a size down (never up) to fit the canvas limits. */
export function clampScale(width: number, height: number, scale: number): number {
  let s = scale;
  if (width * s > MAX_CANVAS_SIDE) s = MAX_CANVAS_SIDE / width;
  if (height * s > MAX_CANVAS_SIDE) s = MAX_CANVAS_SIDE / height;
  if (width * s * height * s > MAX_CANVAS_AREA) s = Math.sqrt(MAX_CANVAS_AREA / (width * height));
  return s;
}
