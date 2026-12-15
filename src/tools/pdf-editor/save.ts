import type { PDFFont } from "pdf-lib";
import type { ProgressFn } from "../shared/download";
import { nextFrame, throwIfAborted } from "../shared/files";
import { loadAltBytes, loadAltFont, loadFontkit, type DocFont, type FontVariant } from "./fonts";
import type { EditorObject, TextObject } from "./model";

/** pdf.js viewport transform of each page at zoom 1 (display → device). */
export type PageGeometry = { transform: number[] };

export const LINE_HEIGHT = 1.2;

export class UnsupportedCharactersError extends Error {
  constructor(public chars: string[]) {
    super(`These characters can't be saved with the available fonts: ${chars.join(" ")}`);
  }
}

/**
 * Writes the edits into a copy of the original PDF:
 * - edited lines: the old text is covered with its background colour, and the
 *   new text is drawn on top at the same baseline;
 * - new text, images, whiteouts and highlights are drawn in stacking order.
 * Text uses the PDF's own font for every letter it contains, a look-alike
 * font for missing letters, and a standard PDF font as a last resort.
 */
export async function saveEdits(
  original: Uint8Array,
  objects: EditorObject[],
  fonts: Map<string, DocFont>,
  geometry: PageGeometry[],
  onProgress: ProgressFn,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, BlendMode, rgb, degrees } = await import("pdf-lib");
  const fontkit = await loadFontkit();

  let doc;
  try {
    doc = await PDFDocument.load(original, { updateMetadata: false });
  } catch (err) {
    if ((err as { name?: string })?.name === "EncryptedPDFError" || /encrypt/i.test(String(err))) {
      throw new Error("This PDF is protected against changes, so edits can't be saved.");
    }
    throw new Error("This PDF couldn't be prepared for saving.");
  }
  doc.registerFontkit(fontkit);
  doc.setModificationDate(new Date());
  const pages = doc.getPages();

  /* ---------- fonts ---------- */

  const embeds = new Map<string, Promise<PDFFont | null>>();
  const embedOnce = (key: string, make: () => Promise<PDFFont | null>) => {
    let p = embeds.get(key);
    if (!p) {
      p = make().catch(() => null);
      embeds.set(key, p);
    }
    return p;
  };
  const docFont = (f: DocFont) => embedOnce(`doc:${f.key}`, async () => (f.bytes ? doc.embedFont(f.bytes, { subset: false }) : null));
  const altFont = (v: FontVariant) => embedOnce(`alt:${v.family}-${v.weight}-${v.italic}`, async () => doc.embedFont(await loadAltBytes(v), { subset: true }));
  const stdFont = (v: FontVariant) =>
    embedOnce(`std:${v.family}-${v.weight}-${v.italic}`, async () => {
      const serif = v.family === "tinos" || v.family === "gelasio" || v.family === "caladea";
      const mono = v.family === "cousine";
      const b = v.weight >= 700;
      const name = mono
        ? b ? (v.italic ? StandardFonts.CourierBoldOblique : StandardFonts.CourierBold) : v.italic ? StandardFonts.CourierOblique : StandardFonts.Courier
        : serif
          ? b ? (v.italic ? StandardFonts.TimesRomanBoldItalic : StandardFonts.TimesRomanBold) : v.italic ? StandardFonts.TimesRomanItalic : StandardFonts.TimesRoman
          : b ? (v.italic ? StandardFonts.HelveticaBoldOblique : StandardFonts.HelveticaBold) : v.italic ? StandardFonts.HelveticaOblique : StandardFonts.Helvetica;
      return doc.embedFont(name);
    });
  const charsets = new Map<PDFFont, Set<number>>();
  const stdHas = (font: PDFFont, cp: number) => {
    let set = charsets.get(font);
    if (!set) charsets.set(font, (set = new Set(font.getCharacterSet())));
    return set.has(cp);
  };

  /** Splits text into runs that each use one font. */
  const runsFor = async (obj: TextObject, line: string, missing: Set<string>) => {
    const variant = obj.font.variant;
    const own = obj.font.kind === "doc" ? fonts.get(obj.font.key) : undefined;
    const ownPdf = own ? await docFont(own) : null;
    const alt = await loadAltFont(variant).catch(() => null);
    const altPdf = alt ? await altFont(variant) : null;
    const std = await stdFont(variant);

    const runs: { text: string; font: PDFFont }[] = [];
    for (const ch of line) {
      const cp = ch.codePointAt(0) ?? 0;
      let font: PDFFont | null = null;
      if (ownPdf && own?.fk?.hasGlyphForCodePoint(cp)) font = ownPdf;
      else if (altPdf && alt?.hasGlyphForCodePoint(cp)) font = altPdf;
      else if (std && stdHas(std, cp)) font = std;
      if (!font) {
        missing.add(ch);
        continue;
      }
      const last = runs[runs.length - 1];
      if (last && last.font === font) last.text += ch;
      else runs.push({ text: ch, font });
    }
    return runs;
  };

  /* ---------- geometry ---------- */

  const toPdf = (page: number, x: number, y: number): [number, number] => {
    const [a, b, c, d, e, f] = geometry[page].transform;
    const det = a * d - b * c;
    return [(d * (x - e) - c * (y - f)) / det, (-b * (x - e) + a * (y - f)) / det];
  };
  const angleOf = (page: number) => {
    const [x0, y0] = toPdf(page, 0, 0);
    const [x1, y1] = toPdf(page, 1, 0);
    return (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
  };
  const color = (hex: string) => {
    const n = Number.parseInt(hex.replace("#", "").padEnd(6, "0").slice(0, 6), 16) || 0;
    return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
  };

  /* ---------- check every character first ---------- */

  const missing = new Set<string>();
  const prepared = new Map<string, { text: string; font: PDFFont }[][]>();
  for (const obj of objects) {
    if (obj.kind !== "text") continue;
    const lines = obj.text.split("\n");
    prepared.set(obj.id, await Promise.all(lines.map((l) => runsFor(obj, l, missing))));
  }
  const unsupported = [...missing].filter((ch) => ch.trim());
  if (unsupported.length) throw new UnsupportedCharactersError(unsupported);

  /* ---------- draw ---------- */

  const total = objects.length + 1;
  let done = 0;
  const step = async () => {
    done += 1;
    onProgress((done / total) * 0.9);
    if (done % 10 === 0) await nextFrame();
  };

  // Covers for edited lines go underneath everything else.
  for (const obj of objects) {
    if (obj.kind !== "text" || !obj.source || !pages[obj.page]) continue;
    const { cover, background } = obj.source;
    const [x, y] = toPdf(obj.page, cover.x, cover.y + cover.h);
    pages[obj.page].drawRectangle({ x, y, width: cover.w, height: cover.h, color: color(background), rotate: degrees(angleOf(obj.page)) });
  }

  for (const obj of objects) {
    throwIfAborted(signal);
    const page = pages[obj.page];
    if (!page) {
      await step();
      continue;
    }
    const rotate = degrees(angleOf(obj.page));

    if (obj.kind === "text") {
      const lines = prepared.get(obj.id) ?? [];
      lines.forEach((runs, i) => {
        let advance = 0;
        const baseline = obj.baseline + i * obj.size * LINE_HEIGHT;
        for (const run of runs) {
          const [x, y] = toPdf(obj.page, obj.x + advance, baseline);
          page.drawText(run.text, { x, y, size: obj.size, font: run.font, color: color(obj.color), rotate });
          advance += run.font.widthOfTextAtSize(run.text, obj.size);
        }
      });
    } else if (obj.kind === "image") {
      const image = obj.mime === "image/png" ? await doc.embedPng(obj.bytes) : await doc.embedJpg(obj.bytes);
      const [x, y] = toPdf(obj.page, obj.x, obj.y + obj.h);
      page.drawImage(image, { x, y, width: obj.w, height: obj.h, rotate });
    } else {
      const [x, y] = toPdf(obj.page, obj.x, obj.y + obj.h);
      page.drawRectangle({
        x,
        y,
        width: obj.w,
        height: obj.h,
        color: color(obj.color),
        rotate,
        ...(obj.kind === "highlight" ? { opacity: 0.4, blendMode: BlendMode.Multiply } : {}),
      });
    }
    await step();
  }

  throwIfAborted(signal);
  const bytes = await doc.save();
  onProgress(1);
  return bytes;
}
