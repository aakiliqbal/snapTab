import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/infrastructure/mediaStore", () => ({
  deleteUnreferencedMediaAssets: vi.fn(),
  getMediaAsset: vi.fn(),
  putMediaAsset: vi.fn()
}));

import {
  materializeBackupState,
  migrateInlineMediaToAssets
} from "../../../src/infrastructure/mediaAssets";
import { getMediaAsset, putMediaAsset } from "../../../src/infrastructure/mediaStore";
import type { MediaAsset } from "../../../src/domain/media";
import { defaultTabState, type Shortcut, type TabState } from "../../../src/domain/tabState";

const gifDataUrl =
  "data:image/gif;base64,R0lGODlhAQABAPAAAAAAAAAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==";

const pngDataUrl =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

function mediaAsset(id: string, dataUrl: string): MediaAsset {
  const [header, payload] = dataUrl.split(",");
  const mimeType = header.slice(5, header.indexOf(";"));
  const binary = atob(payload);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return {
    id,
    kind: "image",
    mimeType,
    byteSize: bytes.length,
    createdAt: "2026-01-01T00:00:00.000Z",
    blob: new Blob([bytes], { type: mimeType })
  };
}

beforeEach(() => {
  vi.mocked(getMediaAsset).mockReset();
  vi.mocked(putMediaAsset).mockReset();
  vi.mocked(putMediaAsset).mockResolvedValue(undefined);
});

describe("migrateInlineMediaToAssets", () => {
  it("moves an inline wallpaper into an asset reference", async () => {
    const state: TabState = {
      ...defaultTabState,
      wallpaper: { ...defaultTabState.wallpaper, type: "dataUrl", value: gifDataUrl }
    };

    const result = await migrateInlineMediaToAssets(state);

    expect(result.migratedCount).toBe(1);
    expect(result.state.wallpaper.type).toBe("image");
    expect(result.state.wallpaper.value).toBeNull();
    expect(result.state.wallpaper.mediaId).toEqual(expect.any(String));
    expect(putMediaAsset).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "image", mimeType: "image/gif" })
    );
  });

  it("moves an inline shortcut icon into an asset reference", async () => {
    const docs = defaultTabState.tiles.docs as Shortcut;
    const state: TabState = {
      ...defaultTabState,
      tiles: {
        ...defaultTabState.tiles,
        docs: {
          ...docs,
          icon: { ...docs.icon, type: "image", imageDataUrl: gifDataUrl, imageMediaId: null }
        }
      }
    };

    const result = await migrateInlineMediaToAssets(state);
    const migrated = result.state.tiles.docs as Shortcut;

    expect(result.migratedCount).toBe(1);
    expect(migrated.icon.imageDataUrl).toBeNull();
    expect(migrated.icon.imageMediaId).toEqual(expect.any(String));
  });

  it("keeps remote icon URLs and leaves already migrated state untouched", async () => {
    const docs = defaultTabState.tiles.docs as Shortcut;
    const state: TabState = {
      ...defaultTabState,
      tiles: {
        ...defaultTabState.tiles,
        docs: {
          ...docs,
          icon: { ...docs.icon, type: "image", imageDataUrl: "https://example.com/icon.png" }
        }
      }
    };

    const result = await migrateInlineMediaToAssets(state);

    expect(result.migratedCount).toBe(0);
    expect(result.state).toBe(state);
  });
});

describe("materializeBackupState", () => {
  it("embeds stored wallpaper images as data URLs", async () => {
    vi.mocked(getMediaAsset).mockResolvedValue(mediaAsset("wallpaper-media", pngDataUrl));
    const state: TabState = {
      ...defaultTabState,
      wallpaper: { ...defaultTabState.wallpaper, type: "image", mediaId: "wallpaper-media" }
    };

    const result = await materializeBackupState(state);

    expect(result.state.wallpaper.type).toBe("dataUrl");
    expect(result.state.wallpaper.mediaId).toBeNull();
    expect(result.state.wallpaper.value).toBe(pngDataUrl);
    expect(result.missingAssets).toBe(0);
  });

  it("embeds stored shortcut icons as data URLs", async () => {
    vi.mocked(getMediaAsset).mockResolvedValue(mediaAsset("icon-media", gifDataUrl));
    const docs = defaultTabState.tiles.docs as Shortcut;
    const state: TabState = {
      ...defaultTabState,
      tiles: {
        ...defaultTabState.tiles,
        docs: {
          ...docs,
          icon: { ...docs.icon, type: "image", imageMediaId: "icon-media", imageDataUrl: null }
        }
      }
    };

    const result = await materializeBackupState(state);
    const docsBackup = result.state.tiles.docs as Shortcut;

    expect(docsBackup.icon.imageMediaId).toBeNull();
    expect(docsBackup.icon.imageDataUrl).toBe(gifDataUrl);
  });

  it("skips video wallpapers with a warning flag", async () => {
    const state: TabState = {
      ...defaultTabState,
      wallpaper: { ...defaultTabState.wallpaper, type: "video", mediaId: "video-media" }
    };

    const result = await materializeBackupState(state);

    expect(result.skippedVideo).toBe(true);
    expect(result.state.wallpaper.type).toBe("none");
    expect(result.state.wallpaper.mediaId).toBeNull();
    expect(getMediaAsset).not.toHaveBeenCalled();
  });

  it("counts media that is no longer available", async () => {
    vi.mocked(getMediaAsset).mockResolvedValue(null);
    const state: TabState = {
      ...defaultTabState,
      wallpaper: { ...defaultTabState.wallpaper, type: "image", mediaId: "missing-media" }
    };

    const result = await materializeBackupState(state);

    expect(result.missingAssets).toBe(1);
    expect(result.state.wallpaper.type).toBe("none");
  });

  it("preserves remote URL video wallpapers in backups without skipping", async () => {
    const state: TabState = {
      ...defaultTabState,
      wallpaper: {
        ...defaultTabState.wallpaper,
        type: "video",
        value: "https://example.com/loop.mp4",
        mediaId: null
      }
    };

    const result = await materializeBackupState(state);

    expect(result.skippedVideo).toBe(false);
    expect(result.state.wallpaper.type).toBe("video");
    expect(result.state.wallpaper.value).toBe("https://example.com/loop.mp4");
    expect(getMediaAsset).not.toHaveBeenCalled();
  });
});
