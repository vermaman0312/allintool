"use client";

import { useEffect, useState } from "react";
import { Braces, Download, FileCode2, FileText, Plus, RefreshCw, Table, Trash2 } from "lucide-react";
import { downloadBlob } from "../shared/download";
import { CopyButton, toolInputClass } from "../shared/copy-button";
import { Button, Panel, ToolHeader } from "../shared/ui";

export type DataFormat = "json" | "xml" | "yaml" | "tsv";
type FieldType = "id" | "name" | "email" | "uuid" | "number" | "boolean" | "date" | "city" | "word";

interface SchemaField {
  key: string;
  type: FieldType;
}

const NAMES = ["Aman Verma", "Atal Sharma", "Kittu Rao", "Siku Patel", "Maya Lin", "Noah Brooks", "Sofia Kim", "Liam Reed"];
const CITIES = ["Mumbai", "Delhi", "Bengaluru", "London", "Tokyo", "Toronto", "Berlin", "Singapore"];
const WORDS = ["alpha", "beacon", "cobalt", "delta", "ember", "forest", "glacier", "horizon", "nexus", "orbit"];

const FORMAT_META: Record<
  DataFormat,
  { title: string; description: string; ext: string; mime: string; icon: typeof Braces }
> = {
  json: {
    title: "JSON Generator",
    description: "Build realistic JSON arrays from a custom field schema, copy or download.",
    ext: "json",
    mime: "application/json",
    icon: Braces,
  },
  xml: {
    title: "XML Generator",
    description: "Generate structured XML documents from custom fields and row counts.",
    ext: "xml",
    mime: "application/xml",
    icon: FileCode2,
  },
  yaml: {
    title: "YAML Generator",
    description: "Create clean YAML lists and sample configs from a custom schema.",
    ext: "yaml",
    mime: "text/yaml",
    icon: FileText,
  },
  tsv: {
    title: "TSV Generator",
    description: "Generate tab-separated (.tsv) datasets ready for Excel or Google Sheets.",
    ext: "tsv",
    mime: "text/tab-separated-values",
    icon: Table,
  },
};

function randomPick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function makeUuid(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") return globalThis.crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function generateValue(type: FieldType, index: number): string | number | boolean {
  switch (type) {
    case "id":
      return index + 1;
    case "name":
      return randomPick(NAMES);
    case "email": {
      const n = randomPick(NAMES).toLowerCase().replace(/\s+/g, ".");
      return `${n}${index + 1}@example.com`;
    }
    case "uuid":
      return makeUuid();
    case "number":
      return Math.floor(Math.random() * 1000) + 1;
    case "boolean":
      return Math.random() >= 0.5;
    case "date": {
      const d = new Date(Date.now() - Math.floor(Math.random() * 365) * 86_400_000);
      return d.toISOString().slice(0, 10);
    }
    case "city":
      return randomPick(CITIES);
    case "word":
      return randomPick(WORDS);
  }
}

const escapeXml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function safeXmlTag(name: string): string {
  const cleaned = name.replace(/[^A-Za-z0-9_-]/g, "_");
  return /^[A-Za-z_]/.test(cleaned) ? cleaned : `field_${cleaned}`;
}

function formatRecords(rows: Record<string, string | number | boolean>[], fields: SchemaField[], format: DataFormat): string {
  if (format === "json") return JSON.stringify(rows, null, 2);

  if (format === "xml") {
    const body = rows
      .map((row) => {
        const inner = fields
          .map((f) => `    <${safeXmlTag(f.key)}>${escapeXml(String(row[f.key] ?? ""))}</${safeXmlTag(f.key)}>`)
          .join("\n");
        return `  <record>\n${inner}\n  </record>`;
      })
      .join("\n");
    return `<?xml version="1.0" encoding="UTF-8"?>\n<records>\n${body}\n</records>`;
  }

  if (format === "yaml") {
    return rows
      .map((row) =>
        fields
          .map((f, idx) => {
            const v = row[f.key];
            const val = typeof v === "string" ? JSON.stringify(v) : String(v);
            return `${idx === 0 ? "- " : "  "}${f.key}: ${val}`;
          })
          .join("\n"),
      )
      .join("\n");
  }

  // TSV
  const header = fields.map((f) => f.key.replace(/\t|\n/g, " ")).join("\t");
  const lines = rows.map((r) => fields.map((f) => String(r[f.key] ?? "").replace(/\t|\n/g, " ")).join("\t"));
  return [header, ...lines].join("\n");
}

