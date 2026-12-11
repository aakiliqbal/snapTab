import type { Shortcut, TabState } from "./tabState";

export type MediaAssetKind = "image" | "video";

export type MediaAssetMetadata = {
  id: string;
  kind: MediaAssetKind;
  mimeType: string;
  byteSize: number;
  width?: number;
  height?: number;
  durationMs?: number;
  createdAt: string;
};

export type MediaAsset = MediaAssetMetadata & {
  blob: Blob;
};

export function createMediaAssetId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return `media-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function isImageMimeType(mimeType: string): boolean {
  return mimeType.startsWith("image/");
}

export function isVideoMimeType(mimeType: string): boolean {
  return mimeType.startsWith("video/");
}

export function isDataUrl(value: string | null | undefined): value is string {
  return typeof value === "string" && value.startsWith("data:");
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const commaIndex = dataUrl.indexOf(",");
  if (!dataUrl.startsWith("data:") || commaIndex < 0) {
    throw new Error("Invalid data URL.");
  }

  const header = dataUrl.slice(5, commaIndex);
  const payload = dataUrl.slice(commaIndex + 1);
  const headerParts = header.split(";");
  const mimeType = headerParts[0] || "application/octet-stream";
  const isBase64 = headerParts.includes("base64");
  const bytes = isBase64 ? decodeBase64(payload) : new TextEncoder().encode(decodeURIComponent(payload));
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);

  return new Blob([buffer], { type: mimeType });
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(String(reader.result)));
    reader.addEventListener("error", () => reject(reader.error ?? new Error("Could not read media.")));
    reader.readAsDataURL(blob);
  });
}

export function createMediaAsset(params: {
  blob: Blob;
  kind: MediaAssetKind;
  width?: number;
  height?: number;
  durationMs?: number;
  mimeType?: string;
}): MediaAsset {
  const mimeType = params.mimeType ?? params.blob.type ?? "";

  return {
    id: createMediaAssetId(),
    kind: params.kind,
    mimeType,
    byteSize: params.blob.size,
    width: params.width,
    height: params.height,
    durationMs: params.durationMs,
    createdAt: new Date().toISOString(),
    blob: params.blob
  };
}

export function collectReferencedMediaIds(state: TabState): Set<string> {
  const ids = new Set<string>();

  if (state.wallpaper.mediaId) {
    ids.add(state.wallpaper.mediaId);
  }

  for (const tile of Object.values(state.tiles)) {
    if (tile.kind !== "shortcut") {
      continue;
    }

    addShortcutMediaId(ids, tile);
  }

  return ids;
}

function addShortcutMediaId(ids: Set<string>, shortcut: Shortcut) {
  if (shortcut.icon.imageMediaId) {
    ids.add(shortcut.icon.imageMediaId);
  }
}

function decodeBase64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return bytes;
}
