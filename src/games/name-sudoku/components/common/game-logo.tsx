import { cn } from "@/lib/utils";

/** 2x2 letter grid: N S / A P (Name, Sudoku / Animal, Place). */
export function GameLogo({ size = "md", className }: { size?: "sm" | "md" | "lg"; className?: string }) {
  const sizes = {
    sm: "size-9 gap-0.5 p-1 text-[10px] rounded-lg",
    md: "size-14 gap-1 p-1.5 text-sm rounded-xl",
    lg: "size-24 gap-1.5 p-2.5 text-2xl rounded-2xl sm:size-28",
  };
  return (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 grid-cols-2 grid-rows-2 bg-primary shadow-lg shadow-primary/30",
        sizes[size],
        className,
      )}
    >
      {["N", "S", "A", "P"].map((l, i) => (
        <span
          key={l}
          className={cn(
            "flex items-center justify-center rounded-[25%] font-semibold",
            i === 0 || i === 3 ? "bg-primary-fg text-primary" : "bg-primary-fg/20 text-primary-fg",
          )}
        >
          {l}
        </span>
      ))}
    </span>
  );
}
