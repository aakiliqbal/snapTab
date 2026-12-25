import { isSafeHttpUrl, type WidgetCatalogEntry, type WidgetRepoIndex } from "./widgetContract";

export const OFFICIAL_WIDGET_REPO_ID = "snaptab-official";
export const OFFICIAL_WIDGET_REPO_HOMEPAGE = "https://github.com/aakiliqbal/snapTab-widgets";
export const OFFICIAL_WIDGET_REPO_URL =
  "https://raw.githubusercontent.com/aakiliqbal/snapTab-widgets/main/index.json";

export type WidgetRepoRecord = {
  id: string;
  url: string;
  name: string;
  description?: string;
  homepage?: string;
  enabled: boolean;
  isDefault: boolean;
  lastFetchedAt: string | null;
  lastError: string | null;
};

export type MergedCatalogEntry = WidgetCatalogEntry & {
  repoId: string;
  repoName: string;
  isOfficial: boolean;
};

export const defaultOfficialWidgetRepo: WidgetRepoRecord = {
  id: OFFICIAL_WIDGET_REPO_ID,
  url: OFFICIAL_WIDGET_REPO_URL,
  name: "SnapTab Official Widgets",
  description: "Official widgets maintained by SnapTab (Date & Time, Weather, Snap Feed).",
  homepage: OFFICIAL_WIDGET_REPO_HOMEPAGE,
  enabled: true,
  isDefault: true,
  lastFetchedAt: null,
  lastError: null
};

/**
 * Normalizes a user-supplied repository URL (Komikku-style):
 * - Direct HTTPS `index.json` URLs are preserved.
 * - GitHub repo URLs (`https://github.com/<owner>/<repo>`) resolve to
 *   `https://raw.githubusercontent.com/<owner>/<repo>/main/index.json`.
 * - GitHub blob URLs (`.../blob/<branch>/path.json`) convert to raw URLs.
 */
export function normalizeWidgetRepoUrl(rawInput: string, options: { allowLocalDev?: boolean } = {}): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return null;
  }

  const allowLocalDev = options.allowLocalDev ?? false;
  if (!isSafeHttpUrl(trimmed, allowLocalDev)) {
    return null;
  }

  try {
    const parsed = new URL(trimmed);

    if (parsed.hostname === "github.com" || parsed.hostname === "www.github.com") {
      const segments = parsed.pathname.split("/").filter(Boolean);
      if (segments.length >= 2) {
        const owner = segments[0];
        const repo = segments[1].replace(/\.git$/i, "");

        // https://github.com/<owner>/<repo>/blob/<branch>/<path>
        if (segments[2] === "blob" && segments.length >= 5) {
          const branch = segments[3];
          const path = segments.slice(4).join("/");
          return `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${path}`;
        }

        // https://github.com/<owner>/<repo>/tree/<branch>
        if (segments[2] === "tree" && segments.length >= 4) {
          const branch = segments[3];
          const rest = segments.slice(4).join("/");
          const suffix = rest ? `${rest.replace(/\/$/, "")}/index.json` : "index.json";
          return `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${suffix}`;
        }

        return `https://raw.githubusercontent.com/${owner}/${repo}/main/index.json`;
      }
    }

    return parsed.toString();
  } catch {
    return null;
  }
}

export function compareVersions(a: string, b: string): number {
  const parse = (value: string) =>
    value
      .replace(/^v/i, "")
      .split("-")[0]
      .split(".")
      .map((part) => Number.parseInt(part, 10))
      .map((num) => (Number.isFinite(num) ? num : 0));

  const left = parse(a);
  const right = parse(b);
  const len = Math.max(left.length, right.length);

  for (let i = 0; i < len; i += 1) {
    const l = left[i] ?? 0;
    const r = right[i] ?? 0;
    if (l > r) return 1;
    if (l < r) return -1;
  }

  return 0;
}

export function isNewerVersion(candidate: string, current: string): boolean {
  return compareVersions(candidate, current) > 0;
}

export function mergeRepoCatalogs(
  repos: WidgetRepoRecord[],
  indexesByRepoId: Record<string, WidgetRepoIndex | undefined>
): MergedCatalogEntry[] {
  const merged = new Map<string, MergedCatalogEntry>();

  // Process default/official repo first so official IDs win if duplicated by a third-party repo.
  const orderedRepos = [...repos].sort((a, b) => Number(b.isDefault) - Number(a.isDefault));

  for (const repo of orderedRepos) {
    if (!repo.enabled) {
      continue;
    }

    const index = indexesByRepoId[repo.id];
    if (!index || !Array.isArray(index.widgets)) {
      continue;
    }

    for (const widget of index.widgets) {
      if (!widget || typeof widget.id !== "string" || merged.has(widget.id)) {
        continue;
      }

      merged.set(widget.id, {
        ...widget,
        name: typeof widget.name === "string" && widget.name.trim() ? widget.name : widget.id,
        description: typeof widget.description === "string" ? widget.description : "",
        author: typeof widget.author === "string" && widget.author.trim() ? widget.author : "Unknown",
        version: typeof widget.version === "string" && widget.version.trim() ? widget.version : "0.0.0",
        repoId: repo.id,
        repoName: index.name || repo.name,
        isOfficial: repo.isDefault
      });
    }
  }

  return [...merged.values()].sort((a, b) => {
    if (a.isOfficial !== b.isOfficial) {
      return a.isOfficial ? -1 : 1;
    }
    return a.name.localeCompare(b.name);
  });
}

export function createRepoIdFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const slug = `${parsed.hostname}${parsed.pathname}`
      .toLowerCase()
      .replace(/\/index\.json$/i, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48);
    return slug || "widget-repo";
  } catch {
    return "widget-repo";
  }
}
