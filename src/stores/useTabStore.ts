import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { immer } from "zustand/middleware/immer";
import {
  compactEmptyCanvasPages,
  createUniqueCanvasPageId,
  type ShortcutPageAnimation,
  type WidgetPlacement
} from "../domain/canvas";
import {
  compactShortcutPages,
  defaultTabState,
  migrateLegacyTabState,
  migrateV2ToV3State,
  normalizeTabState,
  type InstalledWidgetRecord,
  type LegacyTabState,
  type LayoutSettings,
  type PerformanceMode,
  type SearchProviderId,
  type ShortcutPage,
  type TabState,
  type TabStateV2
} from "../domain/tabState";
import type { ThemeId } from "../domain/themes";
import { isCoreWidgetId } from "../domain/widgetContract";
import type { WidgetRepoRecord } from "../domain/widgetRepo";
import { createExtensionStateStorage, isSelfStorageWrite } from "../infrastructure/extensionStorage";
import { subscribeStorageChanges } from "../infrastructure/extensionApi";
import { useHydrationStore } from "./useHydrationStore";

const storageKey = "snapTabState";
const legacyStorageKey = ["in", "fi", "TabState"].join("");

type TabStoreState = TabState & {
  replaceState: (state: TabState) => void;
  updateState: (update: (state: TabState) => TabState) => TabState;
  setLayout: <K extends keyof LayoutSettings>(key: K, value: LayoutSettings[K]) => void;
  setSearchProvider: (providerId: SearchProviderId) => void;
  setTheme: (themeId: ThemeId) => void;
  setPerformanceMode: (mode: PerformanceMode) => void;
  setWallpaper: (wallpaper: TabState["wallpaper"]) => void;
  setWidgetOpacity: (opacity: number) => void;
  addWidgetRepo: (repo: WidgetRepoRecord) => void;
  removeWidgetRepo: (repoId: string) => void;
  setWidgetRepoEnabled: (repoId: string, enabled: boolean) => void;
  updateWidgetRepoStatus: (repoId: string, patch: Partial<Omit<WidgetRepoRecord, "id" | "url">>) => void;
  installWidget: (
    record: InstalledWidgetRecord,
    placement: WidgetPlacement,
    defaultSettings: Record<string, unknown> & { visual: TabState["canvas"]["widgets"]["search"]["settings"]["visual"] }
  ) => void;
  uninstallWidget: (widgetId: string) => void;
  resetWidgetDataInState: (
    widgetId: string,
    defaultSettings: Record<string, unknown> & { visual: TabState["canvas"]["widgets"]["search"]["settings"]["visual"] },
    placement?: WidgetPlacement
  ) => void;
  updateWidgetSetting: (widgetId: string, key: string, value: unknown) => void;
  updateWidgetSettings: (widgetId: string, patch: Record<string, unknown>) => void;
  setWidgetPlacement: (widgetId: string, placement: WidgetPlacement) => void;
  setWidgetEnabledState: (widgetId: string, enabled: boolean, placement?: WidgetPlacement) => void;
  setCanvasPageAnimation: (animation: ShortcutPageAnimation) => void;
  setCanvasHomePage: (pageId: string) => void;
  setCanvasShowPageDots: (show: boolean) => void;
  addCanvasPage: (label?: string) => string;
  removeCanvasPage: (pageId: string) => void;
  moveWidgetToCanvasPage: (widgetId: string, targetPageId: string, placement: WidgetPlacement, compact?: boolean) => void;
  compactCanvasPages: (preservePageId?: string) => void;
};

