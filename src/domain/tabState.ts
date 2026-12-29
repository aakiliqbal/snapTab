import type { BrandIconId } from "./brandIcons";
import {
  DEFAULT_AI_AGENTS,
  DEFAULT_CANVAS_PAGE_ID,
  MIN_WIDGET_SPAN,
  defaultCanvasState,
  defaultWidgetVisualSettings,
  type AiAgentConfig,
  type CanvasPage,
  type CanvasState,
  type CanvasWidgets,
  type CustomSearchEngine,
  type FolderAnimation,
  type SearchMode,
  type ShortcutPageAnimation,
  type WidgetInstance,
  type WidgetPlacement,
  type WidgetVisualSettings
} from "./canvas";

export { DEFAULT_AI_AGENTS, type AiAgentConfig, type CustomSearchEngine, type SearchMode };
import { CORE_WIDGET_MANIFESTS } from "./coreWidgets";
import { defaultThemeId, isThemeId, type ThemeId } from "./themes";
import { DEFAULT_LIVE_BACKGROUND_ID, isLiveBackgroundId } from "../ui/wallpaper/liveBackgrounds";
import { isSafeHttpUrl, isValidWidgetId, type WidgetManifest } from "./widgetContract";
import {
  OFFICIAL_WIDGET_REPO_ID,
  defaultOfficialWidgetRepo,
  type WidgetRepoRecord
} from "./widgetRepo";

export type SearchProviderId = "google" | "bing" | "yahoo" | "yandex" | "duckduckgo";
export type SearchVerticalId = "web" | "images" | "news" | "video" | "maps";

export type TileId = string;

export type ShortcutIcon = {
  type: "fallback" | "image" | "brand";
  label: string;
  background: string;
  imageDataUrl?: string | null;
  imageMediaId?: string | null;
  brandIconId?: BrandIconId | null;
};

export type Shortcut = {
  kind: "shortcut";
  id: TileId;
  title: string;
  url: string;
  icon: ShortcutIcon;
};

export type Folder = {
  kind: "folder";
  id: TileId;
  title: string;
  icon: {
    type: "fallback";
    label: string;
    background: string;
  };
  childIds: TileId[];
};

export type Tile = Shortcut | Folder;

export type ShortcutPage = {
  id: string;
  tileIds: TileId[];
};

export type GridLayoutPresetId = "2x4" | "2x5" | "2x6" | "2x7" | "3x3";

export type GridLayoutSettings = {
  mode: "preset" | "custom";
  presetId: GridLayoutPresetId;
  rows: number;
  columns: number;
  columnSpacing: number;
  lineSpacing: number;
  iconSize: number;
};

export type LayoutSettings = {
  iconSize: number;
  gridGap: number;
  columns: number;
  showLabels: boolean;
  searchPosition: "top" | "center";
  hideSearchBox: boolean;
  hideSearchCategory: boolean;
  hideSearchButton: boolean;
  searchBoxSize: number;
  searchBoxRadius: number;
  searchBoxOpacity: number;
  gridLayout: GridLayoutSettings;
};

export type InstalledWidgetRecord = {
  id: string;
  installed: boolean;
  installedAt: string | null;
  repoId: string | null;
  manifest?: WidgetManifest;
  pendingSync?: boolean;
};

export type LiveWallpaperQuality = "auto" | "low" | "medium" | "high";
export type PerformanceMode = "quality" | "balanced" | "saver";

export type LiveWallpaperConfig = {
  preset?: string;
  speed?: number;
  mouseInteraction?: boolean;
  quality?: LiveWallpaperQuality;
  maxFps?: 30 | 60;
  pauseWhenInactive?: boolean;
};

export type TabState = {
  schemaVersion: 3;
  searchProvider: SearchProviderId;
  layout: LayoutSettings;
  themeId: ThemeId;
  canvas: CanvasState;
  wallpaper: {
    type: "none" | "dataUrl" | "image" | "video" | "live";
    value: string | null;
    mediaId: string | null;
    dim: number;
    blur: number;
    liveConfig?: LiveWallpaperConfig;
  };
  /** Global opacity multiplier (0-100) applied to every widget background. */
  widgetOpacity: number;
  /** Global hex background color applied to every widget (individual widgets can override). */
  widgetColor: string;
  /** Automatically match global widget surface and gradient accent colors to the active wallpaper. */
  dynamicWidgetColor: boolean;
  /** Global performance & battery preset controlling live wallpaper resolution, FPS, blur, and motion. */
  performanceMode: PerformanceMode;
  tiles: Record<TileId, Tile>;
  pages: ShortcutPage[];
  widgetRepos: WidgetRepoRecord[];
  installedWidgets: Record<string, InstalledWidgetRecord>;
};

type LegacyShortcut = Omit<Shortcut, "kind"> & { kind?: "shortcut" };

type LegacyFolder = Omit<Folder, "kind" | "childIds"> & {
  kind?: "folder";
  quickLinks: LegacyShortcut[];
};

type LegacyTopLevelTile = {
  type: "shortcut" | "folder";
  id: string;
};

export type LegacyTabState = Omit<TabState, "schemaVersion" | "tiles" | "pages" | "widgetRepos" | "installedWidgets"> & {
  schemaVersion: 1;
  quickLinks: LegacyShortcut[];
  folders: LegacyFolder[];
  topLevelTiles?: LegacyTopLevelTile[];
};

export type TabStateV2 = Omit<TabState, "schemaVersion" | "widgetRepos" | "installedWidgets"> & {
  schemaVersion: 2;
};

export const searchVerticals: Record<SearchVerticalId, { label: string }> = {
  web: { label: "Web" },
  images: { label: "Images" },
  news: { label: "News" },
  video: { label: "Video" },
  maps: { label: "Maps" }
};

export const searchProviders: Record<SearchProviderId, { label: string; urls: Record<SearchVerticalId, string>; url: string }> = {
  google: {
    label: "Google",
    url: "https://www.google.com/search?q=",
    urls: {
      web: "https://www.google.com/search?q=",
      images: "https://www.google.com/search?tbm=isch&q=",
      news: "https://www.google.com/search?tbm=nws&q=",
      video: "https://www.google.com/search?tbm=vid&q=",
      maps: "https://www.google.com/maps/search/"
    }
  },
  bing: {
    label: "Bing",
    url: "https://www.bing.com/search?q=",
    urls: {
      web: "https://www.bing.com/search?q=",
      images: "https://www.bing.com/images/search?q=",
      news: "https://www.bing.com/news/search?q=",
      video: "https://www.bing.com/videos/search?q=",
      maps: "https://www.bing.com/maps?q="
    }
  },
  yahoo: {
    label: "Yahoo",
    url: "https://search.yahoo.com/search?p=",
    urls: {
      web: "https://search.yahoo.com/search?p=",
      images: "https://images.search.yahoo.com/search/images?p=",
      news: "https://news.search.yahoo.com/search?p=",
      video: "https://video.search.yahoo.com/search/video?p=",
      maps: "https://maps.yahoo.com/search/?q="
    }
  },
  yandex: {
    label: "Yandex",
    url: "https://yandex.com/search/?text=",
    urls: {
      web: "https://yandex.com/search/?text=",
      images: "https://yandex.com/images/search?text=",
      news: "https://yandex.com/news/search?text=",
      video: "https://yandex.com/video/search?text=",
      maps: "https://yandex.com/maps/?text="
    }
  },
  duckduckgo: {
    label: "DuckDuckGo",
    url: "https://duckduckgo.com/?q=",
    urls: {
      web: "https://duckduckgo.com/?q=",
      images: "https://duckduckgo.com/?iax=images&ia=images&q=",
      news: "https://duckduckgo.com/?iar=news&ia=news&q=",
      video: "https://duckduckgo.com/?iax=videos&ia=videos&q=",
      maps: "https://duckduckgo.com/?iaxm=maps&ia=maps&q="
    }
  }
};

