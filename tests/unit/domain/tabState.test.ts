import { describe, expect, it } from "vitest";
import { defaultWidgetVisualSettings } from "../../../src/domain/canvas";
import {
  DEFAULT_AI_AGENTS,
  buildAiAgentUrl,
  buildSearchUrl,
  createAiAgentId,
  defaultTabState,
  migrateLegacyTabState,
  migrateV2ToV3State,
  normalizeTabState
} from "../../../src/domain/tabState";
import { OFFICIAL_WIDGET_REPO_ID, OFFICIAL_WIDGET_REPO_URL } from "../../../src/domain/widgetRepo";

const baseLegacyState = {
  schemaVersion: 1 as const,
  searchProvider: defaultTabState.searchProvider,
  layout: defaultTabState.layout,
  wallpaper: defaultTabState.wallpaper
};

describe("defaultTabState (v3 core-only fresh install)", () => {
  it("starts with only Search and Shortcut Grid as core widgets plus the official repo", () => {
    expect(defaultTabState.schemaVersion).toBe(3);
    expect(Object.keys(defaultTabState.canvas.widgets).sort()).toEqual(["search", "shortcutGrid"]);
    expect(Object.keys(defaultTabState.installedWidgets).sort()).toEqual(["search", "shortcutGrid"]);
    expect(defaultTabState.widgetRepos).toHaveLength(1);
    expect(defaultTabState.widgetRepos[0].url).toBe(OFFICIAL_WIDGET_REPO_URL);
  });

  it("ships curated FMHY category folders with local favicon paths and valid references", () => {
    const folders = Object.values(defaultTabState.tiles).filter((tile) => tile.kind === "folder");
    expect(folders.length).toBeGreaterThanOrEqual(8);
    for (const folder of folders) {
      expect(folder.childIds.length).toBeGreaterThanOrEqual(2);
      for (const childId of folder.childIds) {
        expect(defaultTabState.tiles[childId]?.kind).toBe("shortcut");
      }
    }

    const imageShortcuts = Object.values(defaultTabState.tiles).filter(
      (tile) => tile.kind === "shortcut" && tile.icon.type === "image"
    );
    expect(imageShortcuts.length).toBeGreaterThanOrEqual(50);
    for (const tile of imageShortcuts) {
      if (tile.kind === "shortcut") {
        expect(tile.icon.imageDataUrl).toMatch(/^\.\/icons\/defaults\/[a-z0-9-]+\.(png|ico|jpg|webp|svg)$/);
      }
    }

    expect(defaultTabState.pages[0].tileIds).toHaveLength(12);
    expect(defaultTabState.pages[0].tileIds).toContain("fmhy");
    expect(defaultTabState.pages[0].tileIds).toContain("google-folder");
    expect(defaultTabState.pages[0].tileIds).toContain("social-folder");
    expect(defaultTabState.tiles["google-folder"].kind === "folder" ? defaultTabState.tiles["google-folder"].childIds : []).toEqual(
      expect.arrayContaining(["docs", "youtube", "mail", "drive", "calendar"])
    );
    expect(defaultTabState.tiles["social-folder"].kind === "folder" ? defaultTabState.tiles["social-folder"].childIds : []).toEqual(
      expect.arrayContaining(["instagram", "x", "facebook", "reddit", "social-linkedin", "social-discord", "social-tiktok", "social-whatsapp"])
    );
    for (const page of defaultTabState.pages) {
      for (const tileId of page.tileIds) {
        expect(defaultTabState.tiles[tileId]).toBeDefined();
      }
    }
  });
});

