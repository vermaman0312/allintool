"use client";

import { useEffect, useRef, useState } from "react";
import { Download, IdCard, Image as ImageIcon, Trash2 } from "lucide-react";
import { downloadBlob } from "../shared/download";
import { Dropzone } from "../shared/dropzone";
import { baseName, errorMessage, IMAGE_ACCEPT, isImageFile } from "../shared/files";
import { Button, Notice, OptionGroup, Panel, Steps, ToolHeader } from "../shared/ui";

const STEPS = ["Upload", "Adjust", "Download"];

interface PassportSpec {
  id: string;
  label: string;
  sizeText: string;
  w: number;
  h: number;
}

/** Standard print dimensions at 300 DPI. */
const PASSPORT_SPECS: PassportSpec[] = [
  { id: "in-uk-eu", label: "35 × 45 mm (India / UK / EU)", sizeText: "413 × 531 px", w: 413, h: 531 },
  { id: "us-oci", label: "2 × 2 in (USA / OCI)", sizeText: "600 × 600 px", w: 600, h: 600 },
  { id: "schengen", label: "33 × 48 mm (Schengen / China)", sizeText: "390 × 567 px", w: 390, h: 567 },
  { id: "pan", label: "25 × 35 mm (PAN / ID)", sizeText: "295 × 413 px", w: 295, h: 413 },
  { id: "stamp", label: "20 × 25 mm (Stamp)", sizeText: "236 × 295 px", w: 236, h: 295 },
];

type BgPreset = "#ffffff" | "#dbeafe" | "#f1f5f9";
type ExportLayout = "single" | "sheet-4x6" | "sheet-a4";

