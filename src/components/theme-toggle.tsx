"use client";

import { useSyncExternalStore } from "react";
import { DropdownMenu } from "radix-ui";
import { Check, Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import { THEME_STORAGE_KEY } from "@/lib/theme";
import { cn } from "@/lib/utils";

export type ThemeChoice = "light" | "dark" | "system";

const options: { value: ThemeChoice; label: string; icon: LucideIcon }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

const listeners = new Set<() => void>();

function readChoice(): ThemeChoice {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === "light" || saved === "dark" ? saved : "system";
  } catch {
    return "system";
  }
}

export function writeThemeChoice(choice: ThemeChoice) {
  try {
    if (choice === "system") localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, choice);
  } catch {
    // Storage blocked: the theme still applies for this visit.
  }
  const root = document.documentElement;
  if (choice === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", choice);
  listeners.forEach((notify) => notify());
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  // Keeps other open tabs in sync.
  const onStorage = (e: StorageEvent) => {
    if (e.key !== THEME_STORAGE_KEY) return;
    writeThemeChoice(readChoice());
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export function useThemeChoice(): ThemeChoice {
  return useSyncExternalStore(subscribe, readChoice, () => "system" as const);
}

export function ThemeToggle({ className }: { className?: string }) {
  const choice = useThemeChoice();
  const Current = options.find((o) => o.value === choice)?.icon ?? Monitor;

  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger
        aria-label="Change theme"
        className={cn(
          "flex size-9 items-center justify-center rounded-full border border-sidebar-border text-sidebar-fg transition-colors outline-none hover:bg-sidebar-accent hover:text-sidebar-fg-strong focus-visible:ring-2 focus-visible:ring-primary/40 data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-fg-strong",
          className,
        )}
      >
        <Current className="size-[18px]" strokeWidth={1.75} aria-hidden />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className="z-50 min-w-36 rounded-xl border border-sidebar-border bg-sidebar p-1.5 font-sans shadow-xl animate-in fade-in-0 zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0"
        >
          <DropdownMenu.RadioGroup
            value={choice}
            onValueChange={(v) => writeThemeChoice(v as ThemeChoice)}
          >
            {options.map(({ value, label, icon: Icon }) => (
              <DropdownMenu.RadioItem
                key={value}
                value={value}
                className="flex h-8 cursor-pointer items-center gap-2 rounded-md px-2.5 text-[13px] text-sidebar-fg outline-none select-none data-highlighted:bg-sidebar-accent data-highlighted:text-sidebar-fg-strong data-[state=checked]:font-medium data-[state=checked]:text-primary"
              >
                <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
                <span className="flex-1">{label}</span>
                <DropdownMenu.ItemIndicator>
                  <Check className="size-3.5" aria-hidden />
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