describe("migrateLegacyTabState & migrateV2ToV3State", () => {
  it("upgrades v1 empty state to v3 defaults", () => {
    const migrated = migrateLegacyTabState(null);

    expect(migrated.schemaVersion).toBe(3);
    expect(migrated.pages[0].tileIds).toContain("fmhy");
    expect(migrated.pages[0].tileIds).toContain("google-folder");
    expect(migrated.pages[0].tileIds).toContain("social-folder");
    expect(migrated.tiles["ai-folder"].kind).toBe("folder");
    expect(migrated.tiles["privacy-folder"].kind).toBe("folder");
  });

  it("migrates shortcuts-only v1 state into tiles and page ids", () => {
    const migrated = migrateLegacyTabState({
      ...baseLegacyState,
      quickLinks: [shortcut("docs")],
      folders: []
    });

    expect(migrated.pages).toEqual([{ id: "page-1", tileIds: ["docs"] }]);
    expect(migrated.tiles.docs.kind).toBe("shortcut");
  });

  it("preserves existing v2 external widgets (weather, dateTime, rss) as pendingSync without data loss", () => {
    const migrated = migrateV2ToV3State({
      schemaVersion: 2,
      searchProvider: "google",
      layout: defaultTabState.layout,
      themeId: "dark",
      wallpaper: defaultTabState.wallpaper,
      widgetOpacity: 100,
      tiles: defaultTabState.tiles,
      pages: defaultTabState.pages,
      canvas: {
        targetCellSize: 56,
        widgets: {
          ...defaultTabState.canvas.widgets,
          weather: {
            type: "weather",
            enabled: true,
            placement: { x: 0, y: 15, width: 7, height: 4, zIndex: 8 },
            settings: { locationName: "Tokyo", units: "celsius", visual: { ...defaultWidgetVisualSettings } }
          },
          rss: {
            type: "rss",
            enabled: true,
            placement: { x: 26, y: 0, width: 8, height: 5, zIndex: 8 },
            settings: {
              feeds: [{ id: "hn", title: "HN", url: "https://news.ycombinator.com/rss" }],
              visual: { ...defaultWidgetVisualSettings }
            }
          }
        }
      }
    });

    expect(migrated.schemaVersion).toBe(3);
    expect(migrated.canvas.widgets.weather.settings.locationName).toBe("Tokyo");
    expect(migrated.canvas.widgets.rss.settings.feeds).toEqual([
      { id: "hn", title: "HN", url: "https://news.ycombinator.com/rss" }
    ]);
    expect(migrated.installedWidgets.weather).toMatchObject({
      id: "weather",
      installed: true,
      repoId: OFFICIAL_WIDGET_REPO_ID,
      pendingSync: true
    });
    expect(migrated.installedWidgets.rss.pendingSync).toBe(true);
  });
});