export function buildSearchUrl(providerId: SearchProviderId, verticalId: SearchVerticalId, query: string) {
  const provider = searchProviders[providerId];
  const urlPrefix = provider.urls[verticalId] ?? provider.urls.web;
  return `${urlPrefix}${encodeURIComponent(query)}`;
}

export function buildCustomSearchUrl(engine: CustomSearchEngine, query: string): string {
  const encoded = encodeURIComponent(query);
  const template = engine.urlTemplate.trim();
  const candidate = template.includes("{q}")
    ? template.replaceAll("{q}", encoded)
    : `${template}${encoded}`;
  return isSafeHttpUrl(candidate) ? candidate : "https://www.google.com/search?q=" + encoded;
}

export function createCustomEngineId(label: string, existingIds: string[] = []): string {
  const base =
    label
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 24) || "engine";
  const taken = new Set(existingIds);
  if (!taken.has(base)) {
    return base;
  }
  let index = 2;
  while (taken.has(`${base}-${index}`)) {
    index += 1;
  }
  return `${base}-${index}`;
}

export function buildAiAgentUrl(agent: AiAgentConfig, query: string): string {
  const encoded = encodeURIComponent(query);
  const template = agent.urlTemplate.trim();
  const candidate = template.includes("{q}")
    ? template.replaceAll("{q}", encoded)
    : `${template}${encoded}`;
  return isSafeHttpUrl(candidate) ? candidate : "https://www.google.com/search?q=" + encoded;
}

export function createAiAgentId(label: string, existingIds: string[] = []): string {
  const base = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24) || "agent";
  const taken = new Set(existingIds);
  if (!taken.has(base)) {
    return base;
  }
  let index = 2;
  while (taken.has(`${base}-${index}`)) {
    index += 1;
  }
  return `${base}-${index}`;
}

export const gridLayoutPresets: Record<GridLayoutPresetId, { label: string; rows: number; columns: number }> = {
  "2x4": { label: "2x4", rows: 2, columns: 4 },
  "2x5": { label: "2x5", rows: 2, columns: 5 },
  "2x6": { label: "2x6", rows: 2, columns: 6 },
  "2x7": { label: "2x7", rows: 2, columns: 7 },
  "3x3": { label: "3x3", rows: 3, columns: 3 }
};

const defaultLayout: LayoutSettings = {
  iconSize: 86,
  gridGap: 34,
  columns: 6,
  showLabels: true,
  searchPosition: "top",
  hideSearchBox: false,
  hideSearchCategory: false,
  hideSearchButton: false,
  searchBoxSize: 100,
  searchBoxRadius: 100,
  searchBoxOpacity: 96,
  gridLayout: {
    mode: "preset",
    presetId: "2x6",
    rows: 2,
    columns: 6,
    columnSpacing: 100,
    lineSpacing: 100,
    iconSize: 100
  }
};

const defaultWallpaper: TabState["wallpaper"] = {
  type: "live",
  value: DEFAULT_LIVE_BACKGROUND_ID,
  mediaId: null,
  dim: 25,
  blur: 0
};

