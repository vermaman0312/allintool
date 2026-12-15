import type { Font as FkFont } from "@pdf-lib/fontkit";

// Fonts for edited and new text.
//
// PDFs usually embed only the letters they use ("subset" fonts), so an edit
// may need a letter the PDF's font doesn't have. Those letters come from a
// free font that is metric-compatible with the original (same widths and
// proportions): Arimo for Arial/Helvetica, Tinos for Times, and so on. Every
// letter the original font does have is drawn with the original font.

export type AltFamily = "arimo" | "tinos" | "cousine" | "gelasio" | "carlito" | "caladea";
export type Generic = "sans-serif" | "serif" | "monospace";
export type FontVariant = { family: AltFamily; weight: 400 | 700; italic: boolean };

export const ALT_FAMILIES: Record<AltFamily, { label: string; generic: Generic }> = {
  arimo: { label: "Sans (Arial style)", generic: "sans-serif" },
  tinos: { label: "Serif (Times style)", generic: "serif" },
  cousine: { label: "Mono (Courier style)", generic: "monospace" },
  carlito: { label: "Calibri style", generic: "sans-serif" },
  gelasio: { label: "Georgia style", generic: "serif" },
  caladea: { label: "Cambria style", generic: "serif" },
};

export const variantKey = (v: FontVariant) => `${v.family}-${v.weight}-${v.italic ? "italic" : "normal"}`;
export const cssFamilyOf = (v: FontVariant) => `ait-${variantKey(v)}`;

/** Bundled font files (latin), resolved by the bundler. */
function altFontUrl(v: FontVariant): string {
  const k = variantKey(v);
  switch (k) {
    case "arimo-400-normal": return new URL("@fontsource/arimo/files/arimo-latin-400-normal.woff", import.meta.url).href;
    case "arimo-400-italic": return new URL("@fontsource/arimo/files/arimo-latin-400-italic.woff", import.meta.url).href;
    case "arimo-700-normal": return new URL("@fontsource/arimo/files/arimo-latin-700-normal.woff", import.meta.url).href;
    case "arimo-700-italic": return new URL("@fontsource/arimo/files/arimo-latin-700-italic.woff", import.meta.url).href;
    case "tinos-400-normal": return new URL("@fontsource/tinos/files/tinos-latin-400-normal.woff", import.meta.url).href;
    case "tinos-400-italic": return new URL("@fontsource/tinos/files/tinos-latin-400-italic.woff", import.meta.url).href;
    case "tinos-700-normal": return new URL("@fontsource/tinos/files/tinos-latin-700-normal.woff", import.meta.url).href;
    case "tinos-700-italic": return new URL("@fontsource/tinos/files/tinos-latin-700-italic.woff", import.meta.url).href;
    case "cousine-400-normal": return new URL("@fontsource/cousine/files/cousine-latin-400-normal.woff", import.meta.url).href;
    case "cousine-400-italic": return new URL("@fontsource/cousine/files/cousine-latin-400-italic.woff", import.meta.url).href;
    case "cousine-700-normal": return new URL("@fontsource/cousine/files/cousine-latin-700-normal.woff", import.meta.url).href;
    case "cousine-700-italic": return new URL("@fontsource/cousine/files/cousine-latin-700-italic.woff", import.meta.url).href;
    case "carlito-400-normal": return new URL("@fontsource/carlito/files/carlito-latin-400-normal.woff", import.meta.url).href;
    case "carlito-400-italic": return new URL("@fontsource/carlito/files/carlito-latin-400-italic.woff", import.meta.url).href;
    case "carlito-700-normal": return new URL("@fontsource/carlito/files/carlito-latin-700-normal.woff", import.meta.url).href;
    case "carlito-700-italic": return new URL("@fontsource/carlito/files/carlito-latin-700-italic.woff", import.meta.url).href;
    case "gelasio-400-normal": return new URL("@fontsource/gelasio/files/gelasio-latin-400-normal.woff", import.meta.url).href;
    case "gelasio-400-italic": return new URL("@fontsource/gelasio/files/gelasio-latin-400-italic.woff", import.meta.url).href;
    case "gelasio-700-normal": return new URL("@fontsource/gelasio/files/gelasio-latin-700-normal.woff", import.meta.url).href;
    case "gelasio-700-italic": return new URL("@fontsource/gelasio/files/gelasio-latin-700-italic.woff", import.meta.url).href;
    case "caladea-400-normal": return new URL("@fontsource/caladea/files/caladea-latin-400-normal.woff", import.meta.url).href;
    case "caladea-400-italic": return new URL("@fontsource/caladea/files/caladea-latin-400-italic.woff", import.meta.url).href;
    case "caladea-700-normal": return new URL("@fontsource/caladea/files/caladea-latin-700-normal.woff", import.meta.url).href;
    default: return new URL("@fontsource/caladea/files/caladea-latin-700-italic.woff", import.meta.url).href;
  }
}

/* ------------------------------------------------------------------ */
/* Loading                                                             */
/* ------------------------------------------------------------------ */

type Fontkit = typeof import("@pdf-lib/fontkit");
let fontkitLoading: Promise<Fontkit> | null = null;
export function loadFontkit(): Promise<Fontkit> {
  // The package is CommonJS: bundlers expose it as `default`; the typings describe the namespace.
  fontkitLoading ??= import("@pdf-lib/fontkit").then((m) => (m as unknown as { default?: Fontkit }).default ?? m);
  return fontkitLoading;
}

