import {
  Activity,
  ArrowLeftRight,
  AudioLines,
  Bot,
  Box,
  Braces,
  Briefcase,
  Cake,
  Calculator,
  CalendarDays,
  Clapperboard,
  ClipboardList,
  Clock,
  Combine,
  CreditCard,
  Crop,
  Dices,
  Download,
  Dumbbell,
  FileCode2,
  FileImage,
  FilePen,
  FileSpreadsheet,
  FileText,
  FileType,
  FileVideo,
  Film,
  Flame,
  Gamepad2,
  Gauge,
  Gift,
  Globe,
  GraduationCap,
  Grid3x3,
  Hammer,
  Headphones,
  Heart,
  House,
  Image,
  ImageDown,
  ImagePlus,
  Images,
  Kanban,
  KeyRound,
  ListChecks,
  Lock,
  Maximize2,
  Minimize2,
  Music,
  PartyPopper,
  PenLine,
  Plane,
  QrCode,
  RefreshCw,
  Ruler,
  Scale,
  Scaling,
  Scissors,
  Sparkles,
  Split,
  SquareUser,
  Table,
  Truck,
  Type,
  Utensils,
  Video,
  Wallet,
  Wifi,
  Worm,
  Wrench,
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
export type Tone =
  | "brand"
  | "video"
  | "audio"
  | "pdf"
  | "image"
  | "ai"
  | "games"
  | "calculator"
  | "convertor"
  | "generator"
  | "management";

export type SubItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** One short sentence for cards on the home page. */
  description: string;
  /** Optional sub-group heading inside larger groups (e.g. Management). */
  group?: string;
  /** Marks a recently launched tool (badges + home page promo). */
  isNew?: boolean;
  /** Include in promo carousel when `isNew` is set (default true). */
  showInCarousel?: boolean;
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
        description: "Download, convert, trim and merge audio.",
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
          {
            href: "/audio-manager/trim-audio",
            label: "Trim Audio",
            icon: Scissors,
            description: "Cut and export any section of an audio track.",
          },
          {
            href: "/audio-manager/merge-audio",
            label: "Merge Audio",
            icon: Combine,
            description: "Join multiple audio files into one track.",
          },
        ],
      },
      {
        id: "pdf-manager",
        label: "PDF Manager",
        icon: FileText,
        tone: "pdf",
        description: "Create, convert, split, protect and edit PDFs.",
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
          {
            href: "/pdf-manager/protect-pdf",
            label: "Protect PDF",
            icon: Lock,
            description: "Lock a PDF with an open password and permissions.",
          },
          {
            href: "/pdf-manager/pdf-to-word",
            label: "PDF to WORD",
            icon: FileType,
            description: "Extract PDF text into an editable Word (.docx) file.",
          },
          {
            href: "/pdf-manager/pdf-to-excel",
            label: "PDF to EXCEL",
            icon: FileSpreadsheet,
            description: "Extract PDF tables into Excel (.xlsx) or CSV.",
          },
          {
            href: "/pdf-manager/split-pdf",
            label: "Split PDF",
            icon: Split,
            description: "Extract page ranges or split every page into separate PDFs.",
          },
        ],
      },
      {
        id: "image-manager",
        label: "Image Manager",
        icon: Image,
        tone: "image",
        description: "Crop, compress, resize and animate images.",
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
          {
            href: "/image-manager/crop-rotate-image",
            label: "Crop & Rotate Image",
            icon: Crop,
            description: "Crop, rotate and flip any image right in your browser.",
          },
          {
            href: "/image-manager/compress-image",
            label: "Compress Image",
            icon: Minimize2,
            description: "Shrink image file sizes while keeping crisp quality.",
          },
          {
            href: "/image-manager/video-to-gif",
            label: "Video to GIF",
            icon: FileVideo,
            description: "Convert video clips into smooth animated GIFs.",
          },
        ],
      },
    ],
  },
  {
    title: "Utilities",
    items: [
      {
        id: "calculator",
        label: "Calculator",
        icon: Calculator,
        tone: "calculator",
        description: "Math, age, time, BMI and connection speed.",
        children: [
          {
            href: "/calculator/simple-calculator",
            label: "Simple Calculator",
            icon: Calculator,
            description: "Clean arithmetic calculator with history and keyboard support.",
          },
          {
            href: "/calculator/dob-calculator",
            label: "DOB Calculator",
            icon: Cake,
            description: "Find exact age in years, months, days and next birthday.",
          },
          {
            href: "/calculator/time-calculator",
            label: "Time Calculator",
            icon: Clock,
            description: "Add or subtract durations and measure time differences.",
          },
          {
            href: "/calculator/bmi-calculator",
            label: "BMI Calculator",
            icon: Activity,
            description: "Calculate Body Mass Index and healthy weight range.",
          },
          {
            href: "/calculator/internet-speed",
            label: "Internet Speed",
            icon: Wifi,
            description: "Measure live download throughput and latency in your browser.",
          },
        ],
      },
      {
        id: "convertor",
        label: "Convertor",
        icon: ArrowLeftRight,
        tone: "convertor",
        description: "Convert time zones, distance, weight and more.",
        children: [
          {
            href: "/convertor/time-zone-convertor",
            label: "Time Zone Convertor",
            icon: Globe,
            description: "Convert dates and times across global time zones.",
          },
          {
            href: "/convertor/distance-convertor",
            label: "Distance Convertor",
            icon: Ruler,
            description: "Convert between km, miles, meters, feet and inches.",
          },
          {
            href: "/convertor/speed-convertor",
            label: "Speed Convertor",
            icon: Gauge,
            description: "Convert km/h, mph, m/s, knots and Mach.",
          },
          {
            href: "/convertor/weight-convertor",
            label: "Weight Convertor",
            icon: Scale,
            description: "Convert kilograms, pounds, ounces, grams and tons.",
          },
          {
            href: "/convertor/energy-convertor",
            label: "Energy Convertor",
            icon: Flame,
            description: "Convert joules, calories, kcal, kWh and BTU.",
          },
          {
            href: "/convertor/area-convertor",
            label: "Area Convertor",
            icon: Maximize2,
            description: "Convert sq meters, sq feet, acres, hectares and sq km.",
          },
          {
            href: "/convertor/volume-convertor",
            label: "Volume Convertor",
            icon: Box,
            description: "Convert liters, milliliters, gallons, cups and cubic meters.",
          },
        ],
      },
      {
        id: "generator",
        label: "Generator",
        icon: Sparkles,
        tone: "generator",
        description: "Generate structured data, strings, QR codes and passwords.",
        children: [
          {
            href: "/generator/json-generator",
            label: "JSON Generator",
            icon: Braces,
            description: "Build mock JSON arrays from a custom field schema.",
          },
          {
            href: "/generator/xml-generator",
            label: "XML Generator",
            icon: FileCode2,
            description: "Generate structured XML documents from custom fields.",
          },
          {
            href: "/generator/yaml-generator",
            label: "YAML Generator",
            icon: FileText,
            description: "Create clean YAML lists and config samples.",
          },
          {
            href: "/generator/tsv-generator",
            label: "TSV Generator",
            icon: Table,
            description: "Generate tab-separated datasets ready for spreadsheets.",
          },
          {
            href: "/generator/string-generator",
            label: "String Generator",
            icon: Type,
            description: "Create random strings, tokens, hex IDs or custom sets.",
          },
          {
            href: "/generator/qr-code-generator",
            label: "QR Code Generator",
            icon: QrCode,
            description: "Create custom QR codes and download as PNG or SVG.",
          },
          {
            href: "/generator/password-generator",
            label: "Password Generator",
            icon: KeyRound,
            description: "Generate strong random passwords or passphrases locally.",
          },
        ],
      },
      {
        id: "management",
        label: "Management",
        icon: ClipboardList,
        tone: "management",
        description: "Organize events, budgets, career, study and daily health in one place.",
        children: [
          {
            href: "/management/wedding-planning",
            label: "Wedding Planning Management",
            icon: Heart,
            group: "Event & Travel Management",
            isNew: true,
            showInCarousel: false,
            description: "Ceremony checklists, RSVPs, vendor balances, budget tracker and printable timeline.",
          },
          {
            href: "/management/vacation-planning",
            label: "Vacation Planning Management",
            icon: Plane,
            group: "Event & Travel Management",
            isNew: true,
            showInCarousel: false,
            description: "Day-by-day itinerary, booking log, smart packing list and group expense splitter.",
          },
          {
            href: "/management/birthday-party",
            label: "Birthday & Party Manager",
            icon: PartyPopper,
            group: "Event & Travel Management",
            isNew: true,
            showInCarousel: false,
            description: "Guest invites, decor list, food & drink quantity planner, tasks and budget.",
          },
          {
            href: "/management/festival-gifting",
            label: "Festival & Gifting Manager",
            icon: Gift,
            group: "Event & Travel Management",
            isNew: true,
            showInCarousel: false,
            description: "Per-person gift limits, shopping checklist, ritual schedule and meal prep list.",
          },
          {
            href: "/management/monthly-budget",
            label: "Monthly Budget & Expense Manager",
            icon: Wallet,
            group: "Home & Finance Management",
            isNew: true,
            showInCarousel: false,
            description: "Income vs category expenses, savings goals, recurring bills and PDF/Excel export.",
          },
          {
            href: "/management/subscription-bill",
            label: "Subscription & Bill Manager",
            icon: CreditCard,
            group: "Home & Finance Management",
            isNew: true,
            showInCarousel: false,
            description: "OTT, Wi-Fi and app renewal countdowns, spend totals and cancel reminders.",
          },
          {
            href: "/management/home-shifting",
            label: "Home Shifting / Relocation Manager",
            icon: Truck,
            group: "Home & Finance Management",
            isNew: true,
            showInCarousel: false,
            description: "Room box inventory, utility transfer checklist and packer quote comparison.",
          },
          {
            href: "/management/home-renovation",
            label: "Home Renovation Manager",
            icon: Hammer,
            group: "Home & Finance Management",
            isNew: true,
            showInCarousel: false,
            description: "Room-wise trade tasks, material & labor costs, contractor contacts and milestones.",
          },
          {
            href: "/management/freelance-client",
            label: "Freelance & Client Manager",
            icon: Briefcase,
            group: "Work, Study & Career Management",
            isNew: true,
            showInCarousel: false,
            description: "Client directory, milestones, Pending/Paid/Overdue status and PDF invoice export.",
          },
          {
            href: "/management/exam-study",
            label: "Exam & Study Manager",
            icon: GraduationCap,
            group: "Work, Study & Career Management",
            isNew: true,
            showInCarousel: false,
            description: "Syllabus completion %, daily study timetable, revision log and mock score chart.",
          },
          {
            href: "/management/job-tracker",
            label: "Job Application Tracker",
            icon: Kanban,
            group: "Work, Study & Career Management",
            isNew: true,
            showInCarousel: false,
            description: "Wishlist → Applied → Interview → Offer pipeline, resume notes and follow-ups.",
          },
          {
            href: "/management/content-social",
            label: "Content & Social Media Planner",
            icon: CalendarDays,
            group: "Work, Study & Career Management",
            isNew: true,
            showInCarousel: false,
            description: "Idea bank, Idea-to-Posted workflow board and weekly YouTube/Instagram/blog calendar.",
          },
          {
            href: "/management/habit-routine",
            label: "Habit & Routine Manager",
            icon: ListChecks,
            group: "Daily Life & Health Management",
            isNew: true,
            showInCarousel: false,
            description: "Daily streaks, morning/evening routine checklists and consistency heatmap.",
          },
          {
            href: "/management/meal-grocery",
            label: "Meal & Grocery Planner",
            icon: Utensils,
            group: "Daily Life & Health Management",
            isNew: true,
            showInCarousel: false,
            description: "7-day meal schedule, auto-built grocery shopping list and weekly budget tracker.",
          },
          {
            href: "/management/workout-fitness",
            label: "Workout & Fitness Manager",
            icon: Dumbbell,
            group: "Daily Life & Health Management",
            isNew: true,
            showInCarousel: false,
            description: "Weekly split, sets/reps/weight log, body progress and live BMI integration.",
          },
          {
            href: "/management/vehicle-maintenance",
            label: "Vehicle Maintenance Manager",
            icon: Wrench,
            group: "Daily Life & Health Management",
            isNew: true,
            showInCarousel: false,
            description: "Service history, Insurance/PUC/RC expiry alerts, fuel mileage and repair tracker.",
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

export const appName = "Pryzkit";
export const appSubtitle = "All-in-One Suite";
export const appDescription =
  "One clean hub splitting into media, utilities, AI, games, and everyday tools — no sign-up needed.";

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
  if (pathname === "/donate") return { label: "Donate", icon: Heart };
  for (const section of sections) {
    for (const item of section.items) {
      if (item.href && isActivePath(pathname, item.href)) return { label: item.label, icon: item.icon };
      const child = item.children?.find((c) => isActivePath(pathname, c.href));
      if (child) return { label: child.label, parent: item.label, icon: child.icon };
    }
  }
  return { label: "Not found" };
}