const defaultShortcutTiles = [
  // Top-level anchors
  createImageShortcut("fmhy", "FMHY", "https://fmhy.net/", "#111827", "./icons/defaults/fmhy.png"),
  createShortcut("github", "GitHub", "https://github.com", "#181717", "github"),

  // Google
  createShortcut("docs", "Docs", "https://docs.google.com", "#4285f4", "googleDocs"),
  createShortcut("youtube", "YouTube", "https://youtube.com", "#ff0000", "youtube"),
  createShortcut("mail", "Gmail", "https://mail.google.com", "#ea4335", "gmail"),
  createShortcut("drive", "Drive", "https://drive.google.com", "#4285f4", "googleDrive"),
  createShortcut("calendar", "Calendar", "https://calendar.google.com", "#4285f4", "googleCalendar"),
  createShortcut("google", "Google", "https://www.google.com", "#4285f4", "google"),

  // Social
  createShortcut("instagram", "Instagram", "https://instagram.com", "#e4405f", "instagram"),
  createShortcut("x", "X", "https://x.com", "#000000", "x"),
  createShortcut("facebook", "Facebook", "https://facebook.com", "#0866ff", "facebook"),
  createShortcut("reddit", "Reddit", "https://reddit.com", "#ff4500", "reddit"),
  createImageShortcut("social-linkedin", "LinkedIn", "https://www.linkedin.com/", "#0a66c2", "./icons/defaults/social-linkedin.png"),
  createImageShortcut("social-discord", "Discord", "https://discord.com/app", "#5865f2", "./icons/defaults/social-discord.png"),
  createImageShortcut("social-tiktok", "TikTok", "https://www.tiktok.com/", "#000000", "./icons/defaults/social-tiktok.png"),
  createImageShortcut("social-whatsapp", "WhatsApp", "https://web.whatsapp.com/", "#25d366", "./icons/defaults/social-whatsapp.png"),

  // AI (fmhy.net/ai)
  createImageShortcut("ai-gemini", "Gemini", "https://gemini.google.com/", "#ffffff", "./icons/defaults/ai-gemini.png"),
  createImageShortcut("ai-aistudio", "AI Studio", "https://aistudio.google.com/app/prompts/new_chat", "#ffffff", "./icons/defaults/ai-aistudio.png"),
  createImageShortcut("ai-deepseek", "DeepSeek", "https://chat.deepseek.com/", "#ffffff", "./icons/defaults/ai-deepseek.png"),
  createImageShortcut("ai-qwen", "Qwen", "https://chat.qwen.ai/", "#ffffff", "./icons/defaults/ai-qwen.png"),
  createImageShortcut("ai-openwebui", "Open WebUI", "https://openwebui.com/", "#ffffff", "./icons/defaults/ai-openwebui.png"),
  createImageShortcut("ai-lmstudio", "LM Studio", "https://lmstudio.ai/", "#18181b", "./icons/defaults/ai-lmstudio.png"),

  // Privacy (fmhy.net/privacy)
  createImageShortcut("priv-ublock", "uBlock Origin", "https://ublockorigin.com/", "#ffffff", "./icons/defaults/priv-ublock.png"),
  createImageShortcut("priv-sponsorblock", "SponsorBlock", "https://sponsor.ajay.app/", "#ffffff", "./icons/defaults/priv-sponsorblock.png"),
  createImageShortcut("priv-bitwarden", "Bitwarden", "https://bitwarden.com/", "#175ddc", "./icons/defaults/priv-bitwarden.png"),
  createImageShortcut("priv-protonpass", "Proton Pass", "https://proton.me/pass", "#ffffff", "./icons/defaults/priv-protonpass.png"),
  createImageShortcut("priv-virustotal", "VirusTotal", "https://www.virustotal.com/", "#ffffff", "./icons/defaults/priv-virustotal.png"),
  createImageShortcut("priv-privacyguides", "Privacy Guides", "https://www.privacyguides.org/", "#111827", "./icons/defaults/priv-privacyguides.png"),

  // Developer (fmhy.net/developer-tools)
  createImageShortcut("dev-stackoverflow", "StackOverflow", "https://stackoverflow.com/", "#ffffff", "./icons/defaults/dev-stackoverflow.png"),
  createImageShortcut("dev-devdocs", "DevDocs", "https://devdocs.io/", "#1f2937", "./icons/defaults/dev-devdocs.png"),
  createImageShortcut("dev-devtoys", "DevToys", "https://devtoys.app/", "#0f172a", "./icons/defaults/dev-devtoys.png"),
  createImageShortcut("dev-freefordev", "Free for Dev", "https://free-for.dev/", "#ffffff", "./icons/defaults/dev-freefordev.png"),
  createImageShortcut("dev-docker", "Docker", "https://www.docker.com/", "#ffffff", "./icons/defaults/dev-docker.png"),
  createImageShortcut("dev-lobsters", "Lobsters", "https://lobste.rs/", "#ac130d", "./icons/defaults/dev-lobsters.png"),

  // Image Tools (fmhy.net/image-tools)
  createImageShortcut("img-photopea", "Photopea", "https://www.photopea.com/", "#18a497", "./icons/defaults/img-photopea.png"),
  createImageShortcut("img-pixlr", "Pixlr", "https://pixlr.com/", "#111827", "./icons/defaults/img-pixlr.png"),
  createImageShortcut("img-krita", "Krita", "https://krita.org/en/", "#ffffff", "./icons/defaults/img-krita.png"),
  createImageShortcut("img-inkscape", "Inkscape", "https://inkscape.org/", "#ffffff", "./icons/defaults/img-inkscape.png"),
  createImageShortcut("img-upscayl", "Upscayl", "https://upscayl.org/", "#1e1b4b", "./icons/defaults/img-upscayl.png"),
  createImageShortcut("img-ezgif", "EZGif", "https://ezgif.com/", "#ffffff", "./icons/defaults/img-ezgif.png"),

  // Audio (fmhy.net/audio)
  createImageShortcut("aud-ytmusic", "YT Music", "https://music.youtube.com/", "#ff0000", "./icons/defaults/aud-ytmusic.png"),
  createImageShortcut("aud-soundcloud", "SoundCloud", "https://soundcloud.com/", "#ff5500", "./icons/defaults/aud-soundcloud.png"),
  createImageShortcut("aud-pocketcasts", "Pocket Casts", "https://pocketcasts.com/", "#f43e37", "./icons/defaults/aud-pocketcasts.png"),
  createImageShortcut("aud-nts", "NTS Radio", "https://www.nts.live/", "#000000", "./icons/defaults/aud-nts.png"),
  createImageShortcut("aud-listennotes", "Listen Notes", "https://www.listennotes.com/", "#ffffff", "./icons/defaults/aud-listennotes.png"),
  createImageShortcut("aud-setlist", "setlist.fm", "https://www.setlist.fm/", "#76a72a", "./icons/defaults/aud-setlist.png"),

  // Reading (fmhy.net/reading)
  createImageShortcut("read-gutenberg", "Gutenberg", "https://www.gutenberg.org/", "#ffffff", "./icons/defaults/read-gutenberg.png"),
  createImageShortcut("read-readest", "Readest", "https://readest.com/", "#ffffff", "./icons/defaults/read-readest.png"),
  createImageShortcut("read-calibre", "calibre", "https://calibre-ebook.com/", "#ffffff", "./icons/defaults/read-calibre.png"),
  createImageShortcut("read-koreader", "KOReader", "https://koreader.rocks/", "#1f2937", "./icons/defaults/read-koreader.png"),
  createImageShortcut("read-koodo", "Koodo", "https://www.koodoreader.com/", "#ffffff", "./icons/defaults/read-koodo.png"),
  createImageShortcut("read-gbooks", "Google Books", "https://play.google.com/books", "#ffffff", "./icons/defaults/read-gbooks.ico"),

  // Education (fmhy.net/educational)
  createImageShortcut("edu-khan", "Khan Academy", "https://www.khanacademy.org/", "#14bf96", "./icons/defaults/edu-khan.png"),
  createImageShortcut("edu-mitocw", "MIT OCW", "https://ocw.mit.edu/", "#ffffff", "./icons/defaults/edu-mitocw.png"),
  createImageShortcut("edu-edx", "edX", "https://www.edx.org/", "#ffffff", "./icons/defaults/edu-edx.png"),
  createImageShortcut("edu-classcentral", "Class Central", "https://www.classcentral.com/", "#1e293b", "./icons/defaults/edu-classcentral.png"),
  createImageShortcut("edu-garts", "Google Arts", "https://artsandculture.google.com/", "#ffffff", "./icons/defaults/edu-garts.png"),
  createImageShortcut("edu-met", "The Met", "https://www.metmuseum.org/art/collection", "#e4002b", "./icons/defaults/edu-met.png"),

  // Gaming (fmhy.net/gaming & fmhy.net/gaming-tools)
  createImageShortcut("game-itch", "itch.io", "https://itch.io/", "#fa5c5c", "./icons/defaults/game-itch.svg"),
  createImageShortcut("game-playnite", "Playnite", "https://playnite.link/", "#1e1b4b", "./icons/defaults/game-playnite.png"),
  createImageShortcut("game-heroic", "Heroic", "https://heroicgameslauncher.com/", "#0f172a", "./icons/defaults/game-heroic.png"),
  createImageShortcut("game-pcgw", "PCGamingWiki", "https://www.pcgamingwiki.com/", "#1f3a60", "./icons/defaults/game-pcgw.png"),
  createImageShortcut("game-hltb", "HowLongToBeat", "https://howlongtobeat.com/", "#1e293b", "./icons/defaults/game-hltb.png"),
  createImageShortcut("game-itad", "IsThereAnyDeal", "https://isthereanydeal.com/", "#1f2937", "./icons/defaults/game-itad.png"),

  // File & Text Tools (fmhy.net/file-tools & fmhy.net/text-tools)
  createImageShortcut("tool-vert", "VERT", "https://vert.sh/", "#0f172a", "./icons/defaults/tool-vert.png"),
  createImageShortcut("tool-deepl", "DeepL", "https://www.deepl.com/translator", "#0f2b46", "./icons/defaults/tool-deepl.png"),
  createImageShortcut("tool-cyberchef", "CyberChef", "https://gchq.github.io/CyberChef/", "#1e293b", "./icons/defaults/tool-cyberchef.png"),
  createImageShortcut("tool-syncthing", "Syncthing", "https://syncthing.net/", "#0891d1", "./icons/defaults/tool-syncthing.png"),
  createImageShortcut("tool-privatebin", "PrivateBin", "https://privatebin.net/", "#111827", "./icons/defaults/tool-privatebin.png"),
  createImageShortcut("tool-fast", "Fast.com", "https://fast.com/", "#ffffff", "./icons/defaults/tool-fast.png"),

  // Design Assets (fmhy.net/storage)
  createImageShortcut("des-iconify", "Iconify", "https://iconify.design/", "#ffffff", "./icons/defaults/des-iconify.png"),
  createImageShortcut("des-svgrepo", "SVG Repo", "https://www.svgrepo.com/", "#ffffff", "./icons/defaults/des-svgrepo.png"),
  createImageShortcut("des-svgl", "SVGL", "https://svgl.app/", "#18181b", "./icons/defaults/des-svgl.png"),
  createImageShortcut("des-drawio", "draw.io", "https://www.drawio.com/", "#ffffff", "./icons/defaults/des-drawio.png"),
  createImageShortcut("des-shots", "shots.so", "https://shots.so/", "#111827", "./icons/defaults/des-shots.png"),
  createImageShortcut("des-rawgraphs", "RAWGraphs", "https://app.rawgraphs.io/", "#ffffff", "./icons/defaults/des-rawgraphs.png")
];

