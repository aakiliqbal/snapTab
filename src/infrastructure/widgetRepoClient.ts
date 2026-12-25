import {
  isSafeHttpUrl,
  validateRepoIndex,
  validateWidgetManifest,
  type WidgetManifest,
  type WidgetRepoIndex
} from "../domain/widgetContract";
import { normalizeWidgetRepoUrl, type WidgetRepoRecord } from "../domain/widgetRepo";
import { getLocalStorageApi, hostFetch } from "./extensionApi";

const REPO_CACHE_KEY = "snapTabWidgetRepoCache";
const FETCH_TIMEOUT_MS = 10_000;

export type RepoCatalogCache = Record<string, WidgetRepoIndex>;

export type RepoFetchOutcome = {
  repoId: string;
  ok: true;
  index: WidgetRepoIndex;
  fetchedAt: string;
} | {
  repoId: string;
  ok: false;
  error: string;
};

function isLoopbackAllowed(): boolean {
  // Browsers treat localhost / 127.0.0.1 as secure contexts for local widget development.
  return true;
}

function sanitizeCachedIndexes(raw: unknown): RepoCatalogCache {
  if (!isRecord(raw)) {
    return {};
  }
  const clean: RepoCatalogCache = {};
  for (const [repoId, entry] of Object.entries(raw)) {
    if (isRecord(entry) && Array.isArray(entry.widgets)) {
      clean[repoId] = entry as WidgetRepoIndex;
    }
  }
  return clean;
}

export async function readCachedRepoIndexes(): Promise<RepoCatalogCache> {
  const storage = getLocalStorageApi();
  if (storage) {
    try {
      const items = await storage.get([REPO_CACHE_KEY]);
      return sanitizeCachedIndexes(items[REPO_CACHE_KEY]);
    } catch {
      return {};
    }
  }

  try {
    const raw = window.localStorage.getItem(REPO_CACHE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    return sanitizeCachedIndexes(parsed);
  } catch {
    return {};
  }
}

export async function writeCachedRepoIndexes(cache: RepoCatalogCache): Promise<void> {
  const storage = getLocalStorageApi();
  if (storage) {
    await storage.set({ [REPO_CACHE_KEY]: cache });
    return;
  }

  window.localStorage.setItem(REPO_CACHE_KEY, JSON.stringify(cache));
}

export async function fetchRepoIndex(rawUrl: string, signal?: AbortSignal): Promise<
  { ok: true; url: string; index: WidgetRepoIndex } | { ok: false; error: string }
> {
  const allowLocalDev = isLoopbackAllowed();
  const normalizedUrl = normalizeWidgetRepoUrl(rawUrl, { allowLocalDev });
  if (!normalizedUrl) {
    return { ok: false, error: "Enter a valid HTTPS repository or GitHub URL." };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  const onAbort = () => controller.abort();
  signal?.addEventListener("abort", onAbort, { once: true });

  try {
    const response = await fetchJsonWithFallback(normalizedUrl, controller.signal);
    if (!response.ok) {
      return { ok: false, error: response.error };
    }

    const validated = validateRepoIndex(response.data, normalizedUrl, { allowLocalDev });
    if (!validated.ok) {
      return { ok: false, error: validated.error };
    }

    return { ok: true, url: normalizedUrl, index: validated.index };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return { ok: false, error: "Repository request timed out." };
    }
    return { ok: false, error: error instanceof Error ? error.message : "Could not fetch repository." };
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", onAbort);
  }
}

export async function refreshAllRepoIndexes(
  repos: WidgetRepoRecord[],
  signal?: AbortSignal
): Promise<{ cache: RepoCatalogCache; outcomes: RepoFetchOutcome[] }> {
  const existingCache = await readCachedRepoIndexes();
  const nextCache: RepoCatalogCache = { ...existingCache };
  const enabledRepos = repos.filter((repo) => repo.enabled);

  const outcomes = await Promise.all(
    enabledRepos.map(async (repo): Promise<RepoFetchOutcome> => {
      const result = await fetchRepoIndex(repo.url, signal);
      if (!result.ok) {
        return { repoId: repo.id, ok: false, error: result.error };
      }

      nextCache[repo.id] = result.index;
      return {
        repoId: repo.id,
        ok: true,
        index: result.index,
        fetchedAt: new Date().toISOString()
      };
    })
  );

  await writeCachedRepoIndexes(nextCache).catch(() => {});
  return { cache: nextCache, outcomes };
}

export async function fetchWidgetManifest(
  manifestUrl: string,
  signal?: AbortSignal
): Promise<{ ok: true; manifest: WidgetManifest } | { ok: false; error: string }> {
  const allowLocalDev = isLoopbackAllowed();
  if (!isSafeHttpUrl(manifestUrl, allowLocalDev)) {
    return { ok: false, error: "Widget manifest URL must use HTTPS." };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  const onAbort = () => controller.abort();
  signal?.addEventListener("abort", onAbort, { once: true });

  try {
    const response = await fetchJsonWithFallback(manifestUrl, controller.signal);
    if (!response.ok) {
      return { ok: false, error: response.error };
    }

    const validated = validateWidgetManifest(response.data, manifestUrl, { allowLocalDev });
    if (!validated.ok) {
      return { ok: false, error: validated.error };
    }

    // If a declarative manifest references an external templateUrl, resolve and inline it at install time for offline startup.
    const manifest = validated.manifest;
    if (manifest.runtime === "declarative" && !manifest.entry?.inlineTemplate && manifest.entry?.templateUrl) {
      const templateRes = await fetchJsonWithFallback(manifest.entry.templateUrl, controller.signal);
      if (!templateRes.ok) {
        return { ok: false, error: `Could not fetch widget template: ${templateRes.error}` };
      }
      if (isRecord(templateRes.data) && templateRes.data.schemaVersion === 1 && isRecord(templateRes.data.root)) {
        return {
          ok: true,
          manifest: {
            ...manifest,
            entry: {
              ...manifest.entry,
              inlineTemplate: templateRes.data as WidgetManifest["entry"] extends { inlineTemplate?: infer T } ? T : never
            }
          }
        };
      }
      return { ok: false, error: "Widget template file is invalid." };
    }

    return { ok: true, manifest };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return { ok: false, error: "Widget manifest request timed out." };
    }
    return { ok: false, error: error instanceof Error ? error.message : "Could not download widget manifest." };
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", onAbort);
  }
}

async function fetchJsonWithFallback(
  url: string,
  signal: AbortSignal
): Promise<{ ok: true; data: unknown } | { ok: false; error: string }> {
  try {
    const direct = await fetch(url, {
      signal,
      headers: { Accept: "application/json" }
    });
    if (!direct.ok) {
      return { ok: false, error: `Server returned ${direct.status}.` };
    }
    const data = (await direct.json()) as unknown;
    return { ok: true, data };
  } catch (directError) {
    if (signal.aborted) {
      throw directError;
    }

    // Fallback through background worker when direct CORS fetch is blocked in extension context.
    try {
      const proxied = await hostFetch({ url, responseType: "json", accept: "application/json" }, signal);
      if (!proxied.ok) {
        return { ok: false, error: proxied.error ?? `Server returned ${proxied.status}.` };
      }
      return { ok: true, data: proxied.data };
    } catch {
      return { ok: false, error: directError instanceof Error ? directError.message : "Network error." };
    }
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
