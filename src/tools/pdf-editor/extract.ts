import type { PDFPageProxy } from "pdfjs-dist";
import { describeDocFont, type DocFont, type PdfJsFont } from "./fonts";

/**
 * A line of existing text, in page display space: PDF points at zoom 1,
 * origin at the page's top-left corner, y growing downwards.
 */
export type TextLine = {
  id: string;
  page: number;
  text: string;
  x: number;
  baseline: number;
  width: number;
  size: number;
  ascent: number;
  descent: number;
  fontKey: string;
};

type Item = { str: string; transform: number[]; width: number; fontName: string; hasEOL: boolean };

/**
 * Reads a page's text and groups the pieces pdf.js returns (often single
 * words) into lines that share a font, size and baseline. Also describes
 * any fonts not seen before. Call after the page has been rendered once,
 * so its fonts are loaded.
 */
export async function extractLines(
  page: PDFPageProxy,
  pageIndex: number,
  fonts: Map<string, DocFont>,
  util: { transform: (a: number[], b: number[]) => number[] },
): Promise<TextLine[]> {
  const content = await page.getTextContent();
  const viewport = page.getViewport({ scale: 1 });

  for (const name of Object.keys(content.styles)) {
    if (fonts.has(name)) continue;
    const font = await getFont(page, name);
    if (font) fonts.set(name, await describeDocFont(font));
  }

  const lines: TextLine[] = [];
  let line: (TextLine & { end: number }) | null = null;
  const flush = () => {
    // Lines always start with a visible character, so trimming only drops
    // trailing spaces (their width was never counted).
    if (line && line.text.trim()) {
      const { end: _end, ...rest } = line;
      void _end;
      lines.push({ ...rest, text: line.text.trimEnd(), id: `p${pageIndex}-l${lines.length}` });
    }
    line = null;
  };

  for (const raw of content.items) {
    if (!("str" in raw)) continue;
    const item = raw as Item;
    const style = content.styles[item.fontName];
    if (style?.vertical) {
      flush();
      continue;
    }
    const [a, b, c, d, e, f] = util.transform(viewport.transform, item.transform);
    const upright = Math.abs(b) < 0.01 * Math.abs(a) && a > 0;
    const size = Math.hypot(c, d);
    if (!upright || size < 1) {
      flush();
      continue;
    }

    const blank = !item.str.trim();
    const startsLine =
      !line ||
      line.fontKey !== item.fontName ||
      Math.abs(line.size - size) > 0.5 ||
      Math.abs(line.baseline - f) > size * 0.2 ||
      e < line.end - size * 0.5 ||
      e - line.end > size * 1.5;

    if (item.str) {
      if (startsLine) {
        flush();
        if (!blank) {
          line = {
            id: "",
            page: pageIndex,
            text: item.str,
            x: e,
            baseline: f,
            width: item.width,
            size,
            ascent: style?.ascent || 0.8,
            descent: style?.descent || -0.2,
            fontKey: item.fontName,
            end: e + item.width,
          };
        }
      } else if (line) {
        const gap = e - line.end;
        const needsSpace = gap > size * 0.15 && !/\s$/.test(line.text) && !/^\s/.test(item.str);
        line.text += (needsSpace ? " " : "") + item.str;
        line.end = e + item.width;
        if (!blank) line.width = line.end - line.x;
      }
    }
    if (item.hasEOL) flush();
  }
  flush();
  return lines;
}

/** Waits for pdf.js to finish loading a font, then returns it. */
function getFont(page: PDFPageProxy, name: string): Promise<PdfJsFont | null> {
  const objs = page.commonObjs;
  if (objs.has(name)) return Promise.resolve(objs.get(name) as PdfJsFont);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), 4000);
    objs.get(name, (font: PdfJsFont) => {
      clearTimeout(timer);
      resolve(font);
    });
  });
}