const defaultFolders: Folder[] = [
  {
    kind: "folder",
    id: "google-folder",
    title: "Google",
    icon: { type: "fallback", label: "G", background: "#4285f4" },
    childIds: ["docs", "youtube", "mail", "drive", "calendar", "google"]
  },
  {
    kind: "folder",
    id: "social-folder",
    title: "Social",
    icon: { type: "fallback", label: "S", background: "#e11d48" },
    childIds: [
      "instagram",
      "x",
      "facebook",
      "reddit",
      "social-linkedin",
      "social-discord",
      "social-tiktok",
      "social-whatsapp"
    ]
  },
  {
    kind: "folder",
    id: "ai-folder",
    title: "AI",
    icon: { type: "fallback", label: "A", background: "#6366f1" },
    childIds: ["ai-gemini", "ai-aistudio", "ai-deepseek", "ai-qwen", "ai-openwebui", "ai-lmstudio"]
  },
  {
    kind: "folder",
    id: "privacy-folder",
    title: "Privacy",
    icon: { type: "fallback", label: "P", background: "#0ea5e9" },
    childIds: ["priv-ublock", "priv-sponsorblock", "priv-bitwarden", "priv-protonpass", "priv-virustotal", "priv-privacyguides"]
  },
  {
    kind: "folder",
    id: "developer-folder",
    title: "Developer",
    icon: { type: "fallback", label: "D", background: "#334155" },
    childIds: ["dev-stackoverflow", "dev-devdocs", "dev-devtoys", "dev-freefordev", "dev-docker", "dev-lobsters"]
  },
  {
    kind: "folder",
    id: "image-tools-folder",
    title: "Image Tools",
    icon: { type: "fallback", label: "I", background: "#ec4899" },
    childIds: ["img-photopea", "img-pixlr", "img-krita", "img-inkscape", "img-upscayl", "img-ezgif"]
  },
  {
    kind: "folder",
    id: "audio-folder",
    title: "Audio",
    icon: { type: "fallback", label: "M", background: "#f97316" },
    childIds: ["aud-ytmusic", "aud-soundcloud", "aud-pocketcasts", "aud-nts", "aud-listennotes", "aud-setlist"]
  },
  {
    kind: "folder",
    id: "reading-folder",
    title: "Reading",
    icon: { type: "fallback", label: "R", background: "#14b8a6" },
    childIds: ["read-gutenberg", "read-readest", "read-calibre", "read-koreader", "read-koodo", "read-gbooks"]
  },
  {
    kind: "folder",
    id: "education-folder",
    title: "Education",
    icon: { type: "fallback", label: "E", background: "#10b981" },
    childIds: ["edu-khan", "edu-mitocw", "edu-edx", "edu-classcentral", "edu-garts", "edu-met"]
  },
  {
    kind: "folder",
    id: "gaming-folder",
    title: "Gaming",
    icon: { type: "fallback", label: "G", background: "#8b5cf6" },
    childIds: ["game-itch", "game-playnite", "game-heroic", "game-pcgw", "game-hltb", "game-itad"]
  },
  {
    kind: "folder",
    id: "web-tools-folder",
    title: "File & Text",
    icon: { type: "fallback", label: "T", background: "#06b6d4" },
    childIds: ["tool-vert", "tool-deepl", "tool-cyberchef", "tool-syncthing", "tool-privatebin", "tool-fast"]
  },
  {
    kind: "folder",
    id: "design-folder",
    title: "Design",
    icon: { type: "fallback", label: "S", background: "#f43f5e" },
    childIds: ["des-iconify", "des-svgrepo", "des-svgl", "des-drawio", "des-shots", "des-rawgraphs"]
  }
];

export const defaultInstalledWidgets: Record<string, InstalledWidgetRecord> = {
  search: {
    id: "search",
    installed: true,
    installedAt: null,
    repoId: null,
    manifest: CORE_WIDGET_MANIFESTS.search
  },
  shortcutGrid: {
    id: "shortcutGrid",
    installed: true,
    installedAt: null,
    repoId: null,
    manifest: CORE_WIDGET_MANIFESTS.shortcutGrid
  }
};

export const defaultWidgetRepos: WidgetRepoRecord[] = [{ ...defaultOfficialWidgetRepo }];

export const defaultTabState: TabState = {
  schemaVersion: 3,
  searchProvider: "google",
  layout: defaultLayout,
  themeId: defaultThemeId,
  canvas: defaultCanvasState,
  wallpaper: defaultWallpaper,
  widgetOpacity: 100,
  widgetColor: "#0f172a",
  dynamicWidgetColor: false,
  performanceMode: "balanced",
  tiles: Object.fromEntries([...defaultShortcutTiles, ...defaultFolders].map((tile) => [tile.id, tile])),
  pages: [
    {
      id: "page-1",
      tileIds: [
        "fmhy",
        "github",
        "google-folder",
        "social-folder",
        "ai-folder",
        "privacy-folder",
        "developer-folder",
        "image-tools-folder",
        "audio-folder",
        "reading-folder",
        "education-folder",
        "gaming-folder"
      ]
    },
    {
      id: "page-2",
      tileIds: [
        "web-tools-folder",
        "design-folder"
      ]
    }
  ],
  widgetRepos: defaultWidgetRepos,
  installedWidgets: defaultInstalledWidgets
};

export function createImageShortcut(
  id: string,
  title: string,
  url: string,
  background: string,
  imageDataUrl: string
): Shortcut {
  return {
    kind: "shortcut",
    id,
    title,
    url,
    icon: {
      type: "image",
      label: title.slice(0, 1).toUpperCase(),
      background,
      imageDataUrl,
      imageMediaId: null,
      brandIconId: null
    }
  };
}

export function createShortcut(
  id: string,
  title: string,
  url: string,
  background: string,
  brandIconId?: BrandIconId
): Shortcut {
  return {
    kind: "shortcut",
    id,
    title,
    url,
    icon: {
      type: brandIconId ? "brand" : "fallback",
      label: title.slice(0, 1).toUpperCase(),
      background,
      imageMediaId: null,
      brandIconId: brandIconId ?? null
    }
  };
}

export function migrateLegacyTabState(value: Partial<LegacyTabState> | null | undefined): TabState {
  if (!value) {
    return defaultTabState;
  }

  const legacyShortcuts = Array.isArray(value.quickLinks) ? value.quickLinks : [];
  const legacyFolders = Array.isArray(value.folders) ? value.folders : [];
  const tiles: Record<TileId, Tile> = {};

  for (const shortcut of legacyShortcuts) {
    if (isLegacyShortcut(shortcut)) {
      tiles[shortcut.id] = toShortcut(shortcut);
    }
  }

  for (const folder of legacyFolders) {
    if (!isLegacyFolder(folder)) {
      continue;
    }

    const childIds: TileId[] = [];
    for (const child of folder.quickLinks) {
      if (!isLegacyShortcut(child)) {
        continue;
      }

      const shortcut = toShortcut(child);
      tiles[shortcut.id] = shortcut;
      childIds.push(shortcut.id);
    }

    tiles[folder.id] = {
      kind: "folder",
      id: folder.id,
      title: folder.title,
      icon: folder.icon,
      childIds
    };
  }

  const tileIds = normalizeLegacyTopLevelTileIds(value.topLevelTiles, legacyShortcuts, legacyFolders, tiles);

  return normalizeTabState({
    ...defaultTabState,
    ...value,
    schemaVersion: 3,
    layout: {
      ...defaultTabState.layout,
      ...(value.layout ?? {}),
      gridLayout: normalizeGridLayout(value.layout?.gridLayout, value.layout)
    },
    canvas: normalizeCanvasState(value.canvas, value),
    wallpaper: normalizeWallpaper(value.wallpaper),
    tiles,
    pages: [{ id: "page-1", tileIds }]
  });
}

export function migrateV2ToV3State(value: Partial<TabStateV2>): TabState {
  const normalized = normalizeTabState({
    ...(value as unknown as Partial<TabState>),
    schemaVersion: 3
  });

  // Preserve any legacy v2 external widgets (weather, dateTime, rss) as pending sync so zero user data is lost.
  const installedWidgets: Record<string, InstalledWidgetRecord> = { ...normalized.installedWidgets };
  for (const widgetId of Object.keys(normalized.canvas.widgets)) {
    if (widgetId === "search" || widgetId === "shortcutGrid") {
      continue;
    }

    if (!installedWidgets[widgetId]) {
      installedWidgets[widgetId] = {
        id: widgetId,
        installed: true,
        installedAt: null,
        repoId: OFFICIAL_WIDGET_REPO_ID,
        pendingSync: true
      };
    }
  }

  return {
    ...normalized,
    schemaVersion: 3,
    installedWidgets
  };
}

