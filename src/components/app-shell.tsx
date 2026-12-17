"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Avatar, Dialog, DropdownMenu, Tooltip } from "radix-ui";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleQuestionMark,
  Heart,
  Menu,
  Pencil,
  Settings,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "@/components/theme-toggle";
import { HelpDialog } from "@/components/help-dialog";
import { NamePrompt } from "@/components/name-prompt";
import { SettingsDialog } from "@/components/settings-dialog";
import {
  appName,
  appSubtitle,
  findRoute,
  isActivePath,
  sections,
  type NavItem,
  type SubItem,
} from "@/lib/nav-data";
import { initialsOf, useUserName } from "@/lib/user-name";

const EXPANDED_WIDTH = 252;
const COLLAPSED_WIDTH = 90;

/* ------------------------------------------------------------------ */
/* Screen size                                                         */
/* ------------------------------------------------------------------ */

// Tablets and small laptops (768–1023px) start with the sidebar collapsed to
// icons so the page keeps enough room. Below 768px the sidebar is a drawer.
const COMPACT_QUERY = "(max-width: 1023px)";

function subscribeCompact(onChange: () => void) {
  const mql = window.matchMedia(COMPACT_QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

function useIsCompact() {
  return useSyncExternalStore(
    subscribeCompact,
    () => window.matchMedia(COMPACT_QUERY).matches,
    () => false,
  );
}

/* ------------------------------------------------------------------ */
/* Shared bits                                                         */
/* ------------------------------------------------------------------ */

function NewBadge() {
  return (
    <span className="ml-auto shrink-0 rounded-full bg-primary px-1.5 text-[9px] leading-4 font-semibold tracking-wide text-primary-fg uppercase">
      New
    </span>
  );
}

function Divider() {
  return <div className="mx-6 h-px shrink-0 bg-sidebar-line" />;
}

function SectionLabel({
  children,
  collapsed,
}: {
  children: string;
  collapsed: boolean;
}) {
  return (
    <p
      className={cn(
        "mb-2 text-[10px] font-medium tracking-wider text-sidebar-label uppercase",
        collapsed ? "truncate px-1 text-center" : "px-9",
      )}
    >
      {children}
    </p>
  );
}

function IconTooltip({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          side="right"
          sideOffset={12}
          className="z-50 rounded-md bg-sidebar-tooltip px-3 py-2 font-sans text-sm text-sidebar-tooltip-fg shadow-lg animate-in fade-in-0 zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0"
        >
          {label}
          <Tooltip.Arrow className="fill-sidebar-tooltip" width={10} height={6} />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

const rowBase =
  "flex items-center rounded-lg text-[15px] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/40";
const rowExpanded = "h-10 w-full gap-3 px-3";
const rowCollapsed = "mx-auto h-10 w-11 justify-center";

/* ------------------------------------------------------------------ */
/* Nav items                                                           */
/* ------------------------------------------------------------------ */

type NavProps = {
  collapsed: boolean;
  pathname: string;
  /** Called after a link is chosen (closes the mobile drawer). */
  onNavigate?: () => void;
};

function LeafItem({
  item,
  collapsed,
  pathname,
  onNavigate,
}: NavProps & { item: NavItem & { href: string } }) {
  const Icon = item.icon;
  const isActive = isActivePath(pathname, item.href);

  const link = (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={isActive ? "page" : undefined}
      aria-label={collapsed ? item.label : undefined}
      className={cn(
        rowBase,
        collapsed ? rowCollapsed : rowExpanded,
        isActive
          ? "bg-primary font-medium text-primary-fg shadow-sm shadow-primary/30"
          : "text-sidebar-fg hover:bg-sidebar-accent hover:text-sidebar-fg-strong",
      )}
    >
      <Icon className="size-5 shrink-0" strokeWidth={1.75} aria-hidden />
      {!collapsed && <span className="truncate">{item.label}</span>}
    </Link>
  );

  return collapsed ? <IconTooltip label={item.label}>{link}</IconTooltip> : link;
}

function GroupItem({
  item,
  collapsed,
  pathname,
  onNavigate,
  open,
  onOpenChange,
}: NavProps & {
  item: NavItem & { children: SubItem[] };
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const Icon = item.icon;
  const containsActive = item.children.some((c) => isActivePath(pathname, c.href));

  // Collapsed: the children appear in a fly-out menu to the right.
  if (collapsed) {
    return (
      <DropdownMenu.Root modal={false}>
        <DropdownMenu.Trigger
          aria-label={item.label}
          className={cn(
            rowBase,
            rowCollapsed,
            "data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-fg-strong",
            containsActive
              ? "bg-primary text-primary-fg shadow-sm shadow-primary/30 data-[state=open]:bg-primary data-[state=open]:text-primary-fg"
              : "text-sidebar-fg hover:bg-sidebar-accent hover:text-sidebar-fg-strong",
          )}
        >
          <Icon className="size-5 shrink-0" strokeWidth={1.75} aria-hidden />
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            side="right"
            align="start"
            sideOffset={12}
            collisionPadding={12}
            className="scrollbar-themed z-50 max-h-[80vh] min-w-52 overflow-y-auto rounded-xl border border-sidebar-border bg-sidebar p-2 font-sans shadow-xl animate-in fade-in-0 slide-in-from-left-2 data-[state=closed]:animate-out data-[state=closed]:fade-out-0"
          >
            <DropdownMenu.Label className="px-3 pt-1 pb-2 text-[10px] font-medium tracking-wider text-sidebar-label uppercase">
              {item.label}
            </DropdownMenu.Label>
            {item.children.map((child) => (
              <DropdownMenu.Item key={child.href} asChild>
                <Link
                  href={child.href}
                  onClick={onNavigate}
                  aria-current={isActivePath(pathname, child.href) ? "page" : undefined}
                  className={cn(
                    "flex h-8 cursor-pointer items-center gap-2 rounded-md px-3 text-[13px] whitespace-nowrap outline-none select-none",
                    "data-highlighted:bg-sidebar-accent data-highlighted:text-sidebar-fg-strong",
                    isActivePath(pathname, child.href)
                      ? "bg-primary-soft font-medium text-primary"
                      : "text-sidebar-fg",
                  )}
                >
                  <child.icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
                  {child.label}
                  {child.isNew && <NewBadge />}
                </Link>
              </DropdownMenu.Item>
            ))}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    );
  }

  // Expanded: an accordion with a tree line connecting the children.
  return (
    <div>
      <button
        type="button"
        onClick={() => onOpenChange(!open)}
        aria-expanded={open}
        className={cn(
          rowBase,
          rowExpanded,
          open
            ? "bg-sidebar-accent font-medium text-sidebar-fg-strong"
            : containsActive
              ? "font-medium text-primary hover:bg-sidebar-accent"
              : "text-sidebar-fg hover:bg-sidebar-accent hover:text-sidebar-fg-strong",
        )}
      >
        <Icon className="size-5 shrink-0" strokeWidth={1.75} aria-hidden />
        <span className="flex-1 truncate text-left">{item.label}</span>
        <ChevronDown
          className={cn(
            "size-4 shrink-0 transition-transform duration-200",
            open && "rotate-180",
          )}
          aria-hidden
        />
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <ul className="ml-[22px] flex flex-col gap-1 pt-2 pb-1">
              {item.children.map((child, index) => {
                const isActive = isActivePath(pathname, child.href);
                const isLast = index === item.children.length - 1;
                return (
                  <li key={child.href} className="relative pl-3">
                    {/* Curved branch into this item */}
                    <span
                      aria-hidden
                      className="absolute top-0 left-0 h-1/2 w-2 rounded-bl-md border-b border-l border-sidebar-line"
                    />
                    {/* Vertical line continuing to the next item */}
                    {!isLast && (
                      <span
                        aria-hidden
                        className="absolute top-0 -bottom-1 left-0 border-l border-sidebar-line"
                      />
                    )}
                    <Link
                      href={child.href}
                      onClick={onNavigate}
                      title={child.label}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "flex h-[30px] w-full items-center gap-2 rounded-md px-3 text-[13px] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                        isActive
                          ? "bg-primary-soft font-medium text-primary"
                          : "text-sidebar-fg hover:bg-sidebar-accent hover:text-sidebar-fg-strong",
                      )}
                    >
                      <child.icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
                      <span className="min-w-0 truncate">{child.label}</span>
                      {child.isNew && <NewBadge />}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * Fades the top/bottom edge of a scroll area ("smoke") only when there is
 * more content hidden in that direction. Uses a CSS mask, so it works on any
 * background colour in both light and dark mode.
 */
function useScrollFade(size = 48) {
  const scrollRef = useRef<HTMLElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ top: false, bottom: false });

  useEffect(() => {
    const el = scrollRef.current;
    const content = contentRef.current;
    if (!el || !content) return;

    const update = () => {
      const top = el.scrollTop > 1;
      const bottom = el.scrollTop + el.clientHeight < el.scrollHeight - 1;
      setEdges((prev) =>
        prev.top === top && prev.bottom === bottom ? prev : { top, bottom },
      );
    };

    // Fires once on observe, then whenever the area or its content resizes
    // (e.g. a group opening or closing).
    const observer = new ResizeObserver(update);
    observer.observe(el);
    observer.observe(content);
    el.addEventListener("scroll", update, { passive: true });
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", update);
    };
  }, []);

  const mask = `linear-gradient(to bottom, ${
    edges.top ? "transparent 0, #000 " + size + "px" : "#000 0"
  }, ${
    edges.bottom ? "#000 calc(100% - " + size + "px), transparent 100%" : "#000 100%"
  })`;

  return {
    scrollRef,
    contentRef,
    style: { maskImage: mask, WebkitMaskImage: mask },
  };
}

function FooterButton({
  label,
  icon: Icon,
  collapsed,
  className,
  onClick,
}: {
  label: string;
  icon: LucideIcon;
  collapsed: boolean;
  className: string;
  onClick?: () => void;
}) {
  const button = (
    <button
      type="button"
      onClick={onClick}
      aria-label={collapsed ? label : undefined}
      className={cn(rowBase, collapsed ? rowCollapsed : rowExpanded, className)}
    >
      <Icon className="size-5 shrink-0" strokeWidth={1.75} aria-hidden />
      {!collapsed && <span>{label}</span>}
    </button>
  );
  return collapsed ? <IconTooltip label={label}>{button}</IconTooltip> : button;
}

function ProfileAvatar({ name }: { name: string | undefined }) {
  return (
    <Avatar.Root className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary shadow-md shadow-primary/30">
      <Avatar.Fallback className="text-sm font-semibold text-primary-fg">
        {name ? initialsOf(name) : name === "" ? <UserRound className="size-5" aria-hidden /> : null}
      </Avatar.Fallback>
    </Avatar.Root>
  );
}

/* ------------------------------------------------------------------ */
/* Sidebar panel                                                       */
/* ------------------------------------------------------------------ */

function SidebarPanel({
  collapsed,
  pathname,
  onNavigate,
  isGroupOpen,
  setGroupOpen,
  userName,
  onEditName,
  onOpenHelp,
  onOpenSettings,
}: NavProps & {
  isGroupOpen: (item: NavItem) => boolean;
  setGroupOpen: (id: string, open: boolean) => void;
  /** `undefined` while the saved name hasn't been read yet. */
  userName: string | undefined;
  onEditName: () => void;
  onOpenHelp: () => void;
  onOpenSettings: () => void;
}) {
  const { scrollRef, contentRef, style: fadeStyle } = useScrollFade();

  // Bring the active link into view (after a group's open animation).
  useEffect(() => {
    const t = setTimeout(() => {
      const nav = scrollRef.current;
      const el = nav?.querySelector<HTMLElement>('[aria-current="page"]');
      if (!nav || !el) return;
      const n = nav.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      const margin = 56;
      if (r.bottom > n.bottom - margin) nav.scrollTop += r.bottom - n.bottom + margin;
      else if (r.top < n.top + margin) nav.scrollTop -= n.top + margin - r.top;
    }, 260);
    return () => clearTimeout(t);
  }, [pathname, collapsed, scrollRef]);

  return (
    <div className="flex h-full flex-col overflow-hidden whitespace-nowrap">
      {/* Profile: the visitor's name (asked for on the first visit). */}
      <div className={cn("flex shrink-0 items-center gap-3 p-6", collapsed && "justify-center px-0")}>
        {collapsed ? (
          <IconTooltip label={userName ? `${userName} · Edit name` : "Set your name"}>
            <button
              type="button"
              onClick={onEditName}
              aria-label={userName ? `${userName}, edit your name` : "Set your name"}
              className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar"
            >
              <ProfileAvatar name={userName} />
            </button>
          </IconTooltip>
        ) : (
          <>
            <ProfileAvatar name={userName} />
            <div className="min-w-0 flex-1">
              <p
                className="truncate text-[10px] font-semibold tracking-wider text-primary uppercase"
                title={`${appName} · ${appSubtitle}`}
              >
                {appName}{" "}
                <span className="font-medium tracking-normal text-sidebar-label normal-case">
                  · {appSubtitle}
                </span>
              </p>
              <div className="flex min-w-0 items-center gap-1">
                {userName === undefined ? (
                  <span aria-hidden className="my-1 block h-3.5 w-24 animate-pulse rounded bg-sidebar-accent" />
                ) : (
                  <p className="truncate text-[15px] font-medium text-sidebar-fg-strong" title={userName}>
                    {userName || "Welcome!"}
                  </p>
                )}
                <button
                  type="button"
                  onClick={onEditName}
                  aria-label="Edit your name"
                  title="Edit your name"
                  className="shrink-0 rounded-md p-1 text-sidebar-label transition-colors outline-none hover:bg-sidebar-accent hover:text-sidebar-fg-strong focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <Pencil className="size-3.5" aria-hidden />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      <Divider />

      {/* Sections */}
      <nav
        ref={scrollRef}
        style={fadeStyle}
        aria-label="Main navigation"
        className="scrollbar-none min-h-0 flex-1 overflow-y-auto"
      >
        <div ref={contentRef} className="pt-6 pb-2">
          {sections.map((section, i) => (
            <div key={section.title}>
              {i > 0 && (
                <div className="py-6">
                  <Divider />
                </div>
              )}
              <SectionLabel collapsed={collapsed}>{section.title}</SectionLabel>
              <ul className={cn("flex flex-col gap-[7px]", !collapsed && "px-6")}>
                {section.items.map((item) => (
                  <li key={item.id}>
                    {item.children ? (
                      <GroupItem
                        item={{ ...item, children: item.children }}
                        collapsed={collapsed}
                        pathname={pathname}
                        onNavigate={onNavigate}
                        open={isGroupOpen(item)}
                        onOpenChange={(open) => setGroupOpen(item.id, open)}
                      />
                    ) : item.href ? (
                      <LeafItem
                        item={{ ...item, href: item.href }}
                        collapsed={collapsed}
                        pathname={pathname}
                        onNavigate={onNavigate}
                      />
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </nav>

      {/* Footer */}
      <div className={cn("flex shrink-0 flex-col gap-[7px] py-6", !collapsed && "px-6")}>
        <FooterButton
          label="Help"
          icon={CircleQuestionMark}
          collapsed={collapsed}
          onClick={onOpenHelp}
          className="text-sidebar-fg hover:bg-sidebar-accent hover:text-sidebar-fg-strong"
        />
        <FooterButton
          label="Application Settings"
          icon={Settings}
          collapsed={collapsed}
          onClick={onOpenSettings}
          className="text-sidebar-fg hover:bg-sidebar-accent hover:text-sidebar-fg-strong"
        />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* App shell (sidebar + header + page)                                 */
/* ------------------------------------------------------------------ */

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isCompact = useIsCompact();

  // `null` = follow the screen size; a toggle overrides it.
  const [collapsedChoice, setCollapsedChoice] = useState<boolean | null>(null);
  const collapsed = collapsedChoice ?? isCompact;

  const [mobileOpen, setMobileOpen] = useState(false);

  // Groups the user opened/closed by hand. Untouched groups are open when
  // they contain the current page.
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const isGroupOpen = (item: NavItem) =>
    openGroups[item.id] ??
    !!item.children?.some((c) => isActivePath(pathname, c.href));
  const setGroupOpen = (id: string, open: boolean) =>
    setOpenGroups((prev) => ({ ...prev, [id]: open }));

  const current = findRoute(pathname);

  // Asked for on the first visit (when nothing is saved), or on "Edit name".
  const userName = useUserName();
  const [editingName, setEditingName] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const editName = () => {
    setMobileOpen(false);
    setEditingName(true);
  };
  const openHelp = () => {
    setMobileOpen(false);
    setHelpOpen(true);
  };
  const openSettings = () => {
    setMobileOpen(false);
    setSettingsOpen(true);
  };

  return (
    <Tooltip.Provider delayDuration={100}>
      <div className="fixed inset-0 flex gap-4 bg-app-canvas p-0 font-sans text-sidebar-fg-strong md:p-3 lg:p-4">
        {/* Desktop / tablet sidebar */}
        <motion.aside
          initial={false}
          animate={{ width: collapsed ? COLLAPSED_WIDTH : EXPANDED_WIDTH }}
          transition={{ type: "spring", stiffness: 400, damping: 40 }}
          className="relative hidden shrink-0 rounded-2xl border border-sidebar-border bg-sidebar shadow-sm shadow-primary/5 md:block"
        >
          <SidebarPanel
            collapsed={collapsed}
            pathname={pathname}
            isGroupOpen={isGroupOpen}
            setGroupOpen={setGroupOpen}
            userName={userName}
            onEditName={editName}
            onOpenHelp={openHelp}
            onOpenSettings={openSettings}
          />
          <button
            type="button"
            onClick={() => setCollapsedChoice(!collapsed)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="absolute top-8 -right-3.5 z-10 flex size-7 items-center justify-center rounded-md border border-sidebar-border bg-sidebar text-sidebar-fg-strong shadow-sm transition-colors hover:bg-sidebar-accent"
          >
            {collapsed ? (
              <ChevronRight className="size-4" aria-hidden />
            ) : (
              <ChevronLeft className="size-4" aria-hidden />
            )}
          </button>
        </motion.aside>

        {/* Mobile sidebar (drawer) */}
        <Dialog.Root open={mobileOpen} onOpenChange={setMobileOpen}>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 md:hidden data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
            <Dialog.Content className="fixed inset-y-0 left-0 z-50 w-[252px] max-w-[85vw] bg-sidebar font-sans shadow-xl md:hidden data-[state=open]:animate-in data-[state=open]:slide-in-from-left data-[state=closed]:animate-out data-[state=closed]:slide-out-to-left">
              <Dialog.Title className="sr-only">Navigation</Dialog.Title>
              <Dialog.Description className="sr-only">Choose a tool</Dialog.Description>
              <SidebarPanel
                collapsed={false}
                pathname={pathname}
                onNavigate={() => setMobileOpen(false)}
                isGroupOpen={isGroupOpen}
                setGroupOpen={setGroupOpen}
                userName={userName}
                onEditName={editName}
                onOpenHelp={openHelp}
                onOpenSettings={openSettings}
              />
              <Dialog.Close
                aria-label="Close menu"
                className="absolute top-3 right-3 rounded-md p-1.5 text-sidebar-fg hover:bg-sidebar-accent"
              >
                <X className="size-4" aria-hidden />
              </Dialog.Close>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>

        {/* Main area */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden border-sidebar-border bg-sidebar md:rounded-2xl md:border md:shadow-sm md:shadow-primary/5">
          <header className="flex h-14 shrink-0 items-center gap-3 border-b border-sidebar-border px-4 sm:h-16 sm:px-6">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="-ml-2 rounded-md p-2 text-sidebar-fg hover:bg-sidebar-accent md:hidden"
            >
              <Menu className="size-5" aria-hidden />
            </button>
            <div className="min-w-0 flex-1">
              {current.parent && (
                <p className="truncate text-xs text-sidebar-fg">{current.parent}</p>
              )}
              <h1 className="truncate text-base font-semibold sm:text-lg">{current.label}</h1>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Link
                href="/donate"
                aria-label="Donate"
                title={`Support ${appName}`}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-primary/25 bg-primary-soft px-3.5 text-xs font-semibold text-primary transition-colors outline-none hover:bg-primary hover:text-primary-fg focus-visible:ring-2 focus-visible:ring-primary/40 sm:text-sm"
              >
                <Heart className="size-4 shrink-0" strokeWidth={1.85} aria-hidden />
                <span className="hidden min-[380px]:inline">Donate</span>
              </Link>
              <ThemeToggle />
            </div>
          </header>

          <main className="scrollbar-themed min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
            {/* CSS (not JS) enter animation, so server-rendered content is
                visible before hydration. Re-keyed to replay on navigation. */}
            <div
              key={pathname}
              className="min-h-full animate-in duration-200 fade-in-0 slide-in-from-bottom-2 motion-reduce:animate-none"
            >
              {children}
            </div>
          </main>
        </div>
      </div>

      <NamePrompt name={userName} editing={editingName} onClose={() => setEditingName(false)} />
      <HelpDialog open={helpOpen} onOpenChange={setHelpOpen} />
      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        userName={userName}
        sidebarChoice={collapsedChoice}
        onSidebarChoiceChange={setCollapsedChoice}
      />
    </Tooltip.Provider>
  );
}
