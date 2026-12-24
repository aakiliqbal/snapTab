import {
  blobToDataUrl,
  collectReferencedMediaIds,
  createMediaAsset,
  dataUrlToBlob,
  isDataUrl,
  type MediaAsset
} from "../domain/media";
import type { Shortcut, TabState } from "../domain/tabState";
import {
  deleteUnreferencedMediaAssets,
  getMediaAsset,
  putMediaAsset
} from "./mediaStore";

export const videoWallpaperConstraints = {
  maxBytes: 300 * 1024 * 1024,
  maxWidth: 3840,
  maxHeight: 2160,
  mimeTypes: ["video/mp4", "video/webm", "video/ogg"]
} as const;

export type MediaMigrationResult = {
  state: TabState;
  migratedCount: number;
  failedCount: number;
};

export type BackupExportMediaResult = {
  state: TabState;
  skippedVideo: boolean;
  missingAssets: number;
};

export async function createImageAssetFromDataUrl(dataUrl: string): Promise<MediaAsset> {
  const blob = dataUrlToBlob(dataUrl);
  if (!blob.type.startsWith("image/")) {
    throw new Error("Choose an image file.");
  }

  const asset = createMediaAsset({ blob, kind: "image", mimeType: blob.type || "image/png" });
  await putMediaAsset(asset);
  return asset;
}

export async function createVideoAssetFromFile(file: File): Promise<MediaAsset> {
  if (!isAllowedVideoType(file.type)) {
    throw new Error("Choose an MP4, WebM, or Ogg video.");
  }

  if (file.size > videoWallpaperConstraints.maxBytes) {
    throw new Error(`Video is too large. Choose a file under ${formatMegabytes(videoWallpaperConstraints.maxBytes)}.`);
  }

  const metadata = await readVideoMetadata(file);
  if (metadata.width && metadata.width > videoWallpaperConstraints.maxWidth) {
    throw new Error(`Video is too wide. Use ${videoWallpaperConstraints.maxWidth}px or less.`);
  }

  if (metadata.height && metadata.height > videoWallpaperConstraints.maxHeight) {
    throw new Error(`Video is too tall. Use ${videoWallpaperConstraints.maxHeight}px or less.`);
  }

  const asset = createMediaAsset({
    blob: file,
    kind: "video",
    mimeType: file.type,
    width: metadata.width,
    height: metadata.height,
    durationMs: metadata.durationMs
  });
  try {
    await putMediaAsset(asset);
  } catch (error) {
    if (error instanceof DOMException && error.name === "QuotaExceededError") {
      throw new Error("Not enough browser storage for this video. Try a smaller file or a direct URL.");
    }
    throw error;
  }
  return asset;
}

export async function migrateInlineMediaToAssets(state: TabState): Promise<MediaMigrationResult> {
  let migratedCount = 0;
  let failedCount = 0;
  let changed = false;
  let wallpaper = state.wallpaper;

  if (wallpaper.mediaId && wallpaper.value) {
    if (await assetExists(wallpaper.mediaId)) {
      wallpaper = { ...wallpaper, value: null };
      changed = true;
    }
  }

  if (wallpaper.type === "dataUrl" && isDataUrl(wallpaper.value)) {
    try {
      const asset = await createImageAssetFromDataUrl(wallpaper.value);
      wallpaper = { ...wallpaper, type: "image", value: null, mediaId: asset.id };
      migratedCount += 1;
      changed = true;
    } catch {
      failedCount += 1;
    }
  }

  const tiles = { ...state.tiles };
  for (const [tileId, tile] of Object.entries(state.tiles)) {
    if (tile.kind !== "shortcut" || !tile.icon.imageDataUrl) {
      continue;
    }

    if (tile.icon.imageMediaId) {
      if (await assetExists(tile.icon.imageMediaId)) {
        tiles[tileId] = withShortcutIcon(tile, { ...tile.icon, imageDataUrl: null });
        changed = true;
      }
      continue;
    }

    if (!isDataUrl(tile.icon.imageDataUrl)) {
      continue;
    }

    try {
      const asset = await createImageAssetFromDataUrl(tile.icon.imageDataUrl);
      tiles[tileId] = withShortcutIcon(tile, {
        ...tile.icon,
        type: "image",
        imageDataUrl: null,
        imageMediaId: asset.id
      });
      migratedCount += 1;
      changed = true;
    } catch {
      failedCount += 1;
    }
  }

  return {
    state: changed ? { ...state, wallpaper, tiles } : state,
    migratedCount,
    failedCount
  };
}