export const useTabStore = create<TabStoreState>()(
  persist(
    immer((set) => ({
      ...defaultTabState,
      replaceState: (state) =>
        set((draft) => {
          Object.assign(draft, normalizeTabState(state));
        }),
      updateState: (update) => {
        const nextState = update(stripActions(useTabStore.getState()));
        set((draft) => {
          Object.assign(draft, normalizeTabState(nextState));
        });
        return nextState;
      },
      setLayout: (key, value) =>
        set((draft) => {
          draft.layout[key] = value;
          if (key === "gridLayout" && isGridLayoutSettings(value)) {
            draft.pages = rebalancePages(draft.pages, value.rows * value.columns);
          }
        }),
      setSearchProvider: (providerId) =>
        set((draft) => {
          draft.searchProvider = providerId;
          draft.canvas.widgets.search.settings.searchProvider = providerId;
        }),
      setTheme: (themeId) =>
        set((draft) => {
          draft.themeId = themeId;
        }),
      setPerformanceMode: (mode) =>
        set((draft) => {
          draft.performanceMode = mode;

          // Apply matching preset defaults to live wallpaper & installed widgets immediately.
          // Users can still override individual controls afterward (same pattern as global opacity/color).
          if (draft.wallpaper.type === "live") {
            const presetQuality = mode === "saver" ? "low" : mode === "quality" ? "high" : "medium";
            const presetFps: 30 | 60 = mode === "saver" ? 30 : 60;
            draft.wallpaper.liveConfig = {
              ...draft.wallpaper.liveConfig,
              quality: presetQuality,
              maxFps: presetFps,
              pauseWhenInactive: true
            };
          }

          const devPulse = draft.canvas.widgets.devPulse;
          if (devPulse?.settings) {
            devPulse.settings.snakeFps = mode === "saver" ? "15" : mode === "quality" ? "30" : "auto";
          }

          const weather = draft.canvas.widgets.weather;
          if (weather?.settings) {
            weather.settings.useAnimatedIcons = mode !== "saver";
            weather.settings.enableGlassBlur = mode !== "saver";
          }
        }),
      setWallpaper: (wallpaper) =>
        set((draft) => {
          draft.wallpaper = wallpaper;
        }),
      setWidgetOpacity: (opacity) =>
        set((draft) => {
          draft.widgetOpacity = Math.min(100, Math.max(0, Math.round(opacity)));
        }),
      addWidgetRepo: (repo) =>
        set((draft) => {
          if (draft.widgetRepos.some((existing) => existing.url === repo.url)) {
            return;
          }
          draft.widgetRepos.push(repo);
        }),
      removeWidgetRepo: (repoId) =>
        set((draft) => {
          draft.widgetRepos = draft.widgetRepos.filter((repo) => repo.isDefault || repo.id !== repoId);
        }),
      setWidgetRepoEnabled: (repoId, enabled) =>
        set((draft) => {
          const repo = draft.widgetRepos.find((item) => item.id === repoId);
          if (repo) {
            repo.enabled = enabled;
          }
        }),
      updateWidgetRepoStatus: (repoId, patch) =>
        set((draft) => {
          const repo = draft.widgetRepos.find((item) => item.id === repoId);
          if (repo) {
            Object.assign(repo, patch);
          }
        }),
      installWidget: (record, placement, defaultSettings) =>
        set((draft) => {
          const existing = draft.canvas.widgets[record.id];
          draft.installedWidgets[record.id] = {
            ...record,
            installed: true,
            pendingSync: false
          };

          if (existing) {
            // Reinstalling restores preserved settings and last placement!
            existing.enabled = true;
            existing.settings = {
              ...defaultSettings,
              ...existing.settings,
              visual: existing.settings.visual ?? defaultSettings.visual
            };
            const targetPageId = placement.pageId ?? existing.placement.pageId ?? draft.canvas.homePageId;
            if (!draft.canvas.pages.some((page) => page.id === targetPageId)) {
              draft.canvas.pages.push({ id: targetPageId });
            }
            existing.placement = { ...existing.placement, pageId: targetPageId };
          } else {
            const targetPageId = placement.pageId ?? draft.canvas.homePageId;
            if (!draft.canvas.pages.some((page) => page.id === targetPageId)) {
              draft.canvas.pages.push({ id: targetPageId });
            }
            draft.canvas.widgets[record.id] = {
              type: record.id,
              enabled: true,
              placement: { ...placement, pageId: targetPageId },
              settings: defaultSettings
            };
          }
        }),
      uninstallWidget: (widgetId) =>
        set((draft) => {
          if (isCoreWidgetId(widgetId)) {
            return;
          }

          // Soft uninstall: preserve settings & placement so reinstalling restores user setup.
          const record = draft.installedWidgets[widgetId];
          if (record) {
            record.installed = false;
          }
          const widget = draft.canvas.widgets[widgetId];
          if (widget) {
            widget.enabled = false;
          }
          const compacted = compactEmptyCanvasPages(draft.canvas);
          draft.canvas.pages = compacted.pages;
          draft.canvas.homePageId = compacted.homePageId;
        }),
      resetWidgetDataInState: (widgetId, defaultSettings, placement) =>
        set((draft) => {
          const widget = draft.canvas.widgets[widgetId];
          if (!widget) {
            return;
          }
          widget.settings = defaultSettings;
          if (placement) {
            widget.placement = placement;
          }
        }),
      updateWidgetSetting: (widgetId, key, value) =>
        set((draft) => {
          const widget = draft.canvas.widgets[widgetId];
          if (!widget) {
            return;
          }
          (widget.settings as Record<string, unknown>)[key] = value;
          if (widgetId === "search" && key === "searchProvider") {
            draft.searchProvider = value as SearchProviderId;
          }
        }),
      updateWidgetSettings: (widgetId, patch) =>
        set((draft) => {
          const widget = draft.canvas.widgets[widgetId];
          if (!widget) {
            return;
          }
          widget.settings = {
            ...widget.settings,
            ...patch
          };
          if (widgetId === "search" && typeof patch.searchProvider === "string") {
            draft.searchProvider = patch.searchProvider as SearchProviderId;
          }
        }),
      setWidgetPlacement: (widgetId, placement) =>
        set((draft) => {
          const widget = draft.canvas.widgets[widgetId];
          if (widget) {
            widget.placement = placement;
          }
        }),
      setWidgetEnabledState: (widgetId, enabled, placement) =>
        set((draft) => {
          const widget = draft.canvas.widgets[widgetId];
          if (!widget) {
            return;
          }
          if (placement) {
            widget.placement = placement;
          }
          widget.enabled = enabled;
          if (!enabled) {
            const compacted = compactEmptyCanvasPages(draft.canvas);
            draft.canvas.pages = compacted.pages;
            draft.canvas.homePageId = compacted.homePageId;
          }
        }),
      setCanvasPageAnimation: (animation) =>
        set((draft) => {
          draft.canvas.pageAnimation = animation;
        }),
      setCanvasHomePage: (pageId) =>
        set((draft) => {
          if (draft.canvas.pages.some((page) => page.id === pageId)) {
            draft.canvas.homePageId = pageId;
          }
        }),
      setCanvasShowPageDots: (show) =>
        set((draft) => {
          draft.canvas.showPageDots = show;
        }),
      addCanvasPage: (label) => {
        let createdId = "";
        set((draft) => {
          createdId = createUniqueCanvasPageId(draft.canvas.pages);
          draft.canvas.pages.push(label ? { id: createdId, label } : { id: createdId });
        });
        return createdId;
      },
      removeCanvasPage: (pageId) =>
        set((draft) => {
          if (draft.canvas.pages.length <= 1) {
            return;
          }
          const remaining = draft.canvas.pages.filter((page) => page.id !== pageId);
          if (remaining.length === draft.canvas.pages.length) {
            return;
          }
          const fallbackId = remaining.some((page) => page.id === draft.canvas.homePageId)
            ? draft.canvas.homePageId
            : remaining[0].id;
          for (const widget of Object.values(draft.canvas.widgets)) {
            if (widget?.placement.pageId === pageId) {
              widget.placement.pageId = fallbackId;
            }
          }
          draft.canvas.pages = remaining;
          draft.canvas.homePageId = fallbackId;
        }),
      moveWidgetToCanvasPage: (widgetId, targetPageId, placement, compact = true) =>
        set((draft) => {
          const widget = draft.canvas.widgets[widgetId];
          if (!widget) {
            return;
          }
          if (!draft.canvas.pages.some((page) => page.id === targetPageId)) {
            draft.canvas.pages.push({ id: targetPageId });
          }
          widget.placement = { ...placement, pageId: targetPageId };
          if (compact) {
            const compacted = compactEmptyCanvasPages(draft.canvas, targetPageId);
            draft.canvas.pages = compacted.pages;
            draft.canvas.homePageId = compacted.homePageId;
          }
        }),
      compactCanvasPages: (preservePageId) =>
        set((draft) => {
          const compacted = compactEmptyCanvasPages(draft.canvas, preservePageId);
          draft.canvas.pages = compacted.pages;
          draft.canvas.homePageId = compacted.homePageId;
        })
    })),
    {
      name: storageKey,
      storage: createJSONStorage(() => createExtensionStateStorage({ legacyStorageKey, getSchemaVersion })),
      version: 3,
      partialize: (state) => stripActions(state),
      merge: (persistedState, currentState) => ({
        ...currentState,
        ...normalizeTabState(toRecord(persistedState))
      }),
      onRehydrateStorage: () => (_state, error) => {
        const hydration = useHydrationStore.getState();
        if (error) {
          hydration.markHydrationError(getErrorMessage(error));
          return;
        }

        hydration.markHydrated();
      },
      migrate: (persistedState, version) => {
        if (version <= 1) {
          return migrateLegacyTabState(persistedState as Partial<LegacyTabState>);
        }
        if (version === 2) {
          return migrateV2ToV3State(persistedState as Partial<TabStateV2>);
        }
        return normalizeTabState(persistedState as Partial<TabState>);
      }
    }
  )
);