export function normalizeTabState(value: Partial<TabState> & { schemaVersion?: number }): TabState {
  const tiles = isRecord(value.tiles) ? normalizeTiles(value.tiles) : defaultTabState.tiles;
  const pages = normalizeShortcutPages(value.pages, tiles);
  const canvas = normalizeCanvasState(value.canvas, value);
  const widgetRepos = normalizeWidgetRepos(value.widgetRepos);
  const installedWidgets = normalizeInstalledWidgets(value.installedWidgets, canvas.widgets);

  return {
    ...defaultTabState,
    ...value,
    schemaVersion: 3,
    searchProvider: isSearchProviderId(value.searchProvider) ? value.searchProvider : defaultTabState.searchProvider,
    themeId: isThemeId(value.themeId) ? value.themeId : defaultTabState.themeId,
    layout: {
      ...defaultTabState.layout,
      ...(value.layout ?? {}),
      gridLayout: normalizeGridLayout(value.layout?.gridLayout, value.layout)
    },
    canvas,
    wallpaper: normalizeWallpaper(value.wallpaper),
    widgetOpacity: clampInteger(value.widgetOpacity, 0, 100, defaultTabState.widgetOpacity),
    widgetColor: isHexColor(value.widgetColor) ? value.widgetColor.toLowerCase() : defaultTabState.widgetColor,
    dynamicWidgetColor: typeof value.dynamicWidgetColor === "boolean" ? value.dynamicWidgetColor : false,
    performanceMode:
      value.performanceMode === "quality" || value.performanceMode === "balanced" || value.performanceMode === "saver"
        ? value.performanceMode
        : defaultTabState.performanceMode,
    tiles,
    pages,
    widgetRepos,
    installedWidgets
  };
}

function normalizeWidgetRepos(value: unknown): WidgetRepoRecord[] {
  const repos: WidgetRepoRecord[] = [];
  const seenUrls = new Set<string>();
  const seenIds = new Set<string>();

  if (Array.isArray(value)) {
    for (const item of value) {
      if (!isRecord(item) || typeof item.url !== "string" || !isSafeHttpUrl(item.url, true)) {
        continue;
      }

      if (seenUrls.has(item.url)) {
        continue;
      }

      const id =
        typeof item.id === "string" && isValidWidgetId(item.id) && !seenIds.has(item.id)
          ? item.id
          : `repo-${repos.length + 1}`;
      seenUrls.add(item.url);
      seenIds.add(id);

      repos.push({
        id,
        url: item.url,
        name: typeof item.name === "string" && item.name.trim() ? item.name.trim().slice(0, 80) : id,
        ...(typeof item.description === "string" ? { description: item.description.slice(0, 280) } : {}),
        ...(typeof item.homepage === "string" && isSafeHttpUrl(item.homepage, true) ? { homepage: item.homepage } : {}),
        enabled: typeof item.enabled === "boolean" ? item.enabled : true,
        isDefault: item.isDefault === true || id === OFFICIAL_WIDGET_REPO_ID,
        lastFetchedAt: typeof item.lastFetchedAt === "string" ? item.lastFetchedAt : null,
        lastError: typeof item.lastError === "string" ? item.lastError : null
      });
    }
  }

  // Always ensure the default official repository exists so users can fetch official widgets out of the box.
  if (!repos.some((repo) => repo.id === OFFICIAL_WIDGET_REPO_ID || repo.isDefault)) {
    repos.unshift({ ...defaultOfficialWidgetRepo });
  }

  return repos;
}

function normalizeInstalledWidgets(
  value: unknown,
  canvasWidgets: CanvasWidgets
): Record<string, InstalledWidgetRecord> {
  const records: Record<string, InstalledWidgetRecord> = {
    search: {
      id: "search",
      installed: true,
      installedAt: null,
      repoId: null,
      manifest: CORE_WIDGET_MANIFESTS.search
    },
    shortcutGrid: {
      id: "shortcutGrid",
      installed: true,
      installedAt: null,
      repoId: null,
      manifest: CORE_WIDGET_MANIFESTS.shortcutGrid
    }
  };

  if (isRecord(value)) {
    for (const [key, raw] of Object.entries(value)) {
      if (key === "search" || key === "shortcutGrid" || !isValidWidgetId(key) || !isRecord(raw)) {
        continue;
      }

      const manifest = isRecord(raw.manifest) ? (raw.manifest as unknown as WidgetManifest) : undefined;
      records[key] = {
        id: key,
        installed: typeof raw.installed === "boolean" ? raw.installed : true,
        installedAt: typeof raw.installedAt === "string" ? raw.installedAt : null,
        repoId: typeof raw.repoId === "string" ? raw.repoId : null,
        ...(manifest ? { manifest } : {}),
        ...(raw.pendingSync === true ? { pendingSync: true } : {})
      };
    }
  }

  // Keep records for any external widgets already stored on the canvas (e.g., from a v2 backup or migration).
  for (const widgetId of Object.keys(canvasWidgets)) {
    if (widgetId === "search" || widgetId === "shortcutGrid" || records[widgetId]) {
      continue;
    }

    records[widgetId] = {
      id: widgetId,
      installed: true,
      installedAt: null,
      repoId: OFFICIAL_WIDGET_REPO_ID,
      pendingSync: true
    };
  }

  return records;
}

function normalizeWallpaper(value: unknown): TabState["wallpaper"] {
  const record = isRecord(value) ? value : {};
  const dim = clampInteger(record.dim, 0, 80, defaultTabState.wallpaper.dim);
  const blur = clampInteger(record.blur, 0, 24, defaultTabState.wallpaper.blur);
  const mediaId = typeof record.mediaId === "string" && record.mediaId ? record.mediaId : null;
  const dataUrl = typeof record.value === "string" && record.value ? record.value : null;

  if (record.type === "live") {
    const resolvedId = isLiveBackgroundId(record.value) ? record.value : DEFAULT_LIVE_BACKGROUND_ID;
    const rawConfig = isRecord(record.liveConfig) ? record.liveConfig : {};
    const liveConfig: LiveWallpaperConfig = {};
    if (typeof rawConfig.preset === "string" && rawConfig.preset.trim() && resolvedId === record.value) {
      liveConfig.preset = rawConfig.preset.trim().slice(0, 40);
    }
    if (typeof rawConfig.speed === "number" && Number.isFinite(rawConfig.speed)) {
      liveConfig.speed = Math.min(2.5, Math.max(0.2, Number(rawConfig.speed.toFixed(2))));
    }
    if (typeof rawConfig.mouseInteraction === "boolean") {
      liveConfig.mouseInteraction = rawConfig.mouseInteraction;
    }
    if (
      rawConfig.quality === "auto" ||
      rawConfig.quality === "low" ||
      rawConfig.quality === "medium" ||
      rawConfig.quality === "high"
    ) {
      liveConfig.quality = rawConfig.quality;
    }
    if (rawConfig.maxFps === 30 || rawConfig.maxFps === 60) {
      liveConfig.maxFps = rawConfig.maxFps;
    }
    if (typeof rawConfig.pauseWhenInactive === "boolean") {
      liveConfig.pauseWhenInactive = rawConfig.pauseWhenInactive;
    }
    return {
      type: "live",
      value: resolvedId,
      mediaId: null,
      dim,
      blur,
      ...(Object.keys(liveConfig).length > 0 ? { liveConfig } : {})
    };
  }

  if (record.type === "dataUrl" && dataUrl) {
    return { type: "dataUrl", value: dataUrl, mediaId, dim, blur };
  }

  if ((record.type === "image" || record.type === "video") && mediaId) {
    return { type: record.type, value: null, mediaId, dim, blur };
  }

  if ((record.type === "image" || record.type === "video") && !mediaId && dataUrl && isSafeHttpUrl(dataUrl)) {
    return { type: record.type, value: dataUrl, mediaId: null, dim, blur };
  }

  if (record.type === "dataUrl" && mediaId) {
    return { type: "image", value: null, mediaId, dim, blur };
  }

  return { type: "none", value: null, mediaId: null, dim, blur };
}

