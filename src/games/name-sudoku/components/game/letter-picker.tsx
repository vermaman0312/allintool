"use client";

import { useState } from "react";
import { Dialog } from "radix-ui";
import { Shuffle, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { ALPHABET } from "../../shared/constants";
import { Button } from "../common/ui";

/**
 * Host picks the round's letter (manual mode), or lets the server pick one.
 * `onPick(undefined)` = random.
 */
export function LetterPickerDialog({
  open,
  onOpenChange,
  used,
  title,
  onPick,
  busy,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  used: string[];
  title: string;
  onPick: (letter: string | undefined) => void;
  busy?: boolean;
}) {
  const [letter, setLetter] = useState<string | null>(null);
  const selectedLetter = letter && !used.includes(letter) ? letter : null;

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) setLetter(null);
        onOpenChange(nextOpen);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 scrollbar-themed overflow-y-auto rounded-2xl border border-sidebar-border bg-sidebar p-5 font-sans shadow-2xl sm:p-6 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95">
          <div className="mb-1 flex items-start justify-between gap-3">
            <Dialog.Title className="text-lg font-semibold text-sidebar-fg-strong">{title}</Dialog.Title>
            <Dialog.Close
              aria-label="Close"
              className="-mt-1 -mr-1 rounded-md p-1.5 text-sidebar-fg hover:bg-sidebar-accent"
            >
              <X className="size-4" aria-hidden />
            </Dialog.Close>
          </div>
          <Dialog.Description className="mb-4 text-sm text-sidebar-fg">
            Choose the letter every answer must start with. Letters already played are greyed out.
          </Dialog.Description>

          <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-7 sm:gap-2" role="radiogroup" aria-label="Letter">
            {ALPHABET.map((l) => {
              const isUsed = used.includes(l);
              const selected = selectedLetter === l;
              return (
                <button
                  key={l}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={isUsed}
                  onClick={() => setLetter(l)}
                  className={cn(
                    "aspect-square rounded-xl text-lg font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                    selected
                      ? "bg-primary text-primary-fg shadow-md shadow-primary/30"
                      : "bg-sidebar-accent text-sidebar-fg-strong hover:bg-primary-soft hover:text-primary",
                    isUsed && "line-through opacity-35",
                  )}
                >
                  {l}
                </button>
              );
            })}
          </div>

          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="soft" onClick={() => onPick(undefined)} loading={busy}>
              {!busy && <Shuffle className="size-4" aria-hidden />}
              {busy ? "Starting…" : "Random letter"}
            </Button>
            <Button onClick={() => selectedLetter && onPick(selectedLetter)} disabled={!selectedLetter} loading={busy}>
              {busy ? "Starting…" : `Start with ${selectedLetter ?? "…"}`}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
