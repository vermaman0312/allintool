import {
  AudioLines,
  Bot,
  Clapperboard,
  Dices,
  Download,
  FileImage,
  FilePen,
  FileText,
  FileVideo,
  Film,
  Gamepad2,
  Grid3x3,
  Headphones,
  House,
  Image,
  ImageDown,
  ImagePlus,
  Images,
  Megaphone,
  Music,
  PenLine,
  RefreshCw,
  Scaling,
  Sparkles,
  SquareUser,
  Type,
  Video,
  Worm,
  type LucideIcon,
} from "lucide-react";

// Navigation shown in the app-wide sidebar. Each child `href` has a matching
// page at `src/app/<group>/<tool>/page.tsx`.

export type SubItem = { href: string; label: string; icon: LucideIcon };
export type NavItem = {
  id: string;
  label: string;
  icon: LucideIcon;
  /** Set for a leaf item that links straight to a page. */
  href?: string;
  children?: SubItem[];
};
export type NavSection = { title: string; items: NavItem[] };

export const sections: NavSection[] = [
  {
    title: "Main",
    items: [
      {
        id: "home",
        label: "Home",
        icon: House,
        children: [
          { href: "/home/ai-uses", label: "AI Uses", icon: Sparkles },
          { href: "/home/advertisement", label: "Advertisement", icon: Megaphone },
        ],
      },
    ],
  },
  {
    title: "Media Tools",
    items: [
      {
        id: "video-manager",
        label: "Video Manager",
        icon: Clapperboard,
        children: [
          { href: "/video-manager/video-downloader", label: "Video Downloader", icon: Download },
          { href: "/video-manager/video-converter", label: "Video Converter", icon: RefreshCw },
        ],
      },
      {
        id: "audio-manager",
        label: "Audio Manager",
        icon: Music,
        children: [
          { href: "/audio-manager/audio-downloader", label: "Audio Downloader", icon: Download },
          { href: "/audio-manager/convert-audio", label: "Convert Audio", icon: AudioLines },
          { href: "/audio-manager/lofi-mix", label: "Lofi Mix", icon: Headphones },
          { href: "/audio-manager/video-to-audio", label: "Video to Audio", icon: FileVideo },
        ],
      },
      {
        id: "pdf-manager",
        label: "PDF Manager",
        icon: FileText,
        children: [
          { href: "/pdf-manager/images-to-pdf", label: "Images to PDF", icon: FileImage },
          { href: "/pdf-manager/pdf-to-images", label: "PDF to Images", icon: Images },
          { href: "/pdf-manager/pdf-editor", label: "PDF Editor", icon: FilePen },
        ],
      },
      {
        id: "image-manager",
        label: "Image Manager",
        icon: Image,
        children: [
          { href: "/image-manager/image-to-gif", label: "Image to GIF", icon: Film },
          { href: "/image-manager/image-resize", label: "Image Resize", icon: Scaling },
          { href: "/image-manager/passport-image", label: "Passport Image", icon: SquareUser },
          { href: "/image-manager/gif-to-image", label: "GIF to Image", icon: ImageDown },
        ],
      },
    ],
  },
  {
    title: "AI & Games",
    items: [
      {
        id: "ai-generator",
        label: "AI Generator",
        icon: Bot,
        children: [
          { href: "/ai-generator/image-generator", label: "Image Generator", icon: ImagePlus },
          { href: "/ai-generator/video-generator", label: "Video Generator", icon: Video },
          { href: "/ai-generator/content-writer", label: "Content Writer", icon: PenLine },
        ],
      },
      {
        id: "games",
        label: "Games",
        icon: Gamepad2,
        children: [
          { href: "/games/ludo", label: "Ludo", icon: Dices },
          { href: "/games/snakes", label: "Snakes", icon: Worm },
          { href: "/games/sudoku", label: "Sudoku", icon: Grid3x3 },
          { href: "/games/name-sudoku", label: "Name Sudoku", icon: Type },
        ],
      },
    ],
  },
];

export const user = {
  name: "Guest User",
  role: "All In Tools",
  initials: "GU",
};

export type RouteInfo = { label: string; parent?: string; icon?: LucideIcon };

/** True on the item's own page and on any page nested under it. */
export function isActivePath(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Looks up the nav entry for a pathname (used for page titles). */
export function findRoute(pathname: string): RouteInfo {
  if (pathname === "/") return { label: "Home", icon: House };
  for (const section of sections) {
    for (const item of section.items) {
      if (item.href && isActivePath(pathname, item.href)) return { label: item.label, icon: item.icon };
      const child = item.children?.find((c) => isActivePath(pathname, c.href));
      if (child) return { label: child.label, parent: item.label, icon: child.icon };
    }
  }
  return { label: "Not found" };
}
