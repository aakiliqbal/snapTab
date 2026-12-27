import { compareVersions } from "../domain/widgetRepo";
import { getLocalStorageApi, getRuntimeApi, hostFetch } from "./extensionApi";

export const CHROME_WEB_STORE_ID = "goaapjbfhojeakbmoimclndfpikjknna";
export const CHROME_WEB_STORE_URL =
  "https://chromewebstore.google.com/detail/snaptab/goaapjbfhojeakbmoimclndfpikjknna";
export const GITHUB_RELEASES_URL = "https://github.com/aakiliqbal/snapTab/releases";
const GITHUB_RELEASES_API = "https://api.github.com/repos/aakiliqbal/snapTab/releases?per_page=5";

const UPDATE_CACHE_KEY = "snapTabUpdateCache";
const LAST_SEEN_VERSION_KEY = "snapTabLastSeenVersion";
const CACHE_TTL_MS = 6 * 60 * 60_000;

export type ChangelogCategory = "added" | "improved" | "fixed" | "other";

export type ChangelogEntry = {
  category: ChangelogCategory;
  text: string;
};

export type ReleaseSummary = {
  tag: string;
  version: string;
  name: string;
  url: string;
  publishedAt: string | null;
  entries: ChangelogEntry[];
  rawBody: string;
};

export type UpdateCache = {
  checkedAt: number;
  releases: ReleaseSummary[];
};

export type InstalledExtensionInfo = {
  version: string;
  isExtension: boolean;
  isWebStoreInstall: boolean;
};

export type UpdateCheckOutcome = {
  status: "update_available" | "no_update" | "throttled" | "unsupported";
  version?: string;
};

export function getInstalledExtensionInfo(): InstalledExtensionInfo {
  const g = globalThis as unknown as {
    chrome?: { runtime?: { id?: string; getManifest?: () => { version?: string } } };
    browser?: { runtime?: { id?: string; getManifest?: () => { version?: string } } };
  };
  const runtime = g.browser?.runtime ?? g.chrome?.runtime;
  const manifestVersion = runtime?.getManifest?.()?.version ?? "1.0.0";
  const isExtension = Boolean(runtime?.id);
  const isWebStoreInstall = runtime?.id === CHROME_WEB_STORE_ID;
  return { version: manifestVersion, isExtension, isWebStoreInstall };
}

export function isVersionNewer(candidate: string, current: string): boolean {
  return compareVersions(candidate, current) > 0;
}

function cleanMarkdownText(input: string): string {
  return input
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/\s+\([a-f0-9]{7,}\)\s*$/i, "")
    .trim();
}

export function parseReleaseBody(body: string): ChangelogEntry[] {
  const lines = body.split(/\r?\n/);
  const entries: ChangelogEntry[] = [];
  let activeCategory: ChangelogCategory = "other";

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (/^#{1,4}\s+/.test(line)) {
      const heading = line.replace(/^#{1,4}\s+/, "").toLowerCase();
      if (/feature|added|new|highlight|what'?s new/.test(heading)) {
        activeCategory = "added";
      } else if (/fix|bug|patch|hotfix/.test(heading)) {
        activeCategory = "fixed";
      } else if (/improve|enhance|perf|refactor|ui|ux|style|doc|chore|polish|update/.test(heading)) {
        activeCategory = "improved";
      } else {
        activeCategory = "other";
      }
      continue;
    }

    const bulletMatch = line.match(/^[-*]\s+(.+)$/);
    if (!bulletMatch) continue;

    const cleaned = cleanMarkdownText(bulletMatch[1]);
    if (!cleaned || cleaned.length < 4) continue;

    let category = activeCategory;
    if (/^(feat|new|add)(\([^)]+\))?:/i.test(cleaned)) category = "added";
    else if (/^(fix|bug)(\([^)]+\))?:/i.test(cleaned)) category = "fixed";
    else if (/^(perf|refactor|style|docs|chore|ci)(\([^)]+\))?:/i.test(cleaned)) category = "improved";

    const display = cleaned.replace(/^(feat|fix|perf|refactor|style|docs|chore|ci)(\([^)]+\))?:\s*/i, "").trim();
    if (display) {
      entries.push({ category, text: display });
    }
  }

  return entries.slice(0, 24);
}

type RawGitHubRelease = {
  tag_name?: string;
  name?: string;
  html_url?: string;
  published_at?: string;
  body?: string;
  draft?: boolean;
  prerelease?: boolean;
};

export async function readCachedUpdateInfo(): Promise<UpdateCache | null> {
  const storage = getLocalStorageApi();
  try {
    const raw = storage
      ? (await storage.get([UPDATE_CACHE_KEY]))[UPDATE_CACHE_KEY]
      : JSON.parse(window.localStorage.getItem(UPDATE_CACHE_KEY) || "null");
    if (
      raw &&
      typeof raw === "object" &&
      typeof (raw as UpdateCache).checkedAt === "number" &&
      Array.isArray((raw as UpdateCache).releases)
    ) {
      return raw as UpdateCache;
    }
  } catch {
    // Ignore corrupt cache.
  }
  return null;
}

