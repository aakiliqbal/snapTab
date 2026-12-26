import type { WidgetManifest } from "../../../domain/widgetContract";
import { dedupeRssItems, parseRssXml, type RssItem } from "../../../domain/rss";
import { getPermissionsApi, hostFetch } from "../../../infrastructure/extensionApi";
import {
  clearWidgetDataStore,
  deleteWidgetDataValue,
  getWidgetDataValue,
  readWidgetDataStore,
  setWidgetDataValue
} from "../../../infrastructure/widgetDataStore";

export type WidgetFeedConfig = {
  id: string;
  title: string;
  url: string;
};

export type WidgetFeedResult = {
  items: RssItem[];
  failures: Array<{ feedId: string; title: string; message: string }>;
};

export type WidgetHostBridge = {
  widgetId: string;
  storageGet: <T = unknown>(key: string) => Promise<T | undefined>;
  storageSet: (key: string, value: unknown) => Promise<void>;
  storageDelete: (key: string) => Promise<void>;
  storageSnapshot: () => Promise<Record<string, unknown>>;
  storageClear: () => Promise<void>;
  httpFetch: (url: string, options?: { responseType?: "text" | "json"; signal?: AbortSignal }) => Promise<{
    ok: boolean;
    status: number;
    text?: string;
    data?: unknown;
    error?: string;
  }>;
  fetchFeeds: (
    feeds: WidgetFeedConfig[],
    options: { maxItems: number; maxItemsPerFeed: number; refreshMinutes: number; forceRefresh?: boolean; signal?: AbortSignal }
  ) => Promise<WidgetFeedResult>;
  checkFeed: (feed: WidgetFeedConfig, signal?: AbortSignal) => Promise<{ ok: true; title?: string } | { ok: false; message: string }>;
  requestHostPermissions: (urls: string[]) => Promise<{ granted: number; denied: number }>;
  checkHostPermissions: (urls: string[]) => Promise<{ granted: number; denied: number }>;
  openSafeUrl: (url: string) => void;
  downloadTextFile: (filename: string, content: string, mimeType?: string) => void;
};

export function isOriginAllowedForWidget(url: string, manifest: WidgetManifest): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return false;
  }

  if (manifest.permissions.userDefinedOrigins) {
    return true;
  }

  const allowed = manifest.permissions.networkOrigins ?? [];
  return allowed.some((originPattern) => {
    try {
      const allowedUrl = new URL(originPattern);
      return allowedUrl.origin === parsed.origin;
    } catch {
      return false;
    }
  });
}

export function getOriginPattern(url: string): string {
  const parsed = new URL(url);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("URL must use HTTP or HTTPS.");
  }
  return `${parsed.protocol}//${parsed.hostname.replace(/\.$/, "")}/*`;
}

async function hasOriginPermission(url: string, manifest: WidgetManifest): Promise<{ ok: true } | { ok: false; message: string }> {
  const perms = getPermissionsApi();
  if (!perms || !manifest.permissions.userDefinedOrigins) {
    return { ok: true };
  }

  try {
    const pattern = getOriginPattern(url);
    const granted = await perms.contains({ origins: [pattern] });
    if (!granted) {
      return {
        ok: false,
        message: `SnapTab does not have permission to fetch ${safeHostname(url)}. Grant access in widget settings.`
      };
    }
    return { ok: true };
  } catch {
    return { ok: false, message: `Permission check failed for ${safeHostname(url)}.` };
  }
}