export async function materializeBackupState(state: TabState): Promise<BackupExportMediaResult> {
  let wallpaper = state.wallpaper;
  let skippedVideo = false;
  let missingAssets = 0;
  let changed = false;

  if (wallpaper.type === "video" && wallpaper.mediaId) {
    // JSON backups cannot carry local video blobs reasonably. Export the rest
    // of the settings and let the caller warn that the local video was left out.
    skippedVideo = true;
    wallpaper = { ...wallpaper, type: "none", value: null, mediaId: null };
    changed = true;
  } else if (wallpaper.type === "image" && wallpaper.mediaId) {
    const dataUrl = await readAssetAsDataUrl(wallpaper.mediaId);
    if (dataUrl) {
      wallpaper = { ...wallpaper, type: "dataUrl", value: dataUrl, mediaId: null };
    } else {
      missingAssets += 1;
      wallpaper = { ...wallpaper, type: "none", value: null, mediaId: null };
    }
    changed = true;
  } else if (wallpaper.type === "dataUrl" && wallpaper.mediaId) {
    if (wallpaper.value) {
      wallpaper = { ...wallpaper, mediaId: null };
    } else {
      missingAssets += 1;
      wallpaper = { ...wallpaper, type: "none", value: null, mediaId: null };
    }
    changed = true;
  }

  const tiles = { ...state.tiles };
  for (const [tileId, tile] of Object.entries(state.tiles)) {
    if (tile.kind !== "shortcut" || !tile.icon.imageMediaId) {
      continue;
    }

    const dataUrl = await readAssetAsDataUrl(tile.icon.imageMediaId);
    if (dataUrl) {
      tiles[tileId] = withShortcutIcon(tile, {
        ...tile.icon,
        type: "image",
        imageDataUrl: dataUrl,
        imageMediaId: null
      });
    } else {
      missingAssets += 1;
      tiles[tileId] = withShortcutIcon(tile, {
        ...tile.icon,
        type: tile.icon.imageDataUrl ? "image" : "fallback",
        imageMediaId: null
      });
    }
    changed = true;
  }

  return {
    state: changed ? { ...state, wallpaper, tiles } : state,
    skippedVideo,
    missingAssets
  };
}

export async function cleanupOrphanMedia(state: TabState): Promise<number> {
  try {
    return await deleteUnreferencedMediaAssets(collectReferencedMediaIds(state));
  } catch {
    return 0;
  }
}

async function assetExists(id: string): Promise<boolean> {
  try {
    return (await getMediaAsset(id)) !== null;
  } catch {
    return false;
  }
}

async function readAssetAsDataUrl(id: string): Promise<string | null> {
  try {
    const asset = await getMediaAsset(id);
    if (!asset || asset.kind !== "image") {
      return null;
    }

    return await blobToDataUrl(asset.blob);
  } catch {
    return null;
  }
}

function withShortcutIcon(shortcut: Shortcut, icon: Shortcut["icon"]): Shortcut {
  return { ...shortcut, icon };
}

function isAllowedVideoType(mimeType: string): boolean {
  return (videoWallpaperConstraints.mimeTypes as readonly string[]).includes(mimeType);
}

function readVideoMetadata(file: File): Promise<{ width?: number; height?: number; durationMs?: number }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement("video");
    let settled = false;
    const timeout = window.setTimeout(() => fail(new Error("Could not read that video. Try a different file.")), 10_000);

    function cleanup() {
      window.clearTimeout(timeout);
      video.removeEventListener("loadedmetadata", handleLoadedMetadata);
      video.removeEventListener("error", handleError);
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(objectUrl);
    }

    function fail(error: Error) {
      if (settled) {
        return;
      }

      settled = true;
      cleanup();
      reject(error);
    }

    function handleLoadedMetadata() {
      if (settled) {
        return;
      }

      settled = true;
      const width = video.videoWidth || undefined;
      const height = video.videoHeight || undefined;
      const durationMs = Number.isFinite(video.duration) ? Math.round(video.duration * 1000) : undefined;
      cleanup();
      resolve({ width, height, durationMs });
    }

    function handleError() {
      fail(new Error("Could not read that video. Try a different file."));
    }

    video.preload = "metadata";
    video.muted = true;
    video.addEventListener("loadedmetadata", handleLoadedMetadata);
    video.addEventListener("error", handleError);
    video.src = objectUrl;
  });
}

function formatMegabytes(bytes: number) {
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}

export function wallpaperAssetInput(asset: MediaAsset, current: TabState["wallpaper"]): TabState["wallpaper"] {
  return {
    ...current,
    type: asset.kind === "video" ? "video" : "image",
    value: null,
    mediaId: asset.id
  };
}
