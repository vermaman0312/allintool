"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "./ui";

export const toolInputClass =
  "h-11 w-full rounded-xl border border-sidebar-border bg-sidebar px-3.5 text-sm text-sidebar-fg-strong outline-none transition-colors placeholder:text-sidebar-label focus:border-primary focus:ring-4 focus:ring-primary/15 disabled:opacity-60";

export function CopyButton({
  text,
  label = "Copy",
  size = "sm",
  variant = "soft",
}: {
  text: string;
  label?: string;
  size?: "sm" | "md" | "lg";
  variant?: "primary" | "outline" | "ghost" | "danger" | "soft";
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const el = document.createElement("textarea");
      el.value = text;
      el.style.position = "fixed";
      el.style.opacity = "0";
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      el.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  return (
    <Button size={size} variant={variant} onClick={() => void handleCopy()} disabled={!text}>
      {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
      {copied ? "Copied" : label}
    </Button>
  );
}
