"use client";

import { useEffect, useState } from "react";
import { Dialog } from "radix-ui";
import { ArrowRight, Hand } from "lucide-react";
import { appName } from "@/lib/nav-data";
import { cleanUserName, initialsOf, saveUserName, USER_NAME_MAX } from "@/lib/user-name";
import { cn } from "@/lib/utils";

/**
 * Asks for the visitor's name.
 * - First visit (nothing saved): opens by itself and can't be dismissed until
 *   a name is entered.
 * - Later: opens from "Edit name" in the sidebar, and can be cancelled.
 */
export function NamePrompt({
  name,
  editing,
  onClose,
}: {
  /** Saved name, `""` if none, `undefined` while storage hasn't been read. */
  name: string | undefined;
  editing: boolean;
  onClose: () => void;
}) {
  // Wait until the page has finished hydrating before opening: a modal marks
  // the rest of the page `aria-hidden`, which React would flag as a mismatch
  // if it happened while the server HTML is still being hydrated.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(() => setReady(true), { timeout: 1500 });
      return () => window.cancelIdleCallback(id);
    }
    const t = window.setTimeout(() => setReady(true), 300);
    return () => window.clearTimeout(t);
  }, []);

  const required = ready && name === "";
  const open = required || (editing && name !== undefined);

  const keepOpen = (e: Event) => {
    if (required) e.preventDefault();
  };

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && !required && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-black/45 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
        <Dialog.Content
          onEscapeKeyDown={keepOpen}
          onPointerDownOutside={keepOpen}
          onInteractOutside={keepOpen}
          className="fixed top-1/2 left-1/2 z-[60] max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl border border-sidebar-border bg-sidebar font-sans shadow-2xl outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95"
        >
          {/* Mounted only while open, so the field starts from the saved name. */}
          <NameForm initial={name ?? ""} firstVisit={required} onDone={onClose} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function NameForm({
  initial,
  firstVisit,
  onDone,
}: {
  initial: string;
  firstVisit: boolean;
  onDone: () => void;
}) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState("");
  const preview = cleanUserName(value);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!preview) {
      setError("Please enter your name.");
      return;
    }
    saveUserName(preview);
    onDone();
  };

  return (
    <form onSubmit={submit} noValidate>
      {/* Header with a soft brand wash */}
      <div className="relative overflow-hidden bg-app-canvas px-6 pt-8 pb-6 text-center">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-16 left-1/2 size-48 -translate-x-1/2 rounded-full bg-primary/20 blur-3xl"
        />
        <div className="relative mx-auto flex size-16 items-center justify-center rounded-full bg-primary text-xl font-semibold text-primary-fg shadow-lg shadow-primary/30 ring-4 ring-sidebar">
          {preview ? (
            initialsOf(preview)
          ) : (
            <Hand className="size-7 origin-[70%_80%] animate-wave motion-reduce:animate-none" aria-hidden />
          )}
        </div>
        <Dialog.Title className="relative mt-4 text-xl font-semibold text-sidebar-fg-strong">
          {firstVisit ? `Welcome to ${appName}` : "Change your name"}
        </Dialog.Title>
        <Dialog.Description className="relative mt-1.5 text-sm text-sidebar-fg">
          {firstVisit
            ? "What should we call you? Your name stays on this device."
            : "This is the name shown in the sidebar and in games."}
        </Dialog.Description>
      </div>

      <div className="flex flex-col gap-4 px-6 pt-5 pb-6">
        <div>
          <label htmlFor="user-name" className="mb-1.5 block text-sm font-medium text-sidebar-fg-strong">
            Your name
          </label>
          <input
            id="user-name"
            autoFocus
            autoComplete="given-name"
            enterKeyHint="done"
            maxLength={USER_NAME_MAX}
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              if (error) setError("");
            }}
            placeholder="e.g. Aman"
            aria-invalid={!!error}
            aria-describedby={error ? "user-name-error" : undefined}
            className={cn(
              "h-11 w-full rounded-xl border bg-sidebar px-4 text-base text-sidebar-fg-strong transition-colors outline-none placeholder:text-sidebar-label focus:ring-4",
              error
                ? "border-danger focus:ring-danger/15"
                : "border-sidebar-border focus:border-primary focus:ring-primary/15",
            )}
          />
          {error && (
            <p id="user-name-error" role="alert" className="mt-1.5 text-sm text-danger">
              {error}
            </p>
          )}
        </div>

        <div className={cn("flex gap-2", firstVisit ? "flex-col" : "justify-end")}>
          {!firstVisit && (
            <Dialog.Close className="h-11 rounded-full px-5 text-sm font-medium text-sidebar-fg transition-colors hover:bg-sidebar-accent hover:text-sidebar-fg-strong">
              Cancel
            </Dialog.Close>
          )}
          <button
            type="submit"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-fg shadow-md shadow-primary/25 transition-opacity hover:opacity-90 focus-visible:ring-4 focus-visible:ring-primary/25 focus-visible:outline-none"
          >
            {firstVisit ? "Continue" : "Save"}
            {firstVisit && <ArrowRight className="size-4" aria-hidden />}
          </button>
        </div>
      </div>
    </form>
  );
}
