import type { TextItem } from "pdfjs-dist/types/src/display/api";
import { openPdf } from "../shared/pdfjs";

export type ExtractedCell = {
  x: number;
  width: number;
  text: string;
};

export type ExtractedRow = {
  y: number;
  cells: ExtractedCell[];
  text: string;
};

export type ExtractedPage = {
  pageNumber: number;
  rows: ExtractedRow[];
};

function isTextItem(item: unknown): item is TextItem {
  return typeof item === "object" && item !== null && "str" in item && "transform" in item;
}

/**
 * Extracts positioned text rows from every page of a PDF using pdf.js.
 * Shared between PDF-to-Word and PDF-to-Excel converters.
 */
export async function extractPdfPages(
  bytes: ArrayBuffer,
  onProgress?: (fraction: number) => void,
): Promise<ExtractedPage[]> {
  const opened = await openPdf(bytes);
  try {
    const total = opened.doc.numPages;
    const pages: ExtractedPage[] = [];

    for (let pageNumber = 1; pageNumber <= total; pageNumber++) {
      const page = await opened.doc.getPage(pageNumber);
      const content = await page.getTextContent();
      const rawItems = content.items.filter(isTextItem).filter((it) => it.str.trim().length > 0);

      // Group items on roughly the same baseline Y coordinate (within 4pt).
      const buckets: { y: number; items: { x: number; width: number; text: string }[] }[] = [];
      for (const item of rawItems) {
        const x = item.transform[4] ?? 0;
        const y = item.transform[5] ?? 0;
        const bucket = buckets.find((b) => Math.abs(b.y - y) <= 4);
        const entry = { x, width: Math.max(0, item.width || 0), text: item.str };
        if (bucket) {
          bucket.items.push(entry);
        } else {
          buckets.push({ y, items: [entry] });
        }
      }

      // PDF coordinates start at bottom-left, so higher Y appears higher on the page.
      buckets.sort((a, b) => b.y - a.y);

      const rows: ExtractedRow[] = buckets.map((bucket) => {
        bucket.items.sort((a, b) => a.x - b.x);
        const cells: ExtractedCell[] = [];
        for (const item of bucket.items) {
          const prev = cells[cells.length - 1];
          // Merge fragments that sit right next to each other into one phrase/cell.
          if (prev && item.x - (prev.x + prev.width) < 12) {
            const gap = item.x - (prev.x + prev.width);
            prev.text += (gap > 2 && !prev.text.endsWith(" ") && !item.text.startsWith(" ") ? " " : "") + item.text;
            prev.width = Math.max(prev.width, item.x + item.width - prev.x);
          } else {
            cells.push({ x: item.x, width: item.width, text: item.text.trim() });
          }
        }
        return {
          y: bucket.y,
          cells,
          text: cells.map((c) => c.text).join("  "),
        };
      });

      pages.push({ pageNumber, rows });
      onProgress?.(pageNumber / total);
    }

    return pages;
  } finally {
    await opened.close();
  }
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
}
