export function SectionHeading({
  id,
  eyebrow,
  title,
  text,
}: {
  id?: string;
  eyebrow: string;
  title: string;
  text?: string;
}) {
  return (
    <div className="mb-5">
      <p className="text-xs font-semibold tracking-[0.14em] text-primary uppercase">{eyebrow}</p>
      <h2 id={id} className="mt-1 text-2xl font-semibold tracking-tight text-balance text-sidebar-fg-strong sm:text-[1.75rem]">
        {title}
      </h2>
      {text && <p className="mt-1 max-w-2xl text-sidebar-fg">{text}</p>}
    </div>
  );
}

export function NewBadge({ className = "" }: { className?: string }) {
  return (
    <span
      className={`shrink-0 rounded-full bg-(--tone)/12 px-1.5 py-px text-[10px] font-semibold tracking-wide text-(--tone) uppercase ring-1 ring-(--tone)/25 ${className}`}
    >
      New
    </span>
  );
}
