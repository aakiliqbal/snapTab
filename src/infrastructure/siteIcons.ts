import { containImageInSquare, loadImageBlob } from "./imageProcessing";

export type SiteIconProvider = "icon-horse" | "google";

export type SiteIconSource = {
  dataUrl: string;
  /** False when the picture is a remote URL that cannot be read into a canvas. */
  editable: boolean;
  provider: SiteIconProvider;
};

const requestTimeoutMs = 10_000;
export const SITE_ICON_OUTPUT_SIZE = 512;
const googleFaviconMaxSize = 256;

/**
 * Turns user input such as "github.com", "https://github.com/x" or
 * "http://localhost:3000" into a hostname, or null when it cannot be a site.
 */
export function siteDomainFromInput(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  // A leading scheme is only allowed when it is http(s). Otherwise a value such
  // as `mailto:hello@example.com` would be read as a host with credentials.
  // A "scheme" containing a dot is a host with a port, e.g. `example.com:8080`.
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(trimmed);
  const hasWebScheme = scheme !== null && /^https?$/i.test(scheme[1]);
  if (scheme && !hasWebScheme && !scheme[1].includes(".")) {
    return null;
  }

  const withScheme = hasWebScheme ? trimmed : `https://${trimmed}`;

  try {
    const url = new URL(withScheme);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }

    const host = url.hostname.toLowerCase();
    return /\.[a-z0-9-]{2,}$/i.test(host) || host === "localhost" ? host : null;
  } catch {
    return null;
  }
}

export function iconHorseUrl(domain: string): string {
  return `https://icon.horse/icon/${encodeURIComponent(domain)}`;
}

export function googleFaviconUrl(domain: string, size = googleFaviconMaxSize): string {
  return `https://t0.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=${encodeURIComponent(
    `https://${domain}`
  )}&size=${size}`;
}

/**
 * Fetches a high-resolution icon for a site.
 *
 * icon.horse is tried first: it sends CORS headers, so its picture can be read
 * into a canvas, cropped, and stored locally at 512px HD. Google's favicon
 * service does not allow canvas readback, so it is used as a display-only 256px
 * fallback.
 */
export async function fetchSiteIcon(target: string): Promise<SiteIconSource> {
  const domain = siteDomainFromInput(target);
  if (!domain) {
    throw new Error("Add a website URL first, then fetch its icon.");
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), requestTimeoutMs);

  try {
    const response = await fetch(iconHorseUrl(domain), {
      cache: "no-store",
      mode: "cors",
      signal: controller.signal
    });

    if (!response.ok) {
      throw new Error(`Icon service responded with ${response.status}.`);
    }

    const blob = await response.blob();
    if (!blob.type.startsWith("image/") || blob.size === 0) {
      throw new Error("Icon service did not return an image.");
    }

    const image = await loadImageBlob(blob);
    return {
      dataUrl: containImageInSquare(image, SITE_ICON_OUTPUT_SIZE),
      editable: true,
      provider: "icon-horse"
    };
  } catch {
    return {
      dataUrl: googleFaviconUrl(domain),
      editable: false,
      provider: "google"
    };
  } finally {
    window.clearTimeout(timeout);
  }
}
