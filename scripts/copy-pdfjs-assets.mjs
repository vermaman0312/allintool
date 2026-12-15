// Copies the support files pdf.js loads at runtime (character maps for
// Asian-language PDFs, the 14 standard PDF fonts, WebAssembly image decoders
// and colour profiles) into public/pdfjs, so PDFs render fully offline.
// Runs automatically before `npm run dev` and `npm run build`.
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const pkgDir = dirname(require.resolve("pdfjs-dist/package.json"));
const { version } = JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8"));
const outDir = join(process.cwd(), "public", "pdfjs");
const stamp = join(outDir, ".version");

if (existsSync(stamp) && readFileSync(stamp, "utf8") === version) {
  console.log(`pdf.js ${version} assets already in public/pdfjs`);
} else {
  mkdirSync(outDir, { recursive: true });
  for (const dir of ["cmaps", "standard_fonts", "wasm", "iccs"]) {
    cpSync(join(pkgDir, dir), join(outDir, dir), { recursive: true });
  }
  writeFileSync(stamp, version);
  console.log(`Copied pdf.js ${version} assets to public/pdfjs`);
}
