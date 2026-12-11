type ChromePermissions = {
  contains: (opts: { origins: string[] }) => Promise<boolean>;
  request: (opts: { origins: string[] }) => Promise<boolean>;
};

export type PermissionsResult = {
  granted: number;
  denied: number;
};

export type FeedFetchResponse = {
  ok: boolean;
  status: number;
  text?: string;
  code?: string;
  error?: string;
};

type SendRuntimeMessage = (message: unknown, callback: (response: unknown) => void) => void;

export class FeedPermissionError extends Error {
  constructor(hostname: string) {
    super(`SnapTab does not have permission to fetch ${hostname}. Open Snap Feed settings and use "Check feeds" to grant access.`);
    this.name = "FeedPermissionError";
  }
}

export async function fetchFeedText(url: string, signal?: AbortSignal): Promise<string> {
  const sendMessage = typeof chrome !== "undefined" ? chrome.runtime?.sendMessage : undefined;
  if (sendMessage) {
    await assertOriginPermission(url);
    return fetchFeedTextViaBackground(url, signal, sendMessage);
  }

  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(`Feed returned ${response.status}.`);
  }

  return response.text();
}

export function fetchFeedTextViaBackground(
  url: string,
  signal: AbortSignal | undefined,
  sendMessage: SendRuntimeMessage
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }

    const abort = () => reject(new DOMException("Aborted", "AbortError"));
    signal?.addEventListener("abort", abort, { once: true });
    sendMessage({ type: "SNAPTAB_FETCH_RSS_FEED", url }, (response) => {
      signal?.removeEventListener("abort", abort);
      const lastError = chrome?.runtime?.lastError?.message;
      if (lastError) {
        reject(new Error(lastError));
        return;
      }

      if (!isFeedFetchResponse(response)) {
        reject(new Error("Feed fetch failed."));
        return;
      }

      if (!response.ok) {
        reject(new Error(response.error ?? response.code ?? `Feed returned ${response.status}.`));
        return;
      }

      resolve(response.text ?? "");
    });
  });
}

function getChromePermissions(): ChromePermissions | undefined {
  return (typeof chrome !== "undefined" ? (chrome as unknown as { permissions?: ChromePermissions }).permissions : undefined);
}

export function getFeedOriginPattern(url: string): string {
  const parsed = new URL(url);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Feed URL must use HTTP or HTTPS.");
  }

  // Chrome match patterns do not support ports, so the permission covers the
  // exact host on any port. Avoid wildcarding public suffixes such as *.co.uk.
  return `${parsed.protocol}//${parsed.hostname.replace(/\.$/, "")}/*`;
}

export function collectOriginPatterns(urls: string[]): string[] {
  return [...new Set(urls.map(getFeedOriginPattern))];
}

export async function requestPermissionsForUrls(urls: string[]): Promise<PermissionsResult> {
  const cp = getChromePermissions();
  if (!cp) return { granted: urls.length, denied: 0 };

  let origins: string[];
  try {
    origins = collectOriginPatterns(urls);
  } catch {
    return { granted: 0, denied: urls.length };
  }

  if (origins.length === 0) return { granted: 0, denied: 0 };

  let granted = false;
  try {
    // Call request() before any await so it still runs inside the click gesture.
    granted = await cp.request({ origins });
  } catch {
    granted = false;
  }

  if (granted) return { granted: origins.length, denied: 0 };

  const checks = await Promise.all(origins.map(async (origin) => {
    try {
      return await cp.contains({ origins: [origin] });
    } catch {
      return false;
    }
  }));
  const grantedCount = checks.filter(Boolean).length;
  return { granted: grantedCount, denied: origins.length - grantedCount };
}

async function assertOriginPermission(url: string): Promise<void> {
  const cp = getChromePermissions();
  if (!cp) return;

  const pattern = getFeedOriginPattern(url);
  let granted = false;
  try {
    granted = await cp.contains({ origins: [pattern] });
  } catch {
    granted = false;
  }

  if (!granted) {
    throw new FeedPermissionError(new URL(url).hostname);
  }
}

function isFeedFetchResponse(value: unknown): value is FeedFetchResponse {
  return isRecord(value) && typeof value.ok === "boolean" && typeof value.status === "number";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