export function createWidgetHostBridge(manifest: WidgetManifest): WidgetHostBridge {
  const widgetId = manifest.id;

  return {
    widgetId,
    storageGet: async (key) => {
      if (manifest.permissions.storage === false) {
        throw new Error(`Widget "${widgetId}" does not declare storage permission.`);
      }
      return getWidgetDataValue(widgetId, key);
    },
    storageSet: async (key, value) => {
      if (manifest.permissions.storage === false) {
        throw new Error(`Widget "${widgetId}" does not declare storage permission.`);
      }
      await setWidgetDataValue(widgetId, key, value);
    },
    storageDelete: async (key) => {
      if (manifest.permissions.storage === false) {
        throw new Error(`Widget "${widgetId}" does not declare storage permission.`);
      }
      await deleteWidgetDataValue(widgetId, key);
    },
    storageSnapshot: () => readWidgetDataStore(widgetId),
    storageClear: () => clearWidgetDataStore(widgetId),
    httpFetch: async (url, options = {}) => {
      if (!isOriginAllowedForWidget(url, manifest)) {
        return {
          ok: false,
          status: 0,
          error: `Blocked request to undeclared origin: ${safeHostname(url)}`
        };
      }

      const permCheck = await hasOriginPermission(url, manifest);
      if (!permCheck.ok) {
        return { ok: false, status: 0, error: permCheck.message };
      }

      try {
        return await hostFetch(
          { url, responseType: options.responseType ?? "text" },
          options.signal
        );
      } catch (error) {
        if (options.signal?.aborted) {
          throw error;
        }
        return {
          ok: false,
          status: 0,
          error: error instanceof Error ? error.message : "Network request failed."
        };
      }
    },
    fetchFeeds: async (feeds, options) => {
      const failures: WidgetFeedResult["failures"] = [];
      const feedResults = await Promise.all(
        feeds.map(async (feed) => {
          const cacheKey = `feedCache:${feed.url}`;
          const cached = await getWidgetDataValue<{ fetchedAt: number; items: RssItem[] }>(widgetId, cacheKey);
          const ttlMs = Math.max(1, options.refreshMinutes) * 60_000;

          if (!options.forceRefresh && cached && Date.now() - cached.fetchedAt < ttlMs) {
            return cached.items.map((item) => ({ ...item, feedId: feed.id, feedTitle: feed.title }));
          }

          if (!isOriginAllowedForWidget(feed.url, manifest)) {
            failures.push({ feedId: feed.id, title: feed.title, message: "Origin not permitted." });
            return [];
          }

          const permCheck = await hasOriginPermission(feed.url, manifest);
          if (!permCheck.ok) {
            failures.push({ feedId: feed.id, title: feed.title, message: permCheck.message });
            return cached ? cached.items.map((item) => ({ ...item, feedId: feed.id, feedTitle: feed.title })) : [];
          }

          const response = await hostFetch({ url: feed.url, responseType: "text" }, options.signal);
          if (!response.ok || typeof response.text !== "string") {
            failures.push({
              feedId: feed.id,
              title: feed.title,
              message: response.error ?? `Feed returned ${response.status}.`
            });
            return cached ? cached.items.map((item) => ({ ...item, feedId: feed.id, feedTitle: feed.title })) : [];
          }

          try {
            const parsed = parseRssXml(response.text, feed);
            await setWidgetDataValue(widgetId, cacheKey, { fetchedAt: Date.now(), items: parsed.items }).catch(() => {});
            return parsed.items.map((item) => ({ ...item, feedId: feed.id, feedTitle: parsed.title || feed.title }));
          } catch (error) {
            failures.push({
              feedId: feed.id,
              title: feed.title,
              message: error instanceof Error ? error.message : "Invalid feed XML."
            });
            return cached ? cached.items.map((item) => ({ ...item, feedId: feed.id, feedTitle: feed.title })) : [];
          }
        })
      );

      const perFeedLimited = feedResults.flatMap((items) =>
        [...items].sort((a, b) => getItemTime(b) - getItemTime(a)).slice(0, options.maxItemsPerFeed)
      );
      const deduped = dedupeRssItems(perFeedLimited)
        .sort((a, b) => getItemTime(b) - getItemTime(a))
        .slice(0, options.maxItems);

      return { items: deduped, failures };
    },
    checkFeed: async (feed, signal) => {
      if (!isOriginAllowedForWidget(feed.url, manifest)) {
        return { ok: false, message: "Origin not permitted." };
      }

      const permCheck = await hasOriginPermission(feed.url, manifest);
      if (!permCheck.ok) {
        return { ok: false, message: permCheck.message };
      }

      try {
        const response = await hostFetch({ url: feed.url, responseType: "text" }, signal);
        if (!response.ok || typeof response.text !== "string") {
          return { ok: false, message: response.error ?? `Feed returned ${response.status}.` };
        }

        const parsed = parseRssXml(response.text, feed);
        const cacheKey = `feedCache:${feed.url}`;
        await setWidgetDataValue(widgetId, cacheKey, { fetchedAt: Date.now(), items: parsed.items }).catch(() => {});
        return { ok: true, ...(parsed.title ? { title: parsed.title } : {}) };
      } catch (error) {
        if (signal?.aborted) {
          return { ok: false, message: "Check cancelled." };
        }
        return { ok: false, message: error instanceof Error ? error.message : "Feed unavailable." };
      }
    },
    requestHostPermissions: async (urls) => {
      const perms = getPermissionsApi();
      if (!perms) {
        return { granted: urls.length, denied: 0 };
      }

      let origins: string[];
      try {
        origins = [...new Set(urls.map(getOriginPattern))];
      } catch {
        return { granted: 0, denied: urls.length };
      }

      if (origins.length === 0) {
        return { granted: 0, denied: 0 };
      }

      let granted = false;
      try {
        granted = await perms.request({ origins });
      } catch {
        granted = false;
      }

      if (granted) {
        return { granted: origins.length, denied: 0 };
      }

      const checks = await Promise.all(
        origins.map(async (origin) => {
          try {
            return await perms.contains({ origins: [origin] });
          } catch {
            return false;
          }
        })
      );
      const grantedCount = checks.filter(Boolean).length;
      return { granted: grantedCount, denied: origins.length - grantedCount };
    },
    checkHostPermissions: async (urls) => {
      const perms = getPermissionsApi();
      if (!perms) {
        return { granted: urls.length, denied: 0 };
      }

      let origins: string[];
      try {
        origins = [...new Set(urls.map(getOriginPattern))];
      } catch {
        return { granted: 0, denied: urls.length };
      }

      const checks = await Promise.all(
        origins.map(async (origin) => {
          try {
            return await perms.contains({ origins: [origin] });
          } catch {
            return false;
          }
        })
      );
      const grantedCount = checks.filter(Boolean).length;
      return { granted: grantedCount, denied: origins.length - grantedCount };
    },
    openSafeUrl: (url) => {
      try {
        const parsed = new URL(url);
        if (parsed.protocol === "https:" || parsed.protocol === "http:") {
          window.open(parsed.toString(), "_blank", "noopener,noreferrer");
        }
      } catch {
        // Ignore malformed URLs from external widgets.
      }
    },
    downloadTextFile: (filename, content, mimeType = "text/plain") => {
      const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 100) || "export.txt";
      if (!/\.(opml|xml|json|txt|csv)$/i.test(safeName)) {
        return;
      }
      const blob = new Blob([content], { type: mimeType });
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = safeName;
      link.click();
      URL.revokeObjectURL(objectUrl);
    }
  };
}

function getItemTime(item: RssItem): number {
  return item.publishedAt ? Date.parse(item.publishedAt) || 0 : 0;
}

function safeHostname(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}
