"use client";

import { useEffect, useState } from "react";
import { Download, RefreshCw, Type } from "lucide-react";
import { downloadBlob } from "../shared/download";
import { CopyButton, toolInputClass } from "../shared/copy-button";
import { Button, Panel, ToolHeader } from "../shared/ui";

const CHARSETS = {
  upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  lower: "abcdefghijklmnopqrstuvwxyz",
  digits: "0123456789",
  symbols: "!@#$%^&*-_+=",
  hex: "0123456789abcdef",
};

function randomString(length: number, alphabet: string): string {
  if (!alphabet) return "";
  const bytes = new Uint32Array(length);
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) bytes[i] = Math.floor(Math.random() * 0xffffffff);
  }
  let out = "";
  for (let i = 0; i < length; i++) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

function buildStrings(opts: {
  length: number;
  count: number;
  prefix: string;
  useUpper: boolean;
  useLower: boolean;
  useDigits: boolean;
  useSymbols: boolean;
  hexOnly: boolean;
}): string[] {
  const alphabet = opts.hexOnly
    ? CHARSETS.hex
    : `${opts.useUpper ? CHARSETS.upper : ""}${opts.useLower ? CHARSETS.lower : ""}${opts.useDigits ? CHARSETS.digits : ""}${opts.useSymbols ? CHARSETS.symbols : ""}`;
  if (!alphabet) return [];
  return Array.from({ length: opts.count }, () => `${opts.prefix}${randomString(opts.length, alphabet)}`);
}

export function StringGeneratorTool() {
  const [length, setLength] = useState(16);
  const [count, setCount] = useState(5);
  const [prefix, setPrefix] = useState("");
  const [useUpper, setUseUpper] = useState(true);
  const [useLower, setUseLower] = useState(true);
  const [useDigits, setUseDigits] = useState(true);
  const [useSymbols, setUseSymbols] = useState(false);
  const [hexOnly, setHexOnly] = useState(false);

  const [lines, setLines] = useState<string[]>([]);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setLines((prev) =>
        prev.length
          ? prev
          : buildStrings({
              length: 16,
              count: 5,
              prefix: "",
              useUpper: true,
              useLower: true,
              useDigits: true,
              useSymbols: false,
              hexOnly: false,
            }),
      );
    });
    return () => cancelAnimationFrame(id);
  }, []);

  function generate() {
    setLines(
      buildStrings({
        length: Math.min(256, Math.max(1, length)),
        count: Math.min(200, Math.max(1, count)),
        prefix,
        useUpper,
        useLower,
        useDigits,
        useSymbols,
        hexOnly,
      }),
    );
  }

  const output = lines.join("\n");

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={Type}
        tone="generator"
        title="String Generator"
        description="Generate random strings, IDs, hex tokens, and prefixed keys locally."
        privacyNote={null}
      />

      <Panel className="flex flex-col gap-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="flex flex-col gap-1.5 text-sm font-medium text-sidebar-fg-strong">
            Length
            <input
              type="number"
              min={1}
              max={256}
              value={length}
              onChange={(e) => setLength(Math.min(256, Math.max(1, Number(e.target.value) || 1)))}
              className={toolInputClass}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-sidebar-fg-strong">
            Count (1–200)
            <input
              type="number"
              min={1}
              max={200}
              value={count}
              onChange={(e) => setCount(Math.min(200, Math.max(1, Number(e.target.value) || 1)))}
              className={toolInputClass}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-sidebar-fg-strong">
            Optional prefix
            <input
              value={prefix}
              placeholder="e.g. usr_"
              onChange={(e) => setPrefix(e.target.value)}
              className={toolInputClass}
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-4 text-sm text-sidebar-fg-strong">
          {[
            { label: "Uppercase (A-Z)", checked: useUpper, set: setUseUpper, disabled: hexOnly },
            { label: "Lowercase (a-z)", checked: useLower, set: setUseLower, disabled: hexOnly },
            { label: "Digits (0-9)", checked: useDigits, set: setUseDigits, disabled: hexOnly },
            { label: "Symbols (!@#…)", checked: useSymbols, set: setUseSymbols, disabled: hexOnly },
            { label: "Hex only (0-9a-f)", checked: hexOnly, set: setHexOnly, disabled: false },
          ].map((item) => (
            <label key={item.label} className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={item.checked}
                disabled={item.disabled}
                onChange={(e) => item.set(e.target.checked)}
                className="size-4 accent-primary"
              />
              {item.label}
            </label>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={generate}>
            <RefreshCw className="size-4" aria-hidden />
            Generate Strings
          </Button>
          <CopyButton text={output} label="Copy all" size="md" />
          <Button
            variant="outline"
            onClick={() => downloadBlob(new Blob([output], { type: "text/plain" }), "strings.txt")}
            disabled={!output}
          >
            <Download className="size-4" aria-hidden />
            Download .txt
          </Button>
        </div>
      </Panel>

      <Panel>
        <pre className="scrollbar-themed max-h-96 overflow-auto rounded-2xl border border-sidebar-border bg-sidebar-accent/60 p-4 font-mono text-sm text-sidebar-fg-strong">
          {output || "Select at least one character set."}
        </pre>
      </Panel>
    </div>
  );
}
