import { baseName, nextFrame, throwIfAborted } from "../shared/files";
import { clampScale, openPdf } from "../shared/pdfjs";

export type ImageFormat = "png" | "jpg";
export type Quality = "standard" | "high" | "print";

/** Dots per inch for each quality (PDF pages are measured at 72 per inch). */
export const QUALITY_DPI: Record<Quality, number> = { standard: 150, high: 220, print: 300 };

export type PdfInfo = { pages: number; thumbUrl: string };

/** Reads the page count and draws a small preview of page 1. */
export async function inspectPdf(file: File): Promise<PdfInfo> {
  const { doc, close } = await openPdf(await file.arrayBuffer());
  try {
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: 220 / Math.max(base.width, base.height) });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await page.render({ canvas, viewport }).promise;
    const blob = await toBlob(canvas, "jpg");
    page.cleanup();
    return { pages: doc.numPages, thumbUrl: URL.createObjectURL(blob) };
  } finally {
    await close();
  }
}

export type PageImage = {
  id: string;
  pdfId: string;
  page: number;
  name: string;
  blob: Blob;
  url: string;
  width: number;
  height: number;
};

/**
 * Renders every page of a PDF to an image, one at a time, calling `onImage`
 * as each one is ready so results can appear progressively.
 */
export async function renderPdf(
  pdf: { id: string; file: File },
  options: { format: ImageFormat; quality: Quality },
  onImage: (image: PageImage) => void,
  signal?: AbortSignal,
): Promise<void> {
  const { doc, close } = await openPdf(await pdf.file.arrayBuffer());
  const stem = baseName(pdf.file.name);
  const digits = String(doc.numPages).length;
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      throwIfAborted(signal);
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const scale = clampScale(base.width, base.height, QUALITY_DPI[options.quality] / 72);
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement("canvas");
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const task = page.render({ canvas, viewport, background: "#ffffff" });
      const stop = () => task.cancel();
      signal?.addEventListener("abort", stop, { once: true });
      try {
        await task.promise;
      } finally {
        signal?.removeEventListener("abort", stop);
      }
      throwIfAborted(signal);

      const blob = await toBlob(canvas, options.format);
      const { width, height } = canvas;
      canvas.width = canvas.height = 0; // release memory now, not at GC time
      page.cleanup();

      onImage({
        id: `${pdf.id}-p${n}`,
        pdfId: pdf.id,
        page: n,
        name: `${stem}-page-${String(n).padStart(digits, "0")}.${options.format === "jpg" ? "jpg" : "png"}`,
        blob,
        url: URL.createObjectURL(blob),
        width,
        height,
      });
      await nextFrame();
    }
  } finally {
    await close();
  }
}

function toBlob(canvas: HTMLCanvasElement, format: ImageFormat): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("This page is too large to save as an image in this browser."))),
      format === "jpg" ? "image/jpeg" : "image/png",
      0.92,
    ),
  );
}