function buildDataset(fields: SchemaField[], count: number, format: DataFormat): string {
  const validFields = fields.filter((f) => f.key.trim() !== "");
  const rows = Array.from({ length: count }, (_, i) => {
    const obj: Record<string, string | number | boolean> = {};
    for (const f of validFields) obj[f.key.trim()] = generateValue(f.type, i);
    return obj;
  });
  return formatRecords(rows, validFields, format);
}

const DEFAULT_FIELDS: SchemaField[] = [
  { key: "id", type: "id" },
  { key: "name", type: "name" },
  { key: "email", type: "email" },
  { key: "city", type: "city" },
];

export function StructuredGeneratorTool({ format }: { format: DataFormat }) {
  const meta = FORMAT_META[format];
  const [fields, setFields] = useState<SchemaField[]>(DEFAULT_FIELDS);
  const [count, setCount] = useState(5);
  const [output, setOutput] = useState("");

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setOutput((prev) => prev || buildDataset(DEFAULT_FIELDS, 5, format));
    });
    return () => cancelAnimationFrame(id);
  }, [format]);

  function regenerate(nextFields = fields, nextCount = count) {
    setOutput(buildDataset(nextFields, Math.min(200, Math.max(1, nextCount)), format));
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={meta.icon}
        tone="generator"
        title={meta.title}
        description={meta.description}
        privacyNote={null}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <Panel className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-sidebar-fg-strong">Schema fields</h3>
            <Button
              size="sm"
              variant="soft"
              onClick={() => {
                const next = [...fields, { key: `field_${fields.length + 1}`, type: "word" as FieldType }];
                setFields(next);
                regenerate(next, count);
              }}
            >
              <Plus className="size-4" aria-hidden />
              Add field
            </Button>
          </div>

          <div className="flex flex-col gap-2">
            {fields.map((f, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  aria-label="Field name"
                  value={f.key}
                  onChange={(e) => {
                    const next = fields.map((item, i) => (i === idx ? { ...item, key: e.target.value } : item));
                    setFields(next);
                  }}
                  className={toolInputClass}
                />
                <select
                  aria-label="Field type"
                  value={f.type}
                  onChange={(e) => {
                    const next = fields.map((item, i) =>
                      i === idx ? { ...item, type: e.target.value as FieldType } : item,
                    );
                    setFields(next);
                    regenerate(next, count);
                  }}
                  className={toolInputClass}
                >
                  <option value="id">ID (1, 2, …)</option>
                  <option value="name">Full Name</option>
                  <option value="email">Email</option>
                  <option value="uuid">UUID</option>
                  <option value="number">Number</option>
                  <option value="boolean">Boolean</option>
                  <option value="date">Date</option>
                  <option value="city">City</option>
                  <option value="word">Word</option>
                </select>
                {fields.length > 1 && (
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label="Remove field"
                    onClick={() => {
                      const next = fields.filter((_, i) => i !== idx);
                      setFields(next);
                      regenerate(next, count);
                    }}
                  >
                    <Trash2 className="size-4 text-danger" aria-hidden />
                  </Button>
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-end gap-3 border-t border-sidebar-border pt-4">
            <label className="flex w-32 flex-col gap-1 text-xs font-medium text-sidebar-fg">
              Rows (1–200)
              <input
                type="number"
                min={1}
                max={200}
                value={count}
                onChange={(e) => setCount(Math.min(200, Math.max(1, Number(e.target.value) || 1)))}
                className={toolInputClass}
              />
            </label>
            <Button onClick={() => regenerate()}>
              <RefreshCw className="size-4" aria-hidden />
              Generate
            </Button>
          </div>
        </Panel>

        <Panel className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-sidebar-fg-strong">
              Output ({meta.ext.toUpperCase()})
            </h3>
            <div className="flex gap-2">
              <CopyButton text={output} />
              <Button
                size="sm"
                variant="primary"
                onClick={() =>
                  downloadBlob(new Blob([output], { type: meta.mime }), `generated.${meta.ext}`)
                }
              >
                <Download className="size-4" aria-hidden />
                Download .{meta.ext}
              </Button>
            </div>
          </div>
          <pre className="scrollbar-themed max-h-[460px] overflow-auto rounded-2xl border border-sidebar-border bg-sidebar-accent/60 p-4 font-mono text-xs text-sidebar-fg-strong">
            {output}
          </pre>
        </Panel>
      </div>
    </div>
  );
}
