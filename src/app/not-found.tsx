import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-3 py-10 text-center">
      <p className="text-6xl font-semibold text-primary">404</p>
      <h2 className="text-xl font-semibold text-sidebar-fg-strong">Page not found</h2>
      <p className="max-w-sm text-sidebar-fg">
        That page doesn&apos;t exist. Pick a tool from the menu, or go back home.
      </p>
      <Link
        href="/"
        className="mt-3 inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-medium text-primary-fg shadow-md shadow-primary/25 hover:opacity-90"
      >
        Go Home
      </Link>
    </div>
  );
}