const bytesCache = new Map<string, Promise<Uint8Array>>();
export function loadAltBytes(v: FontVariant): Promise<Uint8Array> {
  const key = variantKey(v);
  let p = bytesCache.get(key);
  if (!p) {
    p = fetch(altFontUrl(v)).then(async (r) => {
      if (!r.ok) throw new Error("A font needed for this edit couldn't be loaded.");
      return new Uint8Array(await r.arrayBuffer());
    });
    p.catch(() => bytesCache.delete(key));
    bytesCache.set(key, p);
  }
  return p;
}

const fkCache = new Map<string, Promise<FkFont>>();
export function loadAltFont(v: FontVariant): Promise<FkFont> {
  const key = variantKey(v);
  let p = fkCache.get(key);
  if (!p) {
    p = Promise.all([loadFontkit(), loadAltBytes(v)]).then(([fk, bytes]) => fk.create(bytes));
    p.catch(() => fkCache.delete(key));
    fkCache.set(key, p);
  }
  return p;
}

const cssCache = new Map<string, Promise<void>>();
/** Registers a look-alike font with the browser so on-screen text matches. */
export function ensureCssFont(v: FontVariant): Promise<void> {
  const key = variantKey(v);
  let p = cssCache.get(key);
  if (!p) {
    const face = new FontFace(cssFamilyOf(v), `url(${altFontUrl(v)})`);
    p = face.load().then((loaded) => {
      document.fonts.add(loaded);
    });
    p.catch(() => cssCache.delete(key));
    cssCache.set(key, p);
  }
  return p;
}

/* ------------------------------------------------------------------ */
/* Fonts found in the PDF                                              */
/* ------------------------------------------------------------------ */

export type DocFont = {
  /** pdf.js's id for the font (also its CSS font-family on this page). */
  key: string;
  label: string;
  generic: Generic;
  /** Look-alike used for letters the embedded font lacks. */
  variant: FontVariant;
  /** The embedded font file (OpenType), when the PDF has one. */
  bytes?: Uint8Array;
  fk?: FkFont;
};

/** What pdf.js tells us about a loaded font (see FontFaceObject). */
export type PdfJsFont = {
  loadedName: string;
  fallbackName?: string;
  bold?: boolean;
  black?: boolean;
  italic?: boolean;
  isType3Font?: boolean;
  data?: Uint8Array;
};

export async function describeDocFont(font: PdfJsFont): Promise<DocFont> {
  const generic: Generic =
    font.fallbackName === "serif" ? "serif" : font.fallbackName === "monospace" ? "monospace" : "sans-serif";

  let fk: FkFont | undefined;
  if (font.data?.length && !font.isType3Font) {
    try {
      fk = (await loadFontkit()).create(font.data);
    } catch {
      fk = undefined; // unreadable: the look-alike draws everything
    }
  }

  const rawName = fk?.fullName || fk?.postscriptName || "";
  const name = rawName.replace(/^[A-Z]{6}\+/, "");
  const os2 = (fk as unknown as { "OS/2"?: { usWeightClass?: number } } | undefined)?.["OS/2"];
  const bold = !!font.bold || !!font.black || (os2?.usWeightClass ?? 400) >= 600 || /bold|black|heavy|semibold|demi/i.test(name);
  const italic = !!font.italic || !!(fk && fk.italicAngle) || /italic|oblique/i.test(name);

  return {
    key: font.loadedName,
    label: prettyName(name) || `${generic === "serif" ? "Serif" : generic === "monospace" ? "Mono" : "Sans"} font${bold ? " bold" : ""}`,
    generic,
    variant: { family: matchFamily(name, generic), weight: bold ? 700 : 400, italic },
    bytes: fk ? font.data : undefined,
    fk,
  };
}

/** Picks the closest metric-compatible free font for a PDF font name. */
export function matchFamily(name: string, generic: Generic): AltFamily {
  const n = name.toLowerCase().replace(/[^a-z]/g, "");
  if (/calibri|carlito/.test(n)) return "carlito";
  if (/cambria|caladea/.test(n)) return "caladea";
  if (/georgia|gelasio/.test(n)) return "gelasio";
  if (/courier|cousine|liberationmono|nimbusmono|consolas|monaco|menlo|mono/.test(n)) return "cousine";
  if (/times|tinos|liberationserif|nimbusrom|garamond|bookman|palatino|minion|serif/.test(n) && !/sans/.test(n)) return "tinos";
  if (/arial|helvetica|arimo|liberationsans|nimbussans|sans|verdana|tahoma|segoe|roboto|opensans|lato/.test(n)) return "arimo";
  return generic === "serif" ? "tinos" : generic === "monospace" ? "cousine" : "arimo";
}

/** "ArialMT" → "Arial", "Georgia-BoldItalic" → "Georgia Bold Italic". */
function prettyName(name: string): string {
  return name
    .replace(/(PS)?MT$/, "")
    .replace(/[-_,]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
}

/** CSS font stack that shows text the way it will be saved. */
export function cssStack(doc: DocFont | undefined, variant: FontVariant): string {
  const alt = `"${cssFamilyOf(variant)}"`;
  const generic = ALT_FAMILIES[variant.family].generic;
  return doc ? `"${doc.key}", ${alt}, ${generic}` : `${alt}, ${generic}`;
}
