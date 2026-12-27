import { getPermissionsApi, hostFetch } from "./extensionApi";

export const GOOGLE_SUGGEST_ORIGIN = "https://suggestqueries.google.com/*";
const GOOGLE_SUGGEST_ENDPOINT = "https://suggestqueries.google.com/complete/search?client=firefox&q=";

export async function hasGoogleSuggestPermission(): Promise<boolean> {
  const perms = getPermissionsApi();
  if (!perms) {
    return true;
  }
  try {
    return await perms.contains({ origins: [GOOGLE_SUGGEST_ORIGIN] });
  } catch {
    return false;
  }
}

export async function requestGoogleSuggestPermission(): Promise<boolean> {
  const perms = getPermissionsApi();
  if (!perms) {
    return true;
  }
  try {
    return await perms.request({ origins: [GOOGLE_SUGGEST_ORIGIN] });
  } catch {
    return false;
  }
}

export async function fetchGoogleSuggestions(query: string, signal?: AbortSignal): Promise<string[]> {
  const trimmed = query.trim();
  if (!trimmed) {
    return [];
  }

  const response = await hostFetch(
    {
      url: `${GOOGLE_SUGGEST_ENDPOINT}${encodeURIComponent(trimmed)}`,
      responseType: "json",
      accept: "application/json, text/javascript, */*"
    },
    signal
  );

  if (!response.ok || !Array.isArray(response.data)) {
    return [];
  }

  const candidates = response.data[1];
  if (!Array.isArray(candidates)) {
    return [];
  }

  return candidates.filter((item): item is string => typeof item === "string" && item.length > 0);
}

/**
 * Finds the suffix needed to inline-complete `query` from an ordered suggestion list.
 * Preserves the exact typed prefix so the ghost overlay never shifts or flickers.
 */
export function findPrefixCompletion(query: string, suggestions: string[]): string | null {
  if (!query || query.trim().length === 0) {
    return null;
  }

  const needle = query.toLowerCase();
  for (const raw of suggestions) {
    if (raw.length > query.length && raw.toLowerCase().startsWith(needle)) {
      return raw.slice(query.length);
    }
  }
  return null;
}
