"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Crop,
  Download,
  FlipHorizontal2,
  FlipVertical2,
  Image as ImageIcon,
  RotateCcw,
  RotateCw,
  Trash2,
} from "lucide-react";
import { downloadBlob } from "../shared/download";
import { Dropzone } from "../shared/dropzone";
import { baseName, errorMessage, formatBytes, IMAGE_ACCEPT, isImageFile } from "../shared/files";
import { Button, Notice, OptionGroup, Panel, Steps, ToolHeader } from "../shared/ui";

const STEPS = ["Upload", "Edit", "Download"];

type OutputFormat = "image/png" | "image/jpeg" | "image/webp";
type AspectPreset = "free" | "1:1" | "4:3" | "16:9" | "3:2";

const PRESET_RATIOS: Record<AspectPreset, number | null> = {
  free: null,
  "1:1": 1,
  "4:3": 4 / 3,
  "16:9": 16 / 9,
  "3:2": 3 / 2,
};

function renderTransformedCanvas(
  img: HTMLImageElement,
  angleDeg: number,
  flipH: boolean,
  flipV: boolean,
): HTMLCanvasElement {
  const rad = (angleDeg * Math.PI) / 180;
  const sin = Math.abs(Math.sin(rad));
  const cos = Math.abs(Math.cos(rad));
  const w = Math.max(1, Math.round(img.naturalWidth * cos + img.naturalHeight * sin));
  const h = Math.max(1, Math.round(img.naturalWidth * sin + img.naturalHeight * cos));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  ctx.translate(w / 2, h / 2);
  ctx.rotate(rad);
  ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  return canvas;
}

