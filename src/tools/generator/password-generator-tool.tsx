"use client";

import { useEffect, useState } from "react";
import { KeyRound, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { CopyButton } from "../shared/copy-button";
import { Button, OptionGroup, Panel, ToolHeader } from "../shared/ui";

const WORDS = [
  "amber", "anchor", "atlas", "aurora", "bamboo", "beacon", "breeze", "canyon",
  "cedar", "cipher", "cobalt", "comet", "coral", "crystal", "delta", "desert",
  "eclipse", "emerald", "falcon", "fjord", "forest", "galaxy", "glacier", "harbor",
  "horizon", "indigo", "island", "jasper", "lantern", "meadow", "meteor", "nebula",
  "oasis", "obsidian", "orbit", "pebble", "phoenix", "prism", "quartz", "river",
  "saffron", "saturn", "shadow", "silver", "solar", "summit", "timber", "zephyr",
];

function randInt(max: number): number {
  const buf = new Uint32Array(1);
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    globalThis.crypto.getRandomValues(buf);
    return buf[0] % max;
  }
  return Math.floor(Math.random() * max);
}

function makePassword(opts: {
  mode: "random" | "passphrase";
  length: number;
  words: number;
  upper: boolean;
  lower: boolean;
  digits: boolean;
  symbols: boolean;
  noAmbiguous: boolean;
}): string {
  if (opts.mode === "passphrase") {
    return Array.from({ length: opts.words }, () => WORDS[randInt(WORDS.length)]).join("-");
  }
  let chars = "";
  if (opts.upper) chars += "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  if (opts.lower) chars += "abcdefghijklmnopqrstuvwxyz";
  if (opts.digits) chars += "0123456789";
  if (opts.symbols) chars += "!@#$%^&*-_=+?";
  if (opts.noAmbiguous) chars = chars.replace(/[0O1lI]/g, "");
  if (!chars) return "";
  return Array.from({ length: opts.length }, () => chars[randInt(chars.length)]).join("");
}

function strengthOf(pw: string): { label: string; cls: string } {
  if (pw.length >= 16) return { label: "Very Strong", cls: "bg-success-soft text-success" };
  if (pw.length >= 12) return { label: "Strong", cls: "bg-success-soft text-success" };
  if (pw.length >= 8) return { label: "Moderate", cls: "bg-warn-soft text-warn" };
  return { label: "Weak", cls: "bg-danger-soft text-danger" };
}

export function PasswordGeneratorTool() {
  const [mode, setMode] = useState<"random" | "passphrase">("random");
  const [length, setLength] = useState(16);
  const [words, setWords] = useState(4);
  const [upper, setUpper] = useState(true);
  const [lower, setLower] = useState(true);
  const [digits, setDigits] = useState(true);
  const [symbols, setSymbols] = useState(true);
  const [noAmbiguous, setNoAmbiguous] = useState(true);

  const [password, setPassword] = useState("");

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setPassword((prev) =>
        prev ||
        makePassword({
          mode: "random",
          length: 16,
          words: 4,
          upper: true,
          lower: true,
          digits: true,
          symbols: true,
          noAmbiguous: true,
        }),
      );
    });
    return () => cancelAnimationFrame(id);
  }, []);

  function regenerate(overrides?: Partial<{ mode: "random" | "passphrase"; length: number; words: number }>) {
    setPassword(
      makePassword({
        mode: overrides?.mode ?? mode,
        length: overrides?.length ?? length,
        words: overrides?.words ?? words,
        upper,
        lower,
        digits,
        symbols,
        noAmbiguous,
      }),
    );
  }

  const strength = strengthOf(password);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={KeyRound}
        tone="generator"
        title="Password Generator"
        description="Generate cryptographically random passwords or memorable passphrases locally on your device."
        privacyNote="Private: passwords are generated locally via Web Crypto and never leave your browser."
      />

      <Panel className="flex flex-col gap-5">
        <div className="flex flex-col gap-3 rounded-2xl border border-sidebar-border bg-sidebar-accent/70 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="min-w-0 flex-1 font-mono text-lg font-semibold break-all text-sidebar-fg-strong sm:text-xl">
            {password || "Select a character set"}
          </p>
          <div className="flex shrink-0 items-center gap-2">
            <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", strength.cls)}>
              {strength.label}
            </span>
            <CopyButton text={password} />
            <Button size="sm" onClick={() => regenerate()}>
              <RefreshCw className="size-4" aria-hidden />
              New
            </Button>
          </div>
        </div>

        <OptionGroup
          label="Type"
          value={mode}
          onChange={(m) => {
            setMode(m);
            regenerate({ mode: m });
          }}
          options={[
            { value: "random", label: "Random Characters" },
            { value: "passphrase", label: "Word Passphrase" },
          ]}
        />

        {mode === "random" ? (
          <>
            <label className="flex flex-col gap-2 text-sm font-medium text-sidebar-fg-strong">
              Length: <span className="font-mono text-primary">{length}</span>
              <input
                type="range"
                min={6}
                max={64}
                value={length}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setLength(next);
                  regenerate({ length: next });
                }}
                className="accent-primary"
              />
            </label>
            <div className="flex flex-wrap gap-4 text-sm text-sidebar-fg-strong">
              {[
                { label: "Uppercase", checked: upper, set: setUpper },
                { label: "Lowercase", checked: lower, set: setLower },
                { label: "Numbers", checked: digits, set: setDigits },
                { label: "Symbols", checked: symbols, set: setSymbols },
                { label: "Avoid 0, O, 1, l, I", checked: noAmbiguous, set: setNoAmbiguous },
              ].map((o) => (
                <label key={o.label} className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={o.checked}
                    onChange={(e) => o.set(e.target.checked)}
                    className="size-4 accent-primary"
                  />
                  {o.label}
                </label>
              ))}
            </div>
          </>
        ) : (
          <label className="flex flex-col gap-2 text-sm font-medium text-sidebar-fg-strong">
            Words: <span className="font-mono text-primary">{words}</span>
            <input
              type="range"
              min={3}
              max={8}
              value={words}
              onChange={(e) => {
                const next = Number(e.target.value);
                setWords(next);
                regenerate({ words: next });
              }}
              className="accent-primary"
            />
          </label>
        )}
      </Panel>
    </div>
  );
}