export function normalizeCanvasState(
  value: unknown,
  fallbackState?: { layout?: Partial<LayoutSettings>; searchProvider?: SearchProviderId }
): CanvasState {
  const fallback = defaultTabState.canvas;
  const legacyLayout = fallbackState?.layout;
  const legacySearchProvider = isSearchProviderId(fallbackState?.searchProvider)
    ? fallbackState.searchProvider
    : fallback.widgets.search.settings.searchProvider;

  if (!isRecord(value)) {
    return {
      ...fallback,
      widgets: {
        search: {
          ...fallback.widgets.search,
          enabled: legacyLayout?.hideSearchBox === true ? false : fallback.widgets.search.enabled,
          settings: {
            ...fallback.widgets.search.settings,
            searchProvider: legacySearchProvider,
            showProviderTabs: legacyLayout?.hideSearchCategory === true ? false : fallback.widgets.search.settings.showProviderTabs,
            showSearchMark: legacyLayout?.hideSearchButton === true ? false : fallback.widgets.search.settings.showSearchMark,
            opacity: clampInteger(legacyLayout?.searchBoxOpacity, 0, 100, fallback.widgets.search.settings.opacity),
            radius: clampInteger(legacyLayout?.searchBoxRadius, 0, 100, fallback.widgets.search.settings.radius)
          }
        },
        shortcutGrid: {
          ...fallback.widgets.shortcutGrid,
          settings: {
            ...fallback.widgets.shortcutGrid.settings,
            iconSize: clampInteger(legacyLayout?.gridLayout?.iconSize, 50, 220, fallback.widgets.shortcutGrid.settings.iconSize),
            columnSpacing: clampInteger(
              legacyLayout?.gridLayout?.columnSpacing,
              0,
              100,
              fallback.widgets.shortcutGrid.settings.columnSpacing
            ),
            lineSpacing: clampInteger(
              legacyLayout?.gridLayout?.lineSpacing,
              0,
              100,
              fallback.widgets.shortcutGrid.settings.lineSpacing
            ),
            showLabels: legacyLayout?.showLabels ?? fallback.widgets.shortcutGrid.settings.showLabels
          }
        }
      }
    };
  }

  const rawWidgets = isRecord(value.widgets) ? value.widgets : {};
  const widgets: CanvasWidgets = {
    search: normalizeSearchWidget(rawWidgets.search, fallback.widgets.search, legacySearchProvider),
    shortcutGrid: normalizeShortcutGridWidget(rawWidgets.shortcutGrid, fallback.widgets.shortcutGrid)
  };

  for (const [widgetId, rawWidget] of Object.entries(rawWidgets)) {
    if (widgetId === "search" || widgetId === "shortcutGrid" || !isValidWidgetId(widgetId)) {
      continue;
    }

    const normalized = normalizeDynamicWidget(widgetId, rawWidget);
    if (normalized) {
      widgets[widgetId] = normalized;
    }
  }

  const pages = normalizeCanvasPages(value.pages);
  const homePageId =
    typeof value.homePageId === "string" && pages.some((page) => page.id === value.homePageId)
      ? value.homePageId
      : pages[0].id;
  const pageAnimation = isShortcutPageAnimation(value.pageAnimation)
    ? value.pageAnimation
    : fallback.pageAnimation;

  const ensureValidPageId = (widget: WidgetInstance) => {
    if (widget.placement.pageId && !pages.some((page) => page.id === widget.placement.pageId)) {
      widget.placement.pageId = homePageId;
    }
  };
  ensureValidPageId(widgets.search);
  ensureValidPageId(widgets.shortcutGrid);
  for (const [id, widget] of Object.entries(widgets)) {
    if (id !== "search" && id !== "shortcutGrid" && widget) {
      ensureValidPageId(widget);
    }
  }

  return {
    targetCellSize: clampInteger(value.targetCellSize, 48, 72, fallback.targetCellSize),
    pages,
    homePageId,
    pageAnimation,
    showPageDots: typeof value.showPageDots === "boolean" ? value.showPageDots : fallback.showPageDots,
    widgets
  };
}

function normalizeCanvasPages(value: unknown): CanvasPage[] {
  if (!Array.isArray(value)) {
    return [{ id: DEFAULT_CANVAS_PAGE_ID }];
  }

  const seen = new Set<string>();
  const pages: CanvasPage[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) {
      continue;
    }
    const id = typeof entry.id === "string" ? entry.id.trim().slice(0, 64) : "";
    if (!id || seen.has(id)) {
      continue;
    }
    seen.add(id);
    const label = typeof entry.label === "string" && entry.label.trim() ? entry.label.trim().slice(0, 32) : undefined;
    pages.push(label ? { id, label } : { id });
  }

  return pages.length > 0 ? pages : [{ id: DEFAULT_CANVAS_PAGE_ID }];
}

function normalizeDynamicWidget(widgetId: string, value: unknown): WidgetInstance | null {
  if (!isRecord(value)) {
    return null;
  }

  const rawSettings = isRecord(value.settings) ? value.settings : {};
  const visual = normalizeWidgetVisualSettings(rawSettings.visual, {
    ...defaultWidgetVisualSettings,
    showBackground: true,
    backgroundOpacity: 26,
    radius: 22,
    padding: 12
  });

  const fallbackPlacement: WidgetPlacement = { x: 0, y: 0, width: 6, height: 4, zIndex: 8 };
  return {
    type: widgetId,
    enabled: typeof value.enabled === "boolean" ? value.enabled : true,
    placement: normalizeWidgetPlacement(value.placement, fallbackPlacement),
    settings: {
      ...rawSettings,
      visual
    }
  };
}

function normalizeSearchWidget(
  value: unknown,
  fallback: CanvasState["widgets"]["search"],
  fallbackSearchProvider: SearchProviderId
): CanvasState["widgets"]["search"] {
  if (!isRecord(value)) {
    return fallback;
  }

  const settings = isRecord(value.settings) ? value.settings : {};
  const customSearchEngines = normalizeCustomSearchEngines(settings.customSearchEngines);
  const requestedCustomEngineId =
    typeof settings.activeCustomEngineId === "string" ? settings.activeCustomEngineId : null;
  const activeCustomEngineId =
    requestedCustomEngineId && customSearchEngines.some((engine) => engine.id === requestedCustomEngineId)
      ? requestedCustomEngineId
      : null;
  const aiAgents = normalizeAiAgents(settings.aiAgents, fallback.settings.aiAgents);
  const requestedAgentId = typeof settings.activeAiAgentId === "string" ? settings.activeAiAgentId : fallback.settings.activeAiAgentId;
  const activeAiAgentId = aiAgents.some((agent) => agent.id === requestedAgentId)
    ? requestedAgentId
    : (aiAgents[0]?.id ?? "gemini");

  return {
    type: "search",
    enabled: typeof value.enabled === "boolean" ? value.enabled : fallback.enabled,
    placement: {
      ...normalizeWidgetPlacement(value.placement, fallback.placement),
      height: 1
    },
    settings: {
      ...fallback.settings,
      searchProvider: isSearchProviderId(settings.searchProvider) ? settings.searchProvider : fallbackSearchProvider,
      activeCustomEngineId,
      customSearchEngines,
      enableAutocomplete:
        typeof settings.enableAutocomplete === "boolean"
          ? settings.enableAutocomplete
          : fallback.settings.enableAutocomplete,
      searchVertical: isSearchVerticalId(settings.searchVertical) ? settings.searchVertical : fallback.settings.searchVertical,
      searchMode: isSearchMode(settings.searchMode) ? settings.searchMode : fallback.settings.searchMode,
      activeAiAgentId,
      aiAgents,
      showProviderTabs:
        typeof settings.showProviderTabs === "boolean" ? settings.showProviderTabs : fallback.settings.showProviderTabs,
      showSearchMark: typeof settings.showSearchMark === "boolean" ? settings.showSearchMark : fallback.settings.showSearchMark,
      opacity: clampInteger(settings.opacity, 0, 100, fallback.settings.opacity),
      radius: clampInteger(settings.radius, 0, 100, fallback.settings.radius),
      visual: normalizeWidgetVisualSettings(settings.visual, fallback.settings.visual)
    }
  };
}