async function writeCachedUpdateInfo(cache: UpdateCache): Promise<void> {
  const storage = getLocalStorageApi();
  try {
    if (storage) {
      await storage.set({ [UPDATE_CACHE_KEY]: cache });
      return;
    }
    window.localStorage.setItem(UPDATE_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage quota issues.
  }
}

export async function readLastSeenVersion(): Promise<string | null> {
  const storage = getLocalStorageApi();
  try {
    if (storage) {
      const items = await storage.get([LAST_SEEN_VERSION_KEY]);
      return typeof items[LAST_SEEN_VERSION_KEY] === "string" ? String(items[LAST_SEEN_VERSION_KEY]) : null;
    }
    return window.localStorage.getItem(LAST_SEEN_VERSION_KEY);
  } catch {
    return null;
  }
}

export async function writeLastSeenVersion(version: string): Promise<void> {
  const storage = getLocalStorageApi();
  try {
    if (storage) {
      await storage.set({ [LAST_SEEN_VERSION_KEY]: version });
      return;
    }
    window.localStorage.setItem(LAST_SEEN_VERSION_KEY, version);
  } catch {
    // Ignore storage issues.
  }
}

export async function fetchGitHubReleases(options: { force?: boolean } = {}): Promise<ReleaseSummary[]> {
  const cached = await readCachedUpdateInfo();
  if (!options.force && cached && Date.now() - cached.checkedAt < CACHE_TTL_MS && cached.releases.length > 0) {
    return cached.releases;
  }

  try {
    let data: unknown;
    try {
      const direct = await fetch(GITHUB_RELEASES_API, {
        headers: { Accept: "application/vnd.github+json" }
      });
      if (!direct.ok) throw new Error(`GitHub returned ${direct.status}`);
      data = (await direct.json()) as unknown;
    } catch {
      const proxied = await hostFetch({ url: GITHUB_RELEASES_API, responseType: "json", accept: "application/vnd.github+json" });
      if (!proxied.ok) throw new Error(proxied.error ?? "Could not check releases.");
      data = proxied.data;
    }

    if (!Array.isArray(data)) {
      return cached?.releases ?? [];
    }

    const releases: ReleaseSummary[] = (data as RawGitHubRelease[])
      .filter((r) => !r.draft && !r.prerelease && typeof r.tag_name === "string")
      .slice(0, 5)
      .map((r) => {
        const tag = r.tag_name!.trim();
        const version = tag.replace(/^v/i, "");
        const rawBody = typeof r.body === "string" ? r.body : "";
        return {
          tag,
          version,
          name: r.name?.trim() || `SnapTab ${tag}`,
          url: r.html_url || GITHUB_RELEASES_URL,
          publishedAt: r.published_at ?? null,
          entries: parseReleaseBody(rawBody),
          rawBody
        };
      });

    await writeCachedUpdateInfo({ checkedAt: Date.now(), releases });
    return releases;
  } catch {
    return cached?.releases ?? [];
  }
}

export function subscribeUpdateAvailable(callback: (version: string) => void): () => void {
  const g = globalThis as unknown as {
    chrome?: {
      runtime?: {
        onUpdateAvailable?: {
          addListener: (fn: (details: { version: string }) => void) => void;
          removeListener: (fn: (details: { version: string }) => void) => void;
        };
      };
    };
    browser?: {
      runtime?: {
        onUpdateAvailable?: {
          addListener: (fn: (details: { version: string }) => void) => void;
          removeListener: (fn: (details: { version: string }) => void) => void;
        };
      };
    };
  };
  const event = (g.browser?.runtime ?? g.chrome?.runtime)?.onUpdateAvailable;
  if (!event) return () => {};

  const handler = (details: { version: string }) => {
    if (details?.version) {
      callback(details.version);
    }
  };
  event.addListener(handler);
  return () => event.removeListener(handler);
}

export async function requestStoreUpdateCheck(): Promise<UpdateCheckOutcome> {
  const g = globalThis as unknown as {
    chrome?: {
      runtime?: {
        requestUpdateCheck?: (
          cb?: (status: "throttled" | "no_update" | "update_available", details?: { version: string }) => void
        ) => Promise<{ status: "throttled" | "no_update" | "update_available"; version?: string }> | void;
      };
    };
  };
  const fn = g.chrome?.runtime?.requestUpdateCheck;
  if (!fn) {
    return { status: "unsupported" };
  }

  return new Promise<UpdateCheckOutcome>((resolve) => {
    let settled = false;
    const finish = (outcome: UpdateCheckOutcome) => {
      if (settled) return;
      settled = true;
      resolve(outcome);
    };

    try {
      const maybePromise = fn((status, details) => {
        finish({ status, version: details?.version });
      });
      if (maybePromise && typeof maybePromise.then === "function") {
        maybePromise.then(
          (res) => finish({ status: res.status, version: res.version }),
          () => finish({ status: "unsupported" })
        );
      }
    } catch {
      finish({ status: "unsupported" });
    }
  });
}

export function reloadExtensionToUpdate(): void {
  const runtime = getRuntimeApi();
  const g = globalThis as unknown as {
    chrome?: { runtime?: { reload?: () => void } };
    browser?: { runtime?: { reload?: () => void } };
  };
  const reload = (g.browser?.runtime ?? g.chrome?.runtime)?.reload;
  if (reload) {
    reload();
  } else if (runtime) {
    window.location.reload();
  }
}