export function PassportImageTool() {
  const [file, setFile] = useState<File | null>(null);
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [specId, setSpecId] = useState("in-uk-eu");
  const [bgColor, setBgColor] = useState<BgPreset>("#ffffff");
  const [zoom, setZoom] = useState(115);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(-5);
  const [showGuides, setShowGuides] = useState(true);
  const [layout, setLayout] = useState<ExportLayout>("single");
  const [downloaded, setDownloaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previewRef = useRef<HTMLCanvasElement>(null);
  const spec = PASSPORT_SPECS.find((s) => s.id === specId) ?? PASSPORT_SPECS[0];

  const handleFile = (files: File[]) => {
    const picked = files[0];
    if (!picked) return;
    setError(null);
    const url = URL.createObjectURL(picked);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      setFile(picked);
      setImgEl(img);
      setZoom(115);
      setPanX(0);
      setPanY(-5);
      setDownloaded(false);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setError("Could not decode this portrait photo.");
    };
    img.src = url;
  };

  const renderPassportCanvas = (targetW: number, targetH: number, withGuide: boolean): HTMLCanvasElement => {
    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx || !imgEl) return canvas;

    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, targetW, targetH);

    const coverScale = Math.max(targetW / imgEl.naturalWidth, targetH / imgEl.naturalHeight);
    const finalScale = coverScale * (zoom / 100);
    const drawW = imgEl.naturalWidth * finalScale;
    const drawH = imgEl.naturalHeight * finalScale;
    const offsetX = (targetW - drawW) / 2 + (panX / 100) * targetW;
    const offsetY = (targetH - drawH) / 2 + (panY / 100) * targetH;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(imgEl, offsetX, offsetY, drawW, drawH);

    if (withGuide) {
      ctx.save();
      ctx.strokeStyle = "rgba(59, 79, 216, 0.7)";
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = Math.max(1.5, targetW * 0.004);
      // Oval head guide
      ctx.beginPath();
      ctx.ellipse(targetW / 2, targetH * 0.43, targetW * 0.27, targetH * 0.31, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Eye level line
      ctx.beginPath();
      ctx.moveTo(targetW * 0.15, targetH * 0.42);
      ctx.lineTo(targetW * 0.85, targetH * 0.42);
      ctx.stroke();
      ctx.restore();
    }

    return canvas;
  };

  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas || !imgEl) return;
    const rendered = renderPassportCanvas(spec.w, spec.h, showGuides);
    canvas.width = rendered.width;
    canvas.height = rendered.height;
    const ctx = canvas.getContext("2d");
    ctx?.drawImage(rendered, 0, 0);
  });

  const handleDownload = async () => {
    if (!imgEl || !file) return;
    setError(null);
    try {
      const single = renderPassportCanvas(spec.w, spec.h, false);
      let exportCanvas = single;

      if (layout !== "single") {
        // 4x6 in (1800x1200 @ 300 DPI) or A4 landscape (2480x1754 @ ~210+ DPI scaled cleanly)
        const sheetW = layout === "sheet-4x6" ? 1800 : 2480;
        const sheetH = layout === "sheet-4x6" ? 1200 : 1754;
        const sheet = document.createElement("canvas");
        sheet.width = sheetW;
        sheet.height = sheetH;
        const ctx = sheet.getContext("2d");
        if (!ctx) throw new Error("Canvas context unavailable.");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, sheetW, sheetH);

        const gap = 28;
        const cols = Math.max(1, Math.floor((sheetW - gap) / (spec.w + gap)));
        const rows = Math.max(1, Math.floor((sheetH - gap) / (spec.h + gap)));
        const gridW = cols * spec.w + (cols - 1) * gap;
        const gridH = rows * spec.h + (rows - 1) * gap;
        const startX = (sheetW - gridW) / 2;
        const startY = (sheetH - gridH) / 2;

        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const x = startX + c * (spec.w + gap);
            const y = startY + r * (spec.h + gap);
            ctx.drawImage(single, x, y);
            ctx.strokeStyle = "#cbd5e1";
            ctx.lineWidth = 1.5;
            ctx.strokeRect(x, y, spec.w, spec.h);
          }
        }
        exportCanvas = sheet;
      }

      const blob = await new Promise<Blob>((resolve, reject) => {
        exportCanvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error("Could not export passport photo."))),
          "image/jpeg",
          0.95,
        );
      });
      const suffix = layout === "single" ? spec.id : `${spec.id}-${layout}`;
      downloadBlob(blob, `${baseName(file.name)}-passport-${suffix}.jpg`);
      setDownloaded(true);
    } catch (err) {
      setError(errorMessage(err, "Failed to export passport photo."));
    }
  };

  const step = !file || !imgEl ? 0 : downloaded ? 2 : 1;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={IdCard}
        tone="image"
        title="Passport Image"
        description="Create print-ready passport & visa photos at 300 DPI with alignment guides and printable multi-copy sheets."
      >
        <Steps steps={STEPS} current={step} />
      </ToolHeader>

      {!file || !imgEl ? (
        <Dropzone
          accept={IMAGE_ACCEPT}
          multiple={false}
          icon={ImageIcon}
          buttonLabel="Choose portrait photo"
          validate={(f) => (isImageFile(f) ? null : "Please select a portrait photo (JPG, PNG, WebP).")}
          onFiles={handleFile}
          title="Drop your portrait photo here"
          hint="Frame your face cleanly and export a single copy or a printable 4×6 / A4 sheet."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <Panel className="flex flex-col items-center gap-4">
            <div className="flex w-full items-center justify-between text-xs text-sidebar-fg">
              <span>
                {spec.label} · <strong className="text-sidebar-fg-strong">{spec.sizeText}</strong>
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setFile(null);
                  setImgEl(null);
                  setDownloaded(false);
                }}
              >
                <Trash2 className="size-4" aria-hidden />
                Change photo
              </Button>
            </div>

            <div className="flex min-h-[300px] w-full items-center justify-center rounded-2xl border border-sidebar-border bg-sidebar-accent/50 p-5">
              <canvas
                ref={previewRef}
                className="max-h-[340px] w-auto rounded-lg border border-sidebar-border shadow-md"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-sidebar-fg-strong">
              <input
                type="checkbox"
                checked={showGuides}
                onChange={(e) => setShowGuides(e.target.checked)}
                className="size-4 accent-primary"
              />
              Show head &amp; eye alignment guide (preview only)
            </label>
          </Panel>

          <Panel className="flex flex-col gap-5">
            <fieldset className="flex flex-col gap-2">
              <legend className="text-xs font-semibold tracking-wider text-sidebar-label uppercase">
                Passport / Visa Size (300 DPI)
              </legend>
              <div className="flex flex-wrap gap-1.5">
                {PASSPORT_SPECS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSpecId(item.id);
                      setDownloaded(false);
                    }}
                    className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                      specId === item.id
                        ? "border-primary bg-primary-soft text-primary"
                        : "border-sidebar-border text-sidebar-fg hover:border-primary/40 hover:text-sidebar-fg-strong"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="grid gap-3">
              <label className="flex flex-col gap-1.5">
                <div className="flex justify-between text-xs text-sidebar-fg">
                  <span>Zoom</span>
                  <span className="font-mono font-semibold text-sidebar-fg-strong tabular-nums">{zoom}%</span>
                </div>
                <input
                  type="range"
                  min={100}
                  max={250}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="w-full accent-primary"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-xs text-sidebar-fg">
                    <span>Horizontal adjust</span>
                    <span className="font-mono text-sidebar-fg-strong tabular-nums">{panX}%</span>
                  </div>
                  <input
                    type="range"
                    min={-40}
                    max={40}
                    value={panX}
                    onChange={(e) => setPanX(Number(e.target.value))}
                    className="w-full accent-primary"
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-xs text-sidebar-fg">
                    <span>Vertical adjust</span>
                    <span className="font-mono text-sidebar-fg-strong tabular-nums">{panY}%</span>
                  </div>
                  <input
                    type="range"
                    min={-40}
                    max={40}
                    value={panY}
                    onChange={(e) => setPanY(Number(e.target.value))}
                    className="w-full accent-primary"
                  />
                </label>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <OptionGroup<BgPreset>
                label="Background fill"
                value={bgColor}
                onChange={setBgColor}
                options={[
                  { value: "#ffffff", label: "White" },
                  { value: "#dbeafe", label: "Light Blue" },
                  { value: "#f1f5f9", label: "Soft Gray" },
                ]}
              />

              <OptionGroup<ExportLayout>
                label="Download layout"
                value={layout}
                onChange={setLayout}
                options={[
                  { value: "single", label: "Single" },
                  { value: "sheet-4x6", label: "4×6 Sheet" },
                  { value: "sheet-a4", label: "A4 Sheet" },
                ]}
              />
            </div>

            <div className="flex justify-end pt-1">
              <Button size="lg" onClick={() => void handleDownload()}>
                <Download className="size-4" aria-hidden />
                {layout === "single" ? "Download Passport Photo" : "Download Printable Sheet"}
              </Button>
            </div>
          </Panel>
        </div>
      )}

      {error && <Notice tone="danger">{error}</Notice>}
    </div>
  );
}