export function CropRotateImageTool() {
  const [file, setFile] = useState<File | null>(null);
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [rotation90, setRotation90] = useState(0); // multiples of 90
  const [fineAngle, setFineAngle] = useState(0); // -45..45
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [aspect, setAspect] = useState<AspectPreset>("free");

  // Crop region in percentages (0..100) of the transformed canvas
  const [cropX, setCropX] = useState(0);
  const [cropY, setCropY] = useState(0);
  const [cropW, setCropW] = useState(100);
  const [cropH, setCropH] = useState(100);

  const [format, setFormat] = useState<OutputFormat>("image/png");
  const [quality, setQuality] = useState(90);
  const [downloaded, setDownloaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  const totalAngle = rotation90 + fineAngle;

  const transformedSize = useMemo(() => {
    if (!imgEl) return { w: 0, h: 0 };
    const rad = (totalAngle * Math.PI) / 180;
    const sin = Math.abs(Math.sin(rad));
    const cos = Math.abs(Math.cos(rad));
    return {
      w: Math.max(1, Math.round(imgEl.naturalWidth * cos + imgEl.naturalHeight * sin)),
      h: Math.max(1, Math.round(imgEl.naturalWidth * sin + imgEl.naturalHeight * cos)),
    };
  }, [imgEl, totalAngle]);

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
      setRotation90(0);
      setFineAngle(0);
      setFlipH(false);
      setFlipV(false);
      setAspect("free");
      setCropX(0);
      setCropY(0);
      setCropW(100);
      setCropH(100);
      setDownloaded(false);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setError("Could not decode this image file.");
    };
    img.src = url;
  };

  // Apply aspect ratio constraint when preset or transformed size changes
  const applyAspect = (preset: AspectPreset) => {
    setAspect(preset);
    const ratio = PRESET_RATIOS[preset];
    if (!ratio || !transformedSize.w || !transformedSize.h) return;

    const currentPxW = (cropW / 100) * transformedSize.w;
    let targetPxH = currentPxW / ratio;
    let nextW = cropW;
    let nextH = (targetPxH / transformedSize.h) * 100;

    if (nextH > 100) {
      nextH = 100;
      targetPxH = transformedSize.h;
      nextW = Math.min(100, ((targetPxH * ratio) / transformedSize.w) * 100);
    }

    const clampedW = Math.max(5, Math.min(100, Number(nextW.toFixed(1))));
    const clampedH = Math.max(5, Math.min(100, Number(nextH.toFixed(1))));
    setCropW(clampedW);
    setCropH(clampedH);
    setCropX((x) => Math.min(x, 100 - clampedW));
    setCropY((y) => Math.min(y, 100 - clampedH));
  };

  // Draw preview canvas with shaded area outside crop rectangle
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !imgEl) return;

    const full = renderTransformedCanvas(imgEl, totalAngle, flipH, flipV);
    const maxPreview = 640;
    const scale = Math.min(1, maxPreview / Math.max(full.width, full.height));
    canvas.width = Math.max(1, Math.round(full.width * scale));
    canvas.height = Math.max(1, Math.round(full.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(full, 0, 0, canvas.width, canvas.height);

    const rx = (cropX / 100) * canvas.width;
    const ry = (cropY / 100) * canvas.height;
    const rw = (cropW / 100) * canvas.width;
    const rh = (cropH / 100) * canvas.height;

    ctx.fillStyle = "rgba(15, 23, 42, 0.55)";
    ctx.fillRect(0, 0, canvas.width, ry);
    ctx.fillRect(0, ry + rh, canvas.width, canvas.height - (ry + rh));
    ctx.fillRect(0, ry, rx, rh);
    ctx.fillRect(rx + rw, ry, canvas.width - (rx + rw), rh);

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.strokeRect(rx + 1, ry + 1, Math.max(0, rw - 2), Math.max(0, rh - 2));
  }, [imgEl, totalAngle, flipH, flipV, cropX, cropY, cropW, cropH]);

  const outPixels = {
    w: Math.max(1, Math.round((cropW / 100) * transformedSize.w)),
    h: Math.max(1, Math.round((cropH / 100) * transformedSize.h)),
  };

  const handleDownload = async () => {
    if (!imgEl || !file) return;
    setError(null);
    try {
      const full = renderTransformedCanvas(imgEl, totalAngle, flipH, flipV);
      const sx = Math.round((cropX / 100) * full.width);
      const sy = Math.round((cropY / 100) * full.height);
      const sw = Math.max(1, Math.round((cropW / 100) * full.width));
      const sh = Math.max(1, Math.round((cropH / 100) * full.height));

      const out = document.createElement("canvas");
      out.width = sw;
      out.height = sh;
      const ctx = out.getContext("2d");
      if (!ctx) throw new Error("Canvas context unavailable.");
      if (format === "image/jpeg") {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, sw, sh);
      }
      ctx.drawImage(full, sx, sy, sw, sh, 0, 0, sw, sh);

      const blob = await new Promise<Blob>((resolve, reject) => {
        out.toBlob(
          (b) => (b ? resolve(b) : reject(new Error("Could not encode cropped image."))),
          format,
          format === "image/png" ? undefined : quality / 100,
        );
      });
      const ext = format === "image/png" ? "png" : format === "image/webp" ? "webp" : "jpg";
      downloadBlob(blob, `${baseName(file.name)}-edited.${ext}`);
      setDownloaded(true);
    } catch (err) {
      setError(errorMessage(err, "Failed to export image."));
    }
  };

  const resetAll = () => {
    setRotation90(0);
    setFineAngle(0);
    setFlipH(false);
    setFlipV(false);
    setAspect("free");
    setCropX(0);
    setCropY(0);
    setCropW(100);
    setCropH(100);
    setDownloaded(false);
  };

  const step = !file || !imgEl ? 0 : downloaded ? 2 : 1;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={Crop}
        tone="image"
        title="Crop & Rotate Image"
        description="Rotate, straighten, flip, and crop images to custom sizes or aspect ratios right in your browser."
      >
        <Steps steps={STEPS} current={step} />
      </ToolHeader>

      {!file || !imgEl ? (
        <Dropzone
          accept={IMAGE_ACCEPT}
          multiple={false}
          icon={ImageIcon}
          buttonLabel="Choose image"
          validate={(f) => (isImageFile(f) ? null : "Please select a PNG, JPG, WebP, or GIF image.")}
          onFiles={handleFile}
          title="Drop an image here to crop or rotate"
          hint="Supports PNG, JPEG, WebP, GIF, BMP, and AVIF."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          <Panel className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-sidebar-fg">
                <span className="font-semibold text-sidebar-fg-strong">{file.name}</span> · {formatBytes(file.size)} · Output:{" "}
                <strong className="text-sidebar-fg-strong">
                  {outPixels.w} × {outPixels.h}px
                </strong>
              </div>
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
                Change image
              </Button>
            </div>

            <div className="flex min-h-[280px] items-center justify-center overflow-hidden rounded-2xl border border-sidebar-border bg-sidebar-accent/50 p-3">
              <canvas ref={previewCanvasRef} className="max-h-[420px] max-w-full rounded-xl shadow-sm" />
            </div>
          </Panel>

          <Panel className="flex flex-col gap-5">
            <fieldset className="flex flex-col gap-2.5">
              <legend className="text-xs font-semibold tracking-wider text-sidebar-label uppercase">
                Rotate &amp; flip
              </legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Button variant="outline" size="sm" onClick={() => setRotation90((r) => (r - 90 + 360) % 360)}>
                  <RotateCcw className="size-4" aria-hidden />
                  -90°
                </Button>
                <Button variant="outline" size="sm" onClick={() => setRotation90((r) => (r + 90) % 360)}>
                  <RotateCw className="size-4" aria-hidden />
                  +90°
                </Button>
                <Button variant={flipH ? "soft" : "outline"} size="sm" onClick={() => setFlipH((v) => !v)}>
                  <FlipHorizontal2 className="size-4" aria-hidden />
                  Flip H
                </Button>
                <Button variant={flipV ? "soft" : "outline"} size="sm" onClick={() => setFlipV((v) => !v)}>
                  <FlipVertical2 className="size-4" aria-hidden />
                  Flip V
                </Button>
              </div>
              <label className="flex flex-col gap-1.5 pt-1">
                <div className="flex justify-between text-xs text-sidebar-fg">
                  <span>Straighten angle</span>
                  <span className="font-mono font-semibold text-sidebar-fg-strong tabular-nums">{fineAngle}°</span>
                </div>
                <input
                  type="range"
                  min={-45}
                  max={45}
                  value={fineAngle}
                  onChange={(e) => setFineAngle(Number(e.target.value))}
                  className="w-full accent-primary"
                />
              </label>
            </fieldset>

            <OptionGroup<AspectPreset>
              label="Crop aspect ratio"
              value={aspect}
              onChange={applyAspect}
              options={[
                { value: "free", label: "Free" },
                { value: "1:1", label: "1:1" },
                { value: "4:3", label: "4:3" },
                { value: "16:9", label: "16:9" },
                { value: "3:2", label: "3:2" },
              ]}
            />

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5">
                <div className="flex justify-between text-xs text-sidebar-fg">
                  <span>Left ({cropX}%)</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, 100 - cropW)}
                  value={cropX}
                  onChange={(e) => setCropX(Number(e.target.value))}
                  className="w-full accent-primary"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <div className="flex justify-between text-xs text-sidebar-fg">
                  <span>Top ({cropY}%)</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, 100 - cropH)}
                  value={cropY}
                  onChange={(e) => setCropY(Number(e.target.value))}
                  className="w-full accent-primary"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <div className="flex justify-between text-xs text-sidebar-fg">
                  <span>Width ({cropW}%)</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={100 - cropX}
                  value={cropW}
                  onChange={(e) => {
                    const nextW = Number(e.target.value);
                    setCropW(nextW);
                    const ratio = PRESET_RATIOS[aspect];
                    if (ratio && transformedSize.w && transformedSize.h) {
                      const nextH = (((nextW / 100) * transformedSize.w) / ratio / transformedSize.h) * 100;
                      setCropH(Math.max(5, Math.min(100 - cropY, Math.round(nextH))));
                    }
                  }}
                  className="w-full accent-primary"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <div className="flex justify-between text-xs text-sidebar-fg">
                  <span>Height ({cropH}%)</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={100 - cropY}
                  value={cropH}
                  onChange={(e) => {
                    const nextH = Number(e.target.value);
                    setCropH(nextH);
                    const ratio = PRESET_RATIOS[aspect];
                    if (ratio && transformedSize.w && transformedSize.h) {
                      const nextW = (((nextH / 100) * transformedSize.h) * ratio / transformedSize.w) * 100;
                      setCropW(Math.max(5, Math.min(100 - cropX, Math.round(nextW))));
                    }
                  }}
                  className="w-full accent-primary"
                />
              </label>
            </div>

            <OptionGroup<OutputFormat>
              label="Output format"
              value={format}
              onChange={setFormat}
              options={[
                { value: "image/png", label: "PNG" },
                { value: "image/jpeg", label: "JPEG" },
                { value: "image/webp", label: "WebP" },
              ]}
            />

            {format !== "image/png" && (
              <label className="flex flex-col gap-1.5">
                <div className="flex justify-between text-xs text-sidebar-fg">
                  <span>Quality</span>
                  <span className="font-mono font-semibold text-sidebar-fg-strong tabular-nums">{quality}%</span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={100}
                  value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}
                  className="w-full accent-primary"
                />
              </label>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <Button variant="ghost" size="sm" onClick={resetAll}>
                Reset adjustments
              </Button>
              <Button variant="primary" size="lg" onClick={handleDownload}>
                <Download className="size-4" aria-hidden />
                Download Image
              </Button>
            </div>
          </Panel>
        </div>
      )}

      {error && <Notice tone="danger">{error}</Notice>}
    </div>
  );
}
