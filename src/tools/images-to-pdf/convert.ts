import { nextFrame, throwIfAborted } from "../shared/files";
import type { ProgressFn } from "../shared/download";

export type PageSize = "fit" | "a4" | "letter";
export type Orientation = "auto" | "portrait" | "landscape";
export type Margin = "none" | "small" | "large";
export type Rotation = 0 | 90 | 180 | 270;

export type PdfOptions = { pageSize: PageSize; orientation: Orientation; margin: Margin; title: string };
export type SourceImage = { file: File; rotation: Rotation };

const PAGE_SIZES = { a4: [595.28, 841.89], letter: [612, 792] } as const;
const MARGINS = { none: 0, small: 20, large: 40 } as const;
/** Screen pixels are 1/96 in, PDF points 1/72 in. */
const PX_TO_PT = 72 / 96;
/** PDF viewers struggle with pages larger than this (200 in). */
const MAX_PAGE_PT = 14400;

/**
 * Builds a PDF with one image per page, in the given order. Progress covers
 * reading, decoding and placing each image, then writing the file.
 */
export async function imagesToPdf(
  images: SourceImage[],
  options: PdfOptions,
  onProgress: ProgressFn,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  const { PDFDocument } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  doc.setTitle(options.title);
  doc.setCreator("All In Tools");
  doc.setProducer("All In Tools");

  const margin = MARGINS[options.margin];

  for (let i = 0; i < images.length; i++) {
    throwIfAborted(signal);
    const { file, rotation } = images[i];
    const prepared = await prepareImage(file, rotation);
    throwIfAborted(signal);

    const embedded = prepared.kind === "jpg" ? await doc.embedJpg(prepared.bytes) : await doc.embedPng(prepared.bytes);
    const imgW = embedded.width * PX_TO_PT;
    const imgH = embedded.height * PX_TO_PT;

    let pageW: number;
    let pageH: number;
    if (options.pageSize === "fit") {
      const fit = Math.min(1, (MAX_PAGE_PT - margin * 2) / imgW, (MAX_PAGE_PT - margin * 2) / imgH);
      pageW = imgW * fit + margin * 2;
      pageH = imgH * fit + margin * 2;
    } else {
      const [w, h] = PAGE_SIZES[options.pageSize];
      const landscape = options.orientation === "landscape" || (options.orientation === "auto" && imgW > imgH);
      [pageW, pageH] = landscape ? [h, w] : [w, h];
    }

    // Scale the image to fit inside the margins (never enlarge small images
    // on paper sizes beyond the box), keep its aspect ratio, centre it.
    const boxW = pageW - margin * 2;
    const boxH = pageH - margin * 2;
    const scale = Math.min(boxW / imgW, boxH / imgH);
    const drawW = imgW * scale;
    const drawH = imgH * scale;

    const page = doc.addPage([pageW, pageH]);
    page.drawImage(embedded, {
      x: (pageW - drawW) / 2,
      y: (pageH - drawH) / 2,
      width: drawW,
      height: drawH,
    });

    onProgress(((i + 1) / images.length) * 0.92);
    await nextFrame();
  }

  throwIfAborted(signal);
  const bytes = await doc.save();
  onProgress(1);
  return bytes;
}

/* ------------------------------------------------------------------ */
/* Image preparation                                                   */
/* ------------------------------------------------------------------ */

type Prepared = { kind: "jpg" | "png"; bytes: Uint8Array };

/**
 * JPEG and PNG files are embedded as-is (no quality loss) when nothing needs
 * to change. Anything else (other formats, a rotation, or a JPEG whose EXIF
 * says "display rotated") is redrawn upright on a canvas first.
 */
async function prepareImage(file: File, rotation: Rotation): Promise<Prepared> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniffType(bytes);

  if (rotation === 0) {
    if (type === "jpg" && jpegOrientation(bytes) <= 1) return { kind: "jpg", bytes };
    if (type === "png") return { kind: "png", bytes };
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(new Blob([bytes], { type: file.type || undefined }), { imageOrientation: "from-image" });
  } catch {
    throw new Error(`"${file.name}" couldn't be read as an image.`);
  }

  const swap = rotation === 90 || rotation === 270;
  const canvas = document.createElement("canvas");
  canvas.width = swap ? bitmap.height : bitmap.width;
  canvas.height = swap ? bitmap.width : bitmap.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser couldn't process this image.");
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
  bitmap.close();

  // Photos stay JPEG (small); images with transparency become PNG.
  const asPng = type === "png" || hasTransparency(ctx, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, asPng ? "image/png" : "image/jpeg", 0.92),
  );
  canvas.width = canvas.height = 0; // free the memory right away
  if (!blob) throw new Error(`"${file.name}" is too large to convert in this browser.`);
  return { kind: asPng ? "png" : "jpg", bytes: new Uint8Array(await blob.arrayBuffer()) };
}

function sniffType(b: Uint8Array): "jpg" | "png" | "other" {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  return "other";
}

/** Samples pixels to see if any are see-through. */
function hasTransparency(ctx: CanvasRenderingContext2D, w: number, h: number): boolean {
  const { data } = ctx.getImageData(0, 0, w, h);
  const step = Math.max(4, Math.floor(data.length / 4 / 200_000) * 4);
  for (let i = 3; i < data.length; i += step) if (data[i] < 255) return true;
  return false;
}

/** Reads the EXIF orientation tag (1 = upright) from JPEG bytes. */
export function jpegOrientation(b: Uint8Array): number {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let offset = 2;
  while (offset + 4 < b.length) {
    if (b[offset] !== 0xff) return 1;
    const marker = b[offset + 1];
    const size = view.getUint16(offset + 2);
    if (marker === 0xe1 && view.getUint32(offset + 4) === 0x45786966) {
      const tiff = offset + 10;
      const little = view.getUint16(tiff) === 0x4949;
      const ifd = tiff + view.getUint32(tiff + 4, little);
      const entries = view.getUint16(ifd, little);
      for (let i = 0; i < entries; i++) {
        const entry = ifd + 2 + i * 12;
        if (entry + 10 > b.length) return 1;
        if (view.getUint16(entry, little) === 0x0112) return view.getUint16(entry + 8, little);
      }
      return 1;
    }
    if (marker === 0xda) return 1; // image data starts: no EXIF
    offset += 2 + size;
  }
  return 1;
}
