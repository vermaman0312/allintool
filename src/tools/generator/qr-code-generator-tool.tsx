"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download, QrCode } from "lucide-react";
import { downloadBlob } from "../shared/download";
import { toolInputClass } from "../shared/copy-button";
import { Button, OptionGroup, Panel, ToolHeader } from "../shared/ui";

type ErrorLevel = "L" | "M" | "Q" | "H";

export function QrCodeGeneratorTool() {
  const [text, setText] = useState("https://vermatools.vercel.app");
  const [level, setLevel] = useState<ErrorLevel>("M");
  const [dark, setDark] = useState("#0f1324");
  const [light, setLight] = useState("#ffffff");
  const [size, setSize] = useState(320);
  const [dataUrl, setDataUrl] = useState<string>("");
  const [svg, setSvg] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    const value = text.trim() || " ";
    void Promise.all([
      QRCode.toDataURL(value, {
        width: size,
        margin: 2,
        errorCorrectionLevel: level,
        color: { dark, light },
      }),
      QRCode.toString(value, {
        type: "svg",
        margin: 2,
        errorCorrectionLevel: level,
        color: { dark, light },
      }),
    ])
      .then(([pngUrl, svgText]) => {
        if (cancelled) return;
        setDataUrl(pngUrl);
        setSvg(svgText);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [text, level, dark, light, size]);

  async function downloadPng() {
    if (!dataUrl) return;
    const res = await fetch(dataUrl);
    downloadBlob(await res.blob(), "qrcode.png");
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={QrCode}
        tone="generator"
        title="QR Code Generator"
        description="Generate crisp, scannable QR codes for links, text, or contact info and export as PNG or SVG."
        privacyNote={null}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <Panel className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5 text-sm font-medium text-sidebar-fg-strong">
            Text or URL
            <textarea
              rows={3}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Enter any URL or text…"
              className={`${toolInputClass} h-auto py-2.5`}
            />
          </label>

          <OptionGroup
            label="Error correction"
            value={level}
            onChange={setLevel}
            options={[
              { value: "L", label: "Low (7%)" },
              { value: "M", label: "Medium (15%)" },
              { value: "Q", label: "Quartile (25%)" },
              { value: "H", label: "High (30%)" },
            ]}
          />

          <div className="grid grid-cols-3 gap-3">
            <label className="flex flex-col gap-1 text-xs font-medium text-sidebar-fg">
              Foreground
              <input
                type="color"
                value={dark}
                onChange={(e) => setDark(e.target.value)}
                className="h-10 w-full cursor-pointer rounded-xl border border-sidebar-border bg-sidebar p-1"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-sidebar-fg">
              Background
              <input
                type="color"
                value={light}
                onChange={(e) => setLight(e.target.value)}
                className="h-10 w-full cursor-pointer rounded-xl border border-sidebar-border bg-sidebar p-1"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-sidebar-fg">
              PNG Size (px)
              <select value={size} onChange={(e) => setSize(Number(e.target.value))} className={toolInputClass}>
                {[256, 320, 512, 1024].map((s) => (
                  <option key={s} value={s}>
                    {s}×{s}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </Panel>

        <Panel className="flex flex-col items-center justify-center gap-4">
          {dataUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={dataUrl}
              alt="Generated QR code"
              className="size-56 rounded-2xl border border-sidebar-border bg-white p-2 shadow-sm"
            />
          )}
          <div className="flex flex-wrap justify-center gap-2">
            <Button onClick={() => void downloadPng()} disabled={!dataUrl}>
              <Download className="size-4" aria-hidden />
              Download PNG
            </Button>
            <Button
              variant="outline"
              onClick={() => downloadBlob(new Blob([svg], { type: "image/svg+xml" }), "qrcode.svg")}
              disabled={!svg}
            >
              <Download className="size-4" aria-hidden />
              Download SVG
            </Button>
          </div>
        </Panel>
      </div>
    </div>
  );
}