function normalizeShortcutGridWidget(
  value: unknown,
  fallback: CanvasState["widgets"]["shortcutGrid"]
): CanvasState["widgets"]["shortcutGrid"] {
  if (!isRecord(value)) {
    return fallback;
  }

  const settings = isRecord(value.settings) ? value.settings : {};
  return {
    type: "shortcutGrid",
    enabled: typeof value.enabled === "boolean" ? value.enabled : fallback.enabled,
    placement: normalizeWidgetPlacement(value.placement, fallback.placement),
    settings: {
      ...fallback.settings,
      iconSize: clampInteger(settings.iconSize, 50, 220, fallback.settings.iconSize),
      columnSpacing: clampInteger(settings.columnSpacing, 0, 100, fallback.settings.columnSpacing),
      lineSpacing: clampInteger(settings.lineSpacing, 0, 100, fallback.settings.lineSpacing),
      openInNewTab: typeof settings.openInNewTab === "boolean" ? settings.openInNewTab : fallback.settings.openInNewTab,
      showLabels: typeof settings.showLabels === "boolean" ? settings.showLabels : fallback.settings.showLabels,
      showPageDots: typeof settings.showPageDots === "boolean" ? settings.showPageDots : fallback.settings.showPageDots,
      pageAnimation: isShortcutPageAnimation(settings.pageAnimation) ? settings.pageAnimation : fallback.settings.pageAnimation,
      folderAnimation: isFolderAnimation(settings.folderAnimation) ? settings.folderAnimation : fallback.settings.folderAnimation,
      visual: normalizeWidgetVisualSettings(settings.visual, fallback.settings.visual)
    }
  };
}

function normalizeWidgetPlacement(value: unknown, fallback: WidgetPlacement): WidgetPlacement {
  if (!isRecord(value)) {
    return fallback;
  }

  const oldSearchDefault = { x: 7, y: 3, width: 20, height: 1, zIndex: 10 };
  const oldShortcutGridDefault = { x: 4, y: 6, width: 26, height: 10, zIndex: 5 };
  const previousSearchDefault = { x: 10, y: 3, width: 14, height: 1, zIndex: 10 };
  const previousShortcutGridDefault = { x: 12.5, y: 5.5, width: 9, height: 8, zIndex: 5 };
  if (
    matchesPlacement(value, oldSearchDefault) ||
    matchesPlacement(value, oldShortcutGridDefault) ||
    matchesPlacement(value, previousSearchDefault) ||
    matchesPlacement(value, previousShortcutGridDefault)
  ) {
    return fallback;
  }

  const pageId =
    typeof value.pageId === "string" && value.pageId.trim()
      ? value.pageId.trim().slice(0, 64)
      : undefined;

  return {
    x: roundPlacementNumber(clampNumber(value.x, 0, 80, fallback.x)),
    y: roundPlacementNumber(clampNumber(value.y, 0, 80, fallback.y)),
    width: roundPlacementNumber(clampNumber(value.width, MIN_WIDGET_SPAN, 80, fallback.width)),
    height: roundPlacementNumber(clampNumber(value.height, MIN_WIDGET_SPAN, 80, fallback.height)),
    zIndex: clampInteger(value.zIndex, 0, 100, fallback.zIndex),
    ...(pageId ? { pageId } : {})
  };
}

function roundPlacementNumber(value: number) {
  return Math.round(value * 1000) / 1000;
}

function matchesPlacement(value: Record<string, unknown>, placement: WidgetPlacement) {
  return (
    value.x === placement.x &&
    value.y === placement.y &&
    value.width === placement.width &&
    value.height === placement.height &&
    value.zIndex === placement.zIndex
  );
}

function normalizeWidgetVisualSettings(value: unknown, fallback: WidgetVisualSettings): WidgetVisualSettings {
  if (!isRecord(value)) {
    return fallback;
  }

  return {
    showBackground: typeof value.showBackground === "boolean" ? value.showBackground : fallback.showBackground,
    backgroundColor: typeof value.backgroundColor === "string" ? value.backgroundColor : fallback.backgroundColor,
    backgroundOpacity: clampInteger(value.backgroundOpacity, 0, 100, fallback.backgroundOpacity),
    showBorder: typeof value.showBorder === "boolean" ? value.showBorder : fallback.showBorder,
    borderColor: typeof value.borderColor === "string" ? value.borderColor : fallback.borderColor,
    borderOpacity: clampInteger(value.borderOpacity, 0, 100, fallback.borderOpacity),
    radius: clampInteger(value.radius, 0, 40, fallback.radius),
    shadow: clampInteger(value.shadow, 0, 60, fallback.shadow),
    padding: clampInteger(value.padding, 0, 40, fallback.padding)
  };
}

export function normalizeShortcutPages(value: unknown, tiles: Record<TileId, Tile>): ShortcutPage[] {
  const topLevelTileIds = new Set(
    Object.values(tiles)
      .filter((tile) => !isFolderChild(tile.id, tiles))
      .map((tile) => tile.id)
  );
  const seen = new Set<TileId>();
  const seenPageIds = new Set<string>();
  const pages: ShortcutPage[] = [];

  if (Array.isArray(value)) {
    for (const [index, page] of value.entries()) {
      if (!isRecord(page) || !Array.isArray(page.tileIds)) {
        continue;
      }

      const tileIds = page.tileIds.filter((tileId): tileId is string => {
        if (typeof tileId !== "string" || seen.has(tileId) || !topLevelTileIds.has(tileId)) {
          return false;
        }

        seen.add(tileId);
        return true;
      });

      pages.push({ id: getUniquePageId(page.id, index, seenPageIds), tileIds });
    }
  }

  for (const tileId of topLevelTileIds) {
    if (!seen.has(tileId)) {
      if (pages.length === 0) {
        pages.push({ id: "page-1", tileIds: [] });
      }
      pages[pages.length - 1].tileIds.push(tileId);
    }
  }

  return compactShortcutPages(pages);
}

export function compactShortcutPages(pages: ShortcutPage[]): ShortcutPage[] {
  const nonEmpty = pages.filter((page) => page.tileIds.length > 0);
  if (nonEmpty.length === 0) {
    return [{ id: "page-1", tileIds: [] }];
  }

  return nonEmpty;
}

function getUniquePageId(value: unknown, index: number, seenPageIds: Set<string>): string {
  const baseId = typeof value === "string" && value.trim() ? value.trim() : `page-${index + 1}`;
  let candidate = baseId;
  let counter = 2;
  while (seenPageIds.has(candidate)) {
    candidate = `page-${counter}`;
    counter += 1;
  }

  seenPageIds.add(candidate);
  return candidate;
}

function normalizeGridLayout(
  gridLayout: Partial<GridLayoutSettings> | undefined,
  layout: Partial<LayoutSettings> | undefined
): GridLayoutSettings {
  const defaultGrid = defaultTabState.layout.gridLayout;
  const presetId = isGridLayoutPresetId(gridLayout?.presetId) ? gridLayout.presetId : defaultGrid.presetId;
  const preset = gridLayoutPresets[presetId];
  const mode = gridLayout?.mode === "custom" ? "custom" : "preset";

  const rows = mode === "preset" ? preset.rows : clampInteger(gridLayout?.rows, 1, 6, defaultGrid.rows);
  const columns =
    mode === "preset"
      ? preset.columns
      : clampInteger(gridLayout?.columns ?? layout?.columns, 2, 10, defaultGrid.columns);

  return {
    mode,
    presetId,
    rows,
    columns,
    columnSpacing: clampInteger(gridLayout?.columnSpacing, 0, 100, defaultGrid.columnSpacing),
    lineSpacing: clampInteger(gridLayout?.lineSpacing, 0, 100, defaultGrid.lineSpacing),
    iconSize: clampInteger(gridLayout?.iconSize, 50, 220, defaultGrid.iconSize)
  };
}

