import { describe, expect, it } from "vitest";
import {
  blobToDataUrl,
  collectReferencedMediaIds,
  dataUrlToBlob
} from "../../../src/domain/media";
import { defaultTabState, type Shortcut, type TabState } from "../../../src/domain/tabState";

const gifDataUrl =
  "data:image/gif;base64,R0lGODlhAQABAPAAAAAAAAAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==";

describe("media data URLs", () => {
  it("converts a base64 data URL into a typed blob", async () => {
    const blob = dataUrlToBlob(gifDataUrl);

    expect(blob.type).toBe("image/gif");
    expect(blob.size).toBeGreaterThan(0);
    await expect(blobToDataUrl(blob)).resolves.toBe(gifDataUrl);
  });

  it("decodes percent-encoded payloads", async () => {
    const blob = dataUrlToBlob("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fexample.com%22%3E%3C%2Fsvg%3E");

    expect(blob.type).toBe("image/svg+xml");
    await expect(blob.text()).resolves.toContain("<svg");
  });

  it("rejects strings that are not data URLs", () => {
    expect(() => dataUrlToBlob("https://example.com/image.png")).toThrow("Invalid data URL");
  });
});

describe("collectReferencedMediaIds", () => {
  it("collects wallpaper and shortcut icon assets", () => {
    const docs = defaultTabState.tiles.docs as Shortcut;
    const state: TabState = {
      ...defaultTabState,
      wallpaper: { ...defaultTabState.wallpaper, type: "video", mediaId: "wallpaper-media" },
      tiles: {
        ...defaultTabState.tiles,
        docs: {
          ...docs,
          icon: { ...docs.icon, type: "image", imageMediaId: "icon-media" }
        }
      }
    };

    expect([...collectReferencedMediaIds(state)].sort()).toEqual(["icon-media", "wallpaper-media"]);
  });

  it("ignores empty media references", () => {
    expect(collectReferencedMediaIds(defaultTabState).size).toBe(0);
  });
});
