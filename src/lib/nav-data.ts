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
  Music,
  PenLine,
  RefreshCw,
  Scaling,
  SquareUser,
  Type,
  Video,
  Worm,
  type LucideIcon,
} from "lucide-react";

// Navigation shown in the app-wide sidebar and on the home page. Each child
// `href` has a matching page at `src/app/<group>/<tool>/page.tsx`.
//
// To launch a new tool: add it here with `isNew: true` (and optionally a
// `promo`). It then gets a "New" badge in the sidebar and on the home page,
// plus its own slide in the home page's ad carousel. Remove the flag once it
// is no longer new.

/** Colour family of a group. Maps to the `--tone-*` tokens in globals.css. */
export type Tone = "brand" | "video" | "audio" | "pdf" | "image" | "ai" | "games";

export type SubItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** One short sentence for cards on the home page. */
  description: string;
  /** Marks a recently launched tool (badges + home page promo). */
  isNew?: boolean;
  /** Custom ad copy for the home page carousel (defaults to label/description). */
  promo?: { title: string; text: string };
};

export type NavItem = {
  id: string;
  label: string;
  icon: LucideIcon;
  tone: Tone;
  description?: string;
  /** Set for a leaf item that links straight to a page. */
  href?: string;
  children?: SubItem[];
};

export type NavSection = { title: string; items: NavItem[] };

export const sections: NavSection[] = [
  {
    title: "Main",
    items: [{ id: "home", label: "Home", icon: House, tone: "brand", href: "/" }],
  },
  {
    title: "Media Tools",
    items: [
      {
        id: "video-manager",
        label: "Video Manager",
        icon: Clapperboard,
        tone: "video",
        description: "Download and convert video.",
        children: [
          {
            href: "/video-manager/video-downloader",
            label: "Video Downloader",
            icon: Download,
            description: "Save a video from a link in the quality you want.",
          },
          {
            href: "/video-manager/video-converter",
            label: "Video Converter",
            icon: RefreshCw,
            description: "Switch between MP4, WebM, MOV and more.",
          },
        ],
      },
      {
        id: "audio-manager",
        label: "Audio Manager",
        icon: Music,
        tone: "audio",
        description: "Download, convert and remix audio.",
        children: [
          {
            href: "/audio-manager/audio-downloader",
            label: "Audio Downloader",
            icon: Download,
            description: "Grab the audio track straight from a link.",
          },
          {
            href: "/audio-manager/convert-audio",
            label: "Convert Audio",
            icon: AudioLines,
            description: "Switch between MP3, WAV, AAC and more.",
          },
          {
            href: "/audio-manager/lofi-mix",
            label: "Lofi Mix",
            icon: Headphones,
            description: "Turn any song into a slowed, chilled lofi mix.",
            isNew: true,
            promo: {
              title: "Make any song a lofi mix",
              text: "Slow it down, soften it up and get the perfect track for studying or winding down.",
            },
          },
          {
            href: "/audio-manager/video-to-audio",
            label: "Video to Audio",
            icon: FileVideo,
            description: "Pull the soundtrack out of any video.",
          },
        ],
      },
      {
        id: "pdf-manager",
        label: "PDF Manager",
        icon: FileText,
        tone: "pdf",
        description: "Create, convert and edit PDFs.",
        children: [
          {
            href: "/pdf-manager/images-to-pdf",
            label: "Images to PDF",
            icon: FileImage,
            description: "Combine photos and scans into one PDF.",
          },
          {
            href: "/pdf-manager/pdf-to-images",
            label: "PDF to Images",
            icon: Images,
            description: "Export every page of a PDF as an image.",
          },
          {
            href: "/pdf-manager/pdf-editor",
            label: "PDF Editor",
            icon: FilePen,
            description: "Add text, sign, reorder and remove pages.",
          },
        ],
      },
      {
        id: "image-manager",
        label: "Image Manager",
        icon: Image,
        tone: "image",
        description: "Resize, convert and animate images.",
        children: [
          {
            href: "/image-manager/image-to-gif",
            label: "Image to GIF",
            icon: Film,
            description: "Stitch images together into an animated GIF.",
          },
          {
            href: "/image-manager/image-resize",
            label: "Image Resize",
            icon: Scaling,
            description: "Resize to exact pixels or a percentage.",
          },
          {
            href: "/image-manager/passport-image",
            label: "Passport Image",
            icon: SquareUser,
            description: "Make passport-size photos ready to print.",
            isNew: true,
            promo: {
              title: "Passport photos in seconds",
              text: "Upload a photo, pick a size and get a print-ready sheet without visiting a studio.",
            },
          },
          {
            href: "/image-manager/gif-to-image",
            label: "GIF to Image",
            icon: ImageDown,
            description: "Split a GIF into separate frames.",
          },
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
        tone: "ai",
        description: "Create images, video and writing with AI.",
        children: [
          {
            href: "/ai-generator/image-generator",
            label: "Image Generator",
            icon: ImagePlus,
            description: "Describe a picture and let AI draw it.",
          },
          {
            href: "/ai-generator/video-generator",
            label: "Video Generator",
            icon: Video,
            description: "Turn a short prompt into a video clip.",
          },
          {
            href: "/ai-generator/content-writer",
            label: "Content Writer",
            icon: PenLine,
            description: "Draft posts, captions and articles in seconds.",
          },
        ],
      },
      {
        id: "games",
        label: "Games",
        icon: Gamepad2,
        tone: "games",
        description: "Play solo or with friends.",
        children: [
          {
            href: "/games/ludo",
            label: "Ludo",
            icon: Dices,
            description: "The classic race home for 2 to 4 players.",
          },
          {
            href: "/games/snakes",
            label: "Snakes",
            icon: Worm,
            description: "A quick arcade classic for a short break.",
          },
          {
            href: "/games/sudoku",
            label: "Sudoku",
            icon: Grid3x3,
            description: "Fill the 9×9 grid with logic, not luck.",
          },
          {
            href: "/games/name-sudoku",
            label: "Name Sudoku",
            icon: Type,
            description: "Name a place, animal, thing… against friends, live.",
            isNew: true,
            promo: {
              title: "Name Sudoku is live: play with friends",
              text: "Everyone gets the same letter. Fill every category first and hit STOP. Up to 50 players per room.",
            },
          },
        ],
      },
    ],
  },
];

export const appName = "All In Tools";

/** Every group that has tools, in sidebar order. */
export const groups = sections.flatMap((s) => s.items).filter((i) => i.children?.length);

export function getGroup(id: string) {
  return groups.find((g) => g.id === id);
}

/** Recently launched tools, each with its group, in sidebar order. */
export const newTools = groups.flatMap((group) =>
  (group.children ?? []).filter((c) => c.isNew).map((tool) => ({ tool, group })),
);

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