function normalizeTiles(rawTiles: Record<string, unknown>): Record<TileId, Tile> {
  const shortcuts: Record<TileId, Shortcut> = {};
  const folders: Record<TileId, Folder> = {};

  for (const [id, tile] of Object.entries(rawTiles)) {
    if (!isRecord(tile) || typeof tile.id !== "string" || tile.id !== id) {
      continue;
    }

    if (tile.kind === "shortcut" && isValidShortcut(tile)) {
      shortcuts[id] = tile;
      continue;
    }

    if (tile.kind === "folder" && isValidFolder(tile)) {
      folders[id] = {
        ...tile,
        childIds: Array.isArray(tile.childIds) ? tile.childIds.filter((childId): childId is string => typeof childId === "string") : []
      };
    }
  }

  const tiles: Record<TileId, Tile> = { ...shortcuts };
  const assignedChildren = new Set<TileId>();

  for (const folder of Object.values(folders)) {
    const childIds: TileId[] = [];
    for (const childId of folder.childIds) {
      if (!shortcuts[childId] || assignedChildren.has(childId) || childIds.includes(childId)) {
        continue;
      }

      childIds.push(childId);
    }

    if (childIds.length >= 2) {
      for (const childId of childIds) {
        assignedChildren.add(childId);
      }
      tiles[folder.id] = {
        ...folder,
        childIds
      };
    }
  }

  return tiles;
}

function isFolderChild(tileId: TileId, tiles: Record<TileId, Tile>) {
  return Object.values(tiles).some((tile) => tile.kind === "folder" && tile.childIds.includes(tileId));
}

function normalizeLegacyTopLevelTileIds(
  topLevelTiles: LegacyTopLevelTile[] | undefined,
  legacyShortcuts: LegacyShortcut[],
  legacyFolders: LegacyFolder[],
  tiles: Record<TileId, Tile>
): TileId[] {
  const seen = new Set<TileId>();
  const tileIds: TileId[] = [];

  const pushIfValid = (id: string) => {
    if (!seen.has(id) && tiles[id] && !isFolderChild(id, tiles)) {
      seen.add(id);
      tileIds.push(id);
    }
  };

  if (Array.isArray(topLevelTiles)) {
    for (const item of topLevelTiles) {
      if (isRecord(item) && typeof item.id === "string") {
        pushIfValid(item.id);
      }
    }
  }

  for (const shortcut of legacyShortcuts) {
    if (isLegacyShortcut(shortcut)) {
      pushIfValid(shortcut.id);
    }
  }

  for (const folder of legacyFolders) {
    if (isLegacyFolder(folder)) {
      pushIfValid(folder.id);
    }
  }

  return tileIds;
}

function toShortcut(value: LegacyShortcut): Shortcut {
  return {
    kind: "shortcut",
    id: value.id,
    title: value.title,
    url: value.url,
    icon: value.icon
  };
}

function isLegacyShortcut(value: unknown): value is LegacyShortcut {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.title === "string" &&
    typeof value.url === "string" &&
    isValidShortcutIcon(value.icon)
  );
}

function isLegacyFolder(value: unknown): value is LegacyFolder {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.title === "string" &&
    isValidFallbackIcon(value.icon) &&
    Array.isArray(value.quickLinks)
  );
}

function isValidShortcut(value: Record<string, unknown>): value is Shortcut {
  return (
    typeof value.id === "string" &&
    typeof value.title === "string" &&
    typeof value.url === "string" &&
    isValidShortcutIcon(value.icon)
  );
}

function isValidFolder(value: Record<string, unknown>): value is Folder {
  return (
    typeof value.id === "string" &&
    typeof value.title === "string" &&
    isValidFallbackIcon(value.icon)
  );
}

function isValidShortcutIcon(value: unknown): value is ShortcutIcon {
  if (!isRecord(value) || typeof value.label !== "string" || typeof value.background !== "string") {
    return false;
  }

  return value.type === "fallback" || value.type === "image" || value.type === "brand";
}

function isValidFallbackIcon(value: unknown): value is Folder["icon"] {
  return (
    isRecord(value) &&
    value.type === "fallback" &&
    typeof value.label === "string" &&
    typeof value.background === "string"
  );
}

function isSearchMode(value: unknown): value is SearchMode {
  return value === "web" || value === "ai";
}

function normalizeCustomSearchEngines(value: unknown): CustomSearchEngine[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const seen = new Set<string>();
  const normalized: CustomSearchEngine[] = [];
  for (const item of value) {
    if (!isRecord(item)) {
      continue;
    }
    const id = typeof item.id === "string" ? item.id.trim() : "";
    const label = typeof item.label === "string" ? item.label.trim().slice(0, 40) : "";
    const urlTemplate = typeof item.urlTemplate === "string" ? item.urlTemplate.trim() : "";
    if (!id || !label || !urlTemplate || seen.has(id)) {
      continue;
    }
    const testUrl = urlTemplate.includes("{q}") ? urlTemplate.replaceAll("{q}", "test") : urlTemplate;
    if (!isSafeHttpUrl(testUrl)) {
      continue;
    }
    seen.add(id);
    normalized.push({ id, label, urlTemplate });
  }

  return normalized;
}

function normalizeAiAgents(value: unknown, fallback: AiAgentConfig[]): AiAgentConfig[] {
  if (!Array.isArray(value)) {
    return fallback.map((agent) => ({ ...agent }));
  }

  const seen = new Set<string>();
  const normalized: AiAgentConfig[] = [];
  for (const item of value) {
    if (!isRecord(item)) {
      continue;
    }
    const id = typeof item.id === "string" ? item.id.trim() : "";
    const label = typeof item.label === "string" ? item.label.trim().slice(0, 40) : "";
    const urlTemplate = typeof item.urlTemplate === "string" ? item.urlTemplate.trim() : "";
    if (!id || !label || !urlTemplate || seen.has(id)) {
      continue;
    }
    const testUrl = urlTemplate.includes("{q}") ? urlTemplate.replaceAll("{q}", "test") : urlTemplate;
    if (!isSafeHttpUrl(testUrl)) {
      continue;
    }
    const builtInDefaultCopy = item.builtIn === true && (id === "gemini" || id === "claude");
    const copyToClipboard =
      typeof item.copyToClipboard === "boolean" ? item.copyToClipboard : builtInDefaultCopy ? true : undefined;
    const autoSubmit = typeof item.autoSubmit === "boolean" ? item.autoSubmit : undefined;
    seen.add(id);
    normalized.push({
      id,
      label,
      urlTemplate,
      ...(typeof copyToClipboard === "boolean" ? { copyToClipboard } : {}),
      ...(typeof autoSubmit === "boolean" ? { autoSubmit } : {}),
      ...(item.builtIn === true ? { builtIn: true } : {})
    });
  }

  return normalized.length > 0 ? normalized : DEFAULT_AI_AGENTS.map((agent) => ({ ...agent }));
}

function isSearchProviderId(value: unknown): value is SearchProviderId {
  return typeof value === "string" && value in searchProviders;
}

function isSearchVerticalId(value: unknown): value is SearchVerticalId {
  return typeof value === "string" && value in searchVerticals;
}

const SHORTCUT_PAGE_ANIMATIONS = new Set<ShortcutPageAnimation>([
  "slide",
  "zoom",
  "accordion",
  "flip",
  "flipVertical",
  "depth",
  "cube",
  "cylinder",
  "stack",
  "tablet",
  "revolvingDoor",
  "inAndOut",
  "glass",
  "wipe",
  "zoomFade",
  "throw",
  "wheel",
  "fade",
  "none"
]);

const FOLDER_ANIMATIONS = new Set<FolderAnimation>([
  "spring",
  "crt",
  "genie",
  "iris",
  "unfold",
  "blinds",
  "blurFade",
  "none"
]);

function isFolderAnimation(value: unknown): value is FolderAnimation {
  return typeof value === "string" && FOLDER_ANIMATIONS.has(value as FolderAnimation);
}

function isShortcutPageAnimation(value: unknown): value is ShortcutPageAnimation {
  return typeof value === "string" && SHORTCUT_PAGE_ANIMATIONS.has(value as ShortcutPageAnimation);
}

function isGridLayoutPresetId(value: unknown): value is GridLayoutPresetId {
  return typeof value === "string" && value in gridLayoutPresets;
}

function clampInteger(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }

  return Math.min(max, Math.max(min, Math.round(value)));
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }

  return Math.min(max, Math.max(min, value));
}

function isHexColor(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value.trim());
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
