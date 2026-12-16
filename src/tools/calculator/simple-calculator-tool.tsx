"use client";

import { useCallback, useEffect, useState } from "react";
import { Calculator, Delete, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { CopyButton } from "../shared/copy-button";
import { Button, Panel, ToolHeader } from "../shared/ui";

/** Safe recursive-descent parser for +, -, *, /, %, and parentheses (no eval). */
function evaluateExpression(raw: string): number {
  const expr = raw.replace(/×/g, "*").replace(/÷/g, "/").replace(/\s+/g, "");
  if (!expr) throw new Error("Empty expression");
  let pos = 0;

  function parseExpression(): number {
    let val = parseTerm();
    while (pos < expr.length && (expr[pos] === "+" || expr[pos] === "-")) {
      const op = expr[pos++];
      const right = parseTerm();
      val = op === "+" ? val + right : val - right;
    }
    return val;
  }

  function parseTerm(): number {
    let val = parseFactor();
    while (pos < expr.length && (expr[pos] === "*" || expr[pos] === "/" || expr[pos] === "%")) {
      const op = expr[pos++];
      const right = parseFactor();
      if (op === "*") val *= right;
      else if (op === "/") {
        if (right === 0) throw new Error("Division by zero");
        val /= right;
      } else {
        if (right === 0) throw new Error("Division by zero");
        val %= right;
      }
    }
    return val;
  }

  function parseFactor(): number {
    if (expr[pos] === "+") {
      pos++;
      return parseFactor();
    }
    if (expr[pos] === "-") {
      pos++;
      return -parseFactor();
    }
    if (expr[pos] === "(") {
      pos++;
      const val = parseExpression();
      if (expr[pos] !== ")") throw new Error("Unclosed parenthesis");
      pos++;
      return val;
    }
    const start = pos;
    let dots = 0;
    while (pos < expr.length && (/\d/.test(expr[pos]) || expr[pos] === ".")) {
      if (expr[pos] === ".") dots++;
      if (dots > 1) throw new Error("Invalid number");
      pos++;
    }
    if (start === pos) throw new Error("Unexpected token");
    const num = Number(expr.slice(start, pos));
    if (!Number.isFinite(num)) throw new Error("Invalid number");
    return num;
  }

  const result = parseExpression();
  if (pos !== expr.length || !Number.isFinite(result)) throw new Error("Invalid expression");
  return Math.round(result * 1e10) / 1e10;
}

const KEYS: { label: string; value: string; kind: "num" | "op" | "fn" | "eq" }[] = [
  { label: "C", value: "clear", kind: "fn" },
  { label: "(", value: "(", kind: "fn" },
  { label: ")", value: ")", kind: "fn" },
  { label: "÷", value: "÷", kind: "op" },
  { label: "7", value: "7", kind: "num" },
  { label: "8", value: "8", kind: "num" },
  { label: "9", value: "9", kind: "num" },
  { label: "×", value: "×", kind: "op" },
  { label: "4", value: "4", kind: "num" },
  { label: "5", value: "5", kind: "num" },
  { label: "6", value: "6", kind: "num" },
  { label: "-", value: "-", kind: "op" },
  { label: "1", value: "1", kind: "num" },
  { label: "2", value: "2", kind: "num" },
  { label: "3", value: "3", kind: "num" },
  { label: "+", value: "+", kind: "op" },
  { label: "%", value: "%", kind: "fn" },
  { label: "0", value: "0", kind: "num" },
  { label: ".", value: ".", kind: "num" },
  { label: "=", value: "=", kind: "eq" },
];

export function SimpleCalculatorTool() {
  const [expr, setExpr] = useState("");
  const [result, setResult] = useState("0");
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<{ expr: string; result: string }[]>([]);

  const compute = useCallback(() => {
    if (!expr.trim()) return;
    try {
      const value = evaluateExpression(expr);
      const formatted = String(value);
      setResult(formatted);
      setError(null);
      setHistory((prev) => [{ expr, result: formatted }, ...prev].slice(0, 12));
      setExpr(formatted);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid expression");
    }
  }, [expr]);

  const press = useCallback(
    (val: string) => {
      setError(null);
      if (val === "clear") {
        setExpr("");
        setResult("0");
        return;
      }
      if (val === "backspace") {
        setExpr((e) => e.slice(0, -1));
        return;
      }
      if (val === "=") {
        compute();
        return;
      }
      setExpr((e) => e + val);
    },
    [compute],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (/^[0-9.+\-()%]$/.test(e.key)) {
        e.preventDefault();
        press(e.key);
      } else if (e.key === "*") {
        e.preventDefault();
        press("×");
      } else if (e.key === "/") {
        e.preventDefault();
        press("÷");
      } else if (e.key === "Enter" || e.key === "=") {
        e.preventDefault();
        press("=");
      } else if (e.key === "Backspace") {
        e.preventDefault();
        press("backspace");
      } else if (e.key === "Escape") {
        e.preventDefault();
        press("clear");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [press]);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={Calculator}
        tone="calculator"
        title="Simple Calculator"
        description="Fast arithmetic calculator with parentheses, percentages, keyboard input, and calculation history."
        privacyNote={null}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
        <Panel className="flex flex-col gap-4">
          <div className="rounded-2xl border border-sidebar-border bg-sidebar-accent/70 p-4 text-right">
            <p className="min-h-6 truncate font-mono text-sm text-sidebar-fg">{expr || "0"}</p>
            <p className="mt-1 truncate font-mono text-3xl font-semibold text-sidebar-fg-strong tabular-nums sm:text-4xl">
              {error ?? result}
            </p>
            {error && <p className="mt-1 text-xs text-danger">{error}</p>}
          </div>

          <div className="flex items-center justify-between gap-2">
            <CopyButton text={result} label="Copy result" />
            <Button size="sm" variant="ghost" onClick={() => press("backspace")} disabled={!expr}>
              <Delete className="size-4" aria-hidden />
              Backspace
            </Button>
          </div>

          <div className="grid grid-cols-4 gap-2.5">
            {KEYS.map((k) => (
              <button
                key={k.label}
                type="button"
                onClick={() => press(k.value)}
                className={cn(
                  "flex h-14 items-center justify-center rounded-2xl text-lg font-semibold transition-transform active:scale-95",
                  k.kind === "num" && "bg-sidebar-accent text-sidebar-fg-strong hover:bg-sidebar-border",
                  k.kind === "fn" && "bg-sidebar-accent/60 text-sidebar-fg hover:bg-sidebar-accent",
                  k.kind === "op" && "bg-primary-soft text-primary hover:bg-primary/20",
                  k.kind === "eq" && "bg-primary text-primary-fg shadow-md shadow-primary/25 hover:opacity-90",
                )}
              >
                {k.label}
              </button>
            ))}
          </div>
        </Panel>

        <Panel className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-sidebar-fg-strong">History</h3>
            {history.length > 0 && (
              <Button size="sm" variant="ghost" onClick={() => setHistory([])}>
                <Trash2 className="size-4" aria-hidden />
                Clear
              </Button>
            )}
          </div>
          {history.length === 0 ? (
            <p className="py-8 text-center text-sm text-sidebar-fg">Calculations you run will appear here.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-sidebar-border">
              {history.map((item, idx) => (
                <li key={`${item.expr}-${idx}`} className="py-2.5 first:pt-0 last:pb-0">
                  <button
                    type="button"
                    onClick={() => {
                      setExpr(item.expr);
                      setResult(item.result);
                    }}
                    className="w-full text-right transition-colors hover:text-primary"
                  >
                    <span className="block truncate font-mono text-xs text-sidebar-fg">{item.expr} =</span>
                    <span className="block truncate font-mono text-base font-semibold text-sidebar-fg-strong">
                      {item.result}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