export function subscribeToExternalTabStateChanges() {
  const unsubscribeExtension = subscribeStorageChanges((changes, areaName) => {
    const change = changes[storageKey] as { newValue?: unknown } | undefined;
    if (areaName === "local" && change && !isSelfStorageWrite(storageKey, change.newValue)) {
      void useTabStore.persist.rehydrate();
    }
  });
  const handleLocalStorageChange = (event: StorageEvent) => {
    if (event.key === storageKey) {
      void useTabStore.persist.rehydrate();
    }
  };

  window.addEventListener("storage", handleLocalStorageChange);

  return () => {
    unsubscribeExtension();
    window.removeEventListener("storage", handleLocalStorageChange);
  };
}

function stripActions(state: TabStoreState): TabState {
  return {
    schemaVersion: state.schemaVersion,
    searchProvider: state.searchProvider,
    layout: state.layout,
    themeId: state.themeId,
    canvas: state.canvas,
    wallpaper: state.wallpaper,
    widgetOpacity: state.widgetOpacity,
    widgetColor: state.widgetColor,
    dynamicWidgetColor: state.dynamicWidgetColor,
    performanceMode: state.performanceMode,
    tiles: state.tiles,
    pages: state.pages,
    widgetRepos: state.widgetRepos,
    installedWidgets: state.installedWidgets
  };
}

function rebalancePages(pages: ShortcutPage[], capacity: number): ShortcutPage[] {
  if (capacity < 1) {
    return pages;
  }

  const nextPages = pages.map((page) => ({ ...page, tileIds: [...page.tileIds] }));
  for (let index = 0; index < nextPages.length; index += 1) {
    while (nextPages[index].tileIds.length > capacity) {
      const overflow = nextPages[index].tileIds.splice(capacity);
      const nextPage = nextPages[index + 1] ?? { id: `page-${index + 2}`, tileIds: [] };
      nextPage.tileIds.unshift(...overflow);
      nextPages[index + 1] = nextPage;
    }
  }

  return compactShortcutPages(nextPages);
}

function toRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

function getErrorMessage(error: unknown) {
  return error instanceof Error && error.message ? error.message : "SnapTab could not read its saved data.";
}

function getSchemaVersion(value: Record<string, unknown>) {
  return typeof value.schemaVersion === "number" ? value.schemaVersion : 1;
}

function isGridLayoutSettings(value: unknown): value is LayoutSettings["gridLayout"] {
  return (
    typeof value === "object" &&
    value !== null &&
    "rows" in value &&
    "columns" in value &&
    typeof value.rows === "number" &&
    typeof value.columns === "number"
  );
}