describe("normalizeTabState", () => {
  it("filters invalid folder children and dissolves folders with fewer than two valid shortcuts", () => {
    const normalized = normalizeTabState({
      ...defaultTabState,
      tiles: {
        one: shortcut("one"),
        two: shortcut("two"),
        missingOnly: folder("missingOnly", ["missing"]),
        mixed: folder("mixed", ["one", "missing", "one", "missingOnly"]),
        valid: folder("valid", ["one", "two", "missing"])
      },
      pages: [{ id: "page-1", tileIds: ["missingOnly", "mixed", "valid"] }]
    });

    expect(normalized.tiles.missingOnly).toBeUndefined();
    expect(normalized.tiles.mixed).toBeUndefined();
    expect(normalized.tiles.valid.kind === "folder" ? normalized.tiles.valid.childIds : []).toEqual(["one", "two"]);
    expect(normalized.pages[0].tileIds).toEqual(["valid"]);
  });

  it("normalizes duplicate page ids and global themes", () => {
    const normalized = normalizeTabState({
      ...defaultTabState,
      themeId: "neon",
      tiles: { one: shortcut("one"), two: shortcut("two") },
      pages: [
        { id: "page-1", tileIds: ["one"] },
        { id: "page-1", tileIds: ["two"] }
      ]
    });

    expect(normalized.pages.map((page) => page.id)).toEqual(["page-1", "page-2"]);
    expect(normalized.themeId).toBe("neon");
    expect(normalizeTabState({ ...defaultTabState, themeId: "unknown" as never }).themeId).toBe("dark");
  });

  it("normalizes Search Widget height to one Canvas unit and invalid verticals to web", () => {
    const normalized = normalizeTabState({
      ...defaultTabState,
      canvas: {
        ...defaultTabState.canvas,
        widgets: {
          ...defaultTabState.canvas.widgets,
          search: {
            ...defaultTabState.canvas.widgets.search,
            placement: { ...defaultTabState.canvas.widgets.search.placement, height: 4 },
            settings: { ...defaultTabState.canvas.widgets.search.settings, searchVertical: "shopping" as never }
          }
        }
      }
    });

    expect(normalized.canvas.widgets.search.placement.height).toBe(1);
    expect(normalized.canvas.widgets.search.settings.searchVertical).toBe("web");
  });

  it("preserves arbitrary third-party widget state and sub-cell coordinates", () => {
    const normalized = normalizeTabState({
      ...defaultTabState,
      canvas: {
        ...defaultTabState.canvas,
        widgets: {
          ...defaultTabState.canvas.widgets,
          pomodoro: {
            type: "pomodoro",
            enabled: true,
            placement: { x: 2.25, y: 14.5, width: 5.75, height: 3.5, zIndex: 8 },
            settings: { workMinutes: 25, visual: { ...defaultWidgetVisualSettings } }
          }
        }
      }
    });

    expect(normalized.canvas.widgets.pomodoro.placement).toEqual({
      x: 2.25,
      y: 14.5,
      width: 5.75,
      height: 3.5,
      zIndex: 8
    });
    expect(normalized.canvas.widgets.pomodoro.settings.workMinutes).toBe(25);
    expect(normalized.installedWidgets.pomodoro.pendingSync).toBe(true);
  });

  it("builds safe AI agent URLs and normalizes custom AI agents", () => {
    expect(buildAiAgentUrl(DEFAULT_AI_AGENTS[0], "hello world")).toBe(
      "https://gemini.google.com/app?q=hello%20world"
    );
    expect(
      buildAiAgentUrl(
        { id: "bad", label: "Bad", urlTemplate: "javascript:alert('{q}')" },
        "hi"
      )
    ).toBe("https://www.google.com/search?q=hi");
    expect(createAiAgentId("My Copilot", ["my-copilot"])).toBe("my-copilot-2");

    const normalized = normalizeTabState({
      ...defaultTabState,
      canvas: {
        ...defaultTabState.canvas,
        widgets: {
          ...defaultTabState.canvas.widgets,
          search: {
            ...defaultTabState.canvas.widgets.search,
            settings: {
              ...defaultTabState.canvas.widgets.search.settings,
              searchMode: "ai",
              activeAiAgentId: "missing-id",
              aiAgents: [
                { id: "copilot", label: "Copilot", urlTemplate: "https://copilot.microsoft.com/?q={q}" },
                { id: "evil", label: "Evil", urlTemplate: "javascript:alert(1)" }
              ]
            }
          }
        }
      }
    });

    expect(normalized.canvas.widgets.search.settings.searchMode).toBe("ai");
    expect(normalized.canvas.widgets.search.settings.aiAgents).toEqual([
      { id: "copilot", label: "Copilot", urlTemplate: "https://copilot.microsoft.com/?q={q}" }
    ]);
    expect(normalized.canvas.widgets.search.settings.activeAiAgentId).toBe("copilot");

    const migratedBuiltIns = normalizeTabState({
      ...defaultTabState,
      canvas: {
        ...defaultTabState.canvas,
        widgets: {
          ...defaultTabState.canvas.widgets,
          search: {
            ...defaultTabState.canvas.widgets.search,
            settings: {
              ...defaultTabState.canvas.widgets.search.settings,
              aiAgents: [
                { id: "gemini", label: "Gemini", urlTemplate: "https://gemini.google.com/app?q={q}", builtIn: true },
                { id: "claude", label: "Claude", urlTemplate: "https://claude.ai/new?q={q}", copyToClipboard: false, builtIn: true }
              ]
            }
          }
        }
      }
    });

    expect(migratedBuiltIns.canvas.widgets.search.settings.aiAgents[0].copyToClipboard).toBe(true);
    expect(migratedBuiltIns.canvas.widgets.search.settings.aiAgents[1].copyToClipboard).toBe(false);
  });

  it("always restores the default official repository if omitted", () => {
    const normalized = normalizeTabState({ ...defaultTabState, widgetRepos: [] });
    expect(normalized.widgetRepos.some((repo) => repo.isDefault && repo.id === OFFICIAL_WIDGET_REPO_ID)).toBe(true);
  });
});

describe("buildSearchUrl", () => {
  it("builds provider-specific vertical search URLs", () => {
    expect(buildSearchUrl("google", "images", "red panda")).toBe("https://www.google.com/search?tbm=isch&q=red%20panda");
    expect(buildSearchUrl("yahoo", "news", "market open")).toBe("https://news.search.yahoo.com/search?p=market%20open");
    expect(buildSearchUrl("duckduckgo", "maps", "coffee near me")).toBe(
      "https://duckduckgo.com/?iaxm=maps&ia=maps&q=coffee%20near%20me"
    );
  });
});

function shortcut(id: string) {
  return {
    kind: "shortcut" as const,
    id,
    title: id,
    url: `https://${id}.example.com`,
    icon: {
      type: "fallback" as const,
      label: id.slice(0, 1).toUpperCase(),
      background: "#111827"
    }
  };
}

function folder(id: string, childIds: string[]) {
  return {
    kind: "folder" as const,
    id,
    title: id,
    icon: {
      type: "fallback" as const,
      label: "F",
      background: "#64748b"
    },
    childIds
  };
}
