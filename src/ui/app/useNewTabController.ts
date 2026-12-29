import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { produce } from "immer";
import { useShallow } from "zustand/react/shallow";
import { type FolderEditDraft, type ShortcutDraft } from "../../domain/drafts";
import {
  describeBackupReplacement,
  getBackupImportErrorMessage,
  parseTabStateBackupBundle
} from "../../domain/backup";
import {
  searchProviders,
  type Folder,
  type LiveWallpaperConfig,
  type Shortcut,
  type SearchProviderId,
  type TabState
} from "../../domain/tabState";
import {
  getThemePreset,
  type ThemeId
} from "../../domain/themes";
import { getLiveBackgroundMeta, type LiveBackgroundId } from "../wallpaper/liveBackgrounds";
import {
  createShortcutFromDraft,
  deleteFolderFromState,
  deleteShortcutFromState,
  getShortcutPageIndex,
  releaseFolderFromState,
  updateFolder,
  updateFolderFromDraft,
  resolveActiveFolder,
  resolveTopLevelTiles,
  upsertShortcut
} from "../../domain/tabOperations";
import { applyDropAction, type DropAction } from "../../domain/dropActions";
import {
  DEFAULT_CANVAS_PAGE_ID,
  createUniqueCanvasPageId,
  filterWidgetsOnPage,
  resolveWidgetPageId,
  type CanvasGrid,
  type SearchWidgetSettings,
  type ShortcutGridWidgetSettings,
  type ShortcutPageAnimation,
  type WidgetId,
  type WidgetPlacement,
  deriveDefaultWidgetPlacementForConstraints,
  findNearestFreePlacement,
  resolveWidgetPlacement
} from "../../domain/canvas";
import { buildDefaultWidgetSettings, type WidgetManifest } from "../../domain/widgetContract";
import { readImageFileAsDataUrl, wallpaperImageConstraints } from "../../infrastructure/fileData";
import { awaitPendingStorageWrite } from "../../infrastructure/extensionStorage";
import {
  cleanupOrphanMedia,
  createImageAssetFromDataUrl,
  createVideoAssetFromFile,
  materializeBackupState,
  migrateInlineMediaToAssets,
  wallpaperAssetInput
} from "../../infrastructure/mediaAssets";
import { deleteMediaAsset } from "../../infrastructure/mediaStore";
import { clearWidgetDataStore, exportWidgetDataMap, importWidgetDataMap } from "../../infrastructure/widgetDataStore";
import { useTabStore } from "../../stores/useTabStore";
import { useHydrationStore } from "../../stores/useHydrationStore";

export function useNewTabController() {
  const tabState = useTabStore(
    useShallow(
      (state): TabState => ({
        canvas: state.canvas,
        installedWidgets: state.installedWidgets,
        layout: state.layout,
        pages: state.pages,
        schemaVersion: state.schemaVersion,
        searchProvider: state.searchProvider,
        themeId: state.themeId,
        tiles: state.tiles,
        wallpaper: state.wallpaper,
        widgetOpacity: state.widgetOpacity,
        widgetColor: state.widgetColor,
        dynamicWidgetColor: state.dynamicWidgetColor,
        performanceMode: state.performanceMode,
        widgetRepos: state.widgetRepos
      })
    )
  );
  const replaceTabState = useTabStore((state) => state.replaceState);
  const updateTabState = useTabStore((state) => state.updateState);
  const setLayout = useTabStore((state) => state.setLayout);
  const setSearchProvider = useTabStore((state) => state.setSearchProvider);
  const setTheme = useTabStore((state) => state.setTheme);
  const setPerformanceMode = useTabStore((state) => state.setPerformanceMode);
  const setWallpaper = useTabStore((state) => state.setWallpaper);
  const installWidgetInStore = useTabStore((state) => state.installWidget);
  const uninstallWidgetInStore = useTabStore((state) => state.uninstallWidget);
  const resetWidgetDataInState = useTabStore((state) => state.resetWidgetDataInState);
  const updateWidgetSettingInStore = useTabStore((state) => state.updateWidgetSetting);
  const updateWidgetSettingsInStore = useTabStore((state) => state.updateWidgetSettings);
  const setWidgetPlacementInStore = useTabStore((state) => state.setWidgetPlacement);
  const setWidgetEnabledInStore = useTabStore((state) => state.setWidgetEnabledState);
  const setCanvasPageAnimationInStore = useTabStore((state) => state.setCanvasPageAnimation);
  const setCanvasHomePageInStore = useTabStore((state) => state.setCanvasHomePage);
  const setCanvasShowPageDotsInStore = useTabStore((state) => state.setCanvasShowPageDots);
  const addCanvasPageInStore = useTabStore((state) => state.addCanvasPage);
  const removeCanvasPageInStore = useTabStore((state) => state.removeCanvasPage);
  const moveWidgetToCanvasPageInStore = useTabStore((state) => state.moveWidgetToCanvasPage);
  const compactCanvasPagesInStore = useTabStore((state) => state.compactCanvasPages);

  const [shortcutDraft, setShortcutDraft] = useState<ShortcutDraft | null>(null);
  const [folderDraft, setFolderDraft] = useState<FolderEditDraft | null>(null);
  const [activeFolderId, setActiveFolderIdState] = useState<string | null>(null);
  const [activeFolderOriginRect, setActiveFolderOriginRect] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);

  function setActiveFolderId(
    folderId: string | null,
    originRect?: { left: number; top: number; width: number; height: number } | null
  ) {
    setActiveFolderIdState(folderId);
    setActiveFolderOriginRect(folderId ? (originRect ?? null) : null);
  }

  const [isSettingsDrawerOpen, setIsSettingsDrawerOpen] = useState(false);
  const [isWidgetStoreOpen, setIsWidgetStoreOpen] = useState(false);
  const [wallpaperMessage, setWallpaperMessage] = useState<string | null>(null);
  const [shortcutIconMessage, setShortcutIconMessage] = useState<string | null>(null);
  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const [activeShortcutPage, setActiveShortcutPage] = useState(0);
  const [activeCanvasPageId, setActiveCanvasPageId] = useState<string>(DEFAULT_CANVAS_PAGE_ID);
  const [shortcutAnimPreviewNonce, setShortcutAnimPreviewNonce] = useState(0);
  const [canvasAnimPreviewNonce, setCanvasAnimPreviewNonce] = useState(0);
  const previewShortcutPageAnimation = useCallback(() => {
    setShortcutAnimPreviewNonce((current) => current + 1);
  }, []);
  const previewFolderTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previewCanvasPageAnimation = useCallback(() => {
    setCanvasAnimPreviewNonce((current) => current + 1);
  }, []);
  const previewFolderAnimation = useCallback((): boolean => {
    if (previewFolderTimerRef.current) {
      clearTimeout(previewFolderTimerRef.current);
      previewFolderTimerRef.current = null;
    }

    const folderEl = document.querySelector<HTMLElement>('.shortcut-grid-stage [data-tile-key^="folder:"]');
    let folderId: string | null = null;
    let originRect: { left: number; top: number; width: number; height: number } | null = null;

    if (folderEl) {
      const key = folderEl.getAttribute("data-tile-key") ?? "";
      folderId = key.startsWith("folder:") ? key.slice("folder:".length) : null;
      const iconEl = folderEl.querySelector(".quick-link-icon") ?? folderEl;
      const rect = iconEl.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        originRect = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
      }
    } else {
      const firstFolder = Object.values(useTabStore.getState().tiles).find((tile) => tile.kind === "folder");
      folderId = firstFolder?.id ?? null;
    }

    if (!folderId) {
      return false;
    }

    const targetId = folderId;
    setActiveFolderId(targetId, originRect);
    previewFolderTimerRef.current = setTimeout(() => {
      previewFolderTimerRef.current = null;
      setActiveFolderIdState((current) => (current === targetId ? null : current));
    }, 820);
    return true;
  }, []);
  const hasSyncedHomePageRef = useRef(false);
  const gridRef = useRef<HTMLElement | null>(null);
  const hasHydrated = useHydrationStore((state) => state.hasHydrated);
  const hasStartedMediaMigration = useRef(false);
  const wallpaperUploadInFlight = useRef(false);

  useEffect(() => {
    if (!shortcutDraft) {
      setShortcutIconMessage(null);
    }
  }, [shortcutDraft]);

  useEffect(() => {
    if (!hasHydrated) {
      return;
    }
    const pages = tabState.canvas.pages;
    if (!hasSyncedHomePageRef.current) {
      hasSyncedHomePageRef.current = true;
      setActiveCanvasPageId(tabState.canvas.homePageId);
      return;
    }
    if (!pages.some((page) => page.id === activeCanvasPageId)) {
      setActiveCanvasPageId(tabState.canvas.homePageId);
    }
  }, [activeCanvasPageId, hasHydrated, tabState.canvas.homePageId, tabState.canvas.pages]);

  useEffect(() => {
    if (!hasHydrated || hasStartedMediaMigration.current) {
      return;
    }

    hasStartedMediaMigration.current = true;
    let cancelled = false;

    void (async () => {
      try {
        const currentState = useTabStore.getState();
        const migration = await migrateInlineMediaToAssets(currentState);
        if (cancelled) {
          return;
        }

        if (migration.state !== currentState) {
          replaceTabState(migration.state);
          await awaitPendingStorageWrite();
        }
      } catch (error) {
        console.error("SnapTab could not move saved media into local asset storage.", error);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [hasHydrated, replaceTabState]);

  useEffect(() => {
    function closeOverlays(event: KeyboardEvent) {
      if (event.key !== "Escape") {
        return;
      }

      setIsSettingsDrawerOpen(false);
      setIsWidgetStoreOpen(false);
      setShortcutDraft(null);
      setFolderDraft(null);
      setActiveFolderId(null);
    }

    window.addEventListener("keydown", closeOverlays);
    return () => window.removeEventListener("keydown", closeOverlays);
  }, []);

  const activeSearchProvider = useMemo(() => {
    const searchSettings = tabState.canvas.widgets.search.settings;
    if (searchSettings.activeCustomEngineId) {
      const custom = (searchSettings.customSearchEngines ?? []).find(
        (engine) => engine.id === searchSettings.activeCustomEngineId
      );
      if (custom) {
        return { label: custom.label };
      }
    }
    return searchProviders[searchSettings.searchProvider];
  }, [
    tabState.canvas.widgets.search.settings.activeCustomEngineId,
    tabState.canvas.widgets.search.settings.customSearchEngines,
    tabState.canvas.widgets.search.settings.searchProvider
  ]);

  const topLevelTiles = useMemo(() => resolveTopLevelTiles(tabState), [tabState.pages, tabState.tiles]);
  const hasOverlayOpen =
    isSettingsDrawerOpen || isWidgetStoreOpen || shortcutDraft !== null || folderDraft !== null || activeFolderId !== null;
  const activeFolder = useMemo(() => resolveActiveFolder(tabState, activeFolderId), [activeFolderId, tabState.tiles]);

  function persistState(nextState: TabState) {
    replaceTabState(nextState);
  }

  function moveToTilePage(nextState: TabState, _type: "shortcut" | "folder", id: string) {
    const pageIndex = getShortcutPageIndex(nextState, id);
    if (pageIndex >= 0) {
      setActiveShortcutPage(pageIndex);
    }
  }

  function changeSearchProvider(providerId: SearchProviderId) {
    setSearchProvider(providerId);
  }

  function updateWidgetPlacement(widgetId: WidgetId, placement: WidgetPlacement, grid: CanvasGrid) {
    const current = useTabStore.getState();
    const widget = current.canvas.widgets[widgetId];
    if (!widget) {
      return;
    }
    const targetPageId = resolveWidgetPageId(
      placement.pageId ? placement : widget.placement,
      current.canvas.pages,
      current.canvas.homePageId
    );
    const siblings = filterWidgetsOnPage(
      current.canvas.widgets,
      targetPageId,
      current.canvas.pages,
      current.canvas.homePageId
    );
    const fixedHeight = current.installedWidgets[widgetId]?.manifest?.placement.fixedHeight;
    const nextPlacement = {
      ...(fixedHeight !== undefined ? { ...placement, height: fixedHeight } : placement),
      pageId: targetPageId
    };
    const resolved = resolveWidgetPlacement(nextPlacement, grid, siblings, widgetId, {
      ...widget.placement,
      pageId: targetPageId
    });
    setWidgetPlacementInStore(widgetId, { ...resolved, pageId: targetPageId });
  }

  function setWidgetEnabled(widgetId: WidgetId, enabled: boolean, grid?: CanvasGrid) {
    const current = useTabStore.getState();
    const widget = current.canvas.widgets[widgetId];
    if (!widget) {
      return;
    }
    const targetPageId = resolveWidgetPageId(
      widget.placement,
      current.canvas.pages,
      current.canvas.homePageId
    );
    const siblings = filterWidgetsOnPage(
      current.canvas.widgets,
      targetPageId,
      current.canvas.pages,
      current.canvas.homePageId
    );
    const nextPlacement =
      enabled && grid
        ? findNearestFreePlacement(
            { ...widget.placement, pageId: targetPageId },
            grid,
            siblings,
            widgetId
          ) ?? undefined
        : undefined;
    setWidgetEnabledInStore(
      widgetId,
      enabled,
      nextPlacement ? { ...nextPlacement, pageId: targetPageId } : undefined
    );
  }

  function moveWidgetToCanvasPage(widgetId: WidgetId, targetPageId: string, grid: CanvasGrid, compact = true) {
    const current = useTabStore.getState();
    const widget = current.canvas.widgets[widgetId];
    if (!widget) {
      return;
    }
    const pageExists = current.canvas.pages.some((page) => page.id === targetPageId);
    const siblings = pageExists
      ? filterWidgetsOnPage(current.canvas.widgets, targetPageId, current.canvas.pages, current.canvas.homePageId)
      : ({} as typeof current.canvas.widgets);
    const preferred = { ...widget.placement, pageId: targetPageId };
    const resolved = findNearestFreePlacement(preferred, grid, siblings, widgetId) ?? preferred;
    moveWidgetToCanvasPageInStore(widgetId, targetPageId, { ...resolved, pageId: targetPageId }, compact);
    setActiveCanvasPageId(targetPageId);
  }

  function setCanvasPageAnimation(animation: ShortcutPageAnimation) {
    setCanvasPageAnimationInStore(animation);
  }

  function setCanvasHomePage(pageId: string) {
    setCanvasHomePageInStore(pageId);
  }

  function setCanvasShowPageDots(show: boolean) {
    setCanvasShowPageDotsInStore(show);
  }

  function addCanvasPage(label?: string): string {
    const createdId = addCanvasPageInStore(label);
    if (createdId) {
      setActiveCanvasPageId(createdId);
    }
    return createdId;
  }

  function removeCanvasPage(pageId: string) {
    removeCanvasPageInStore(pageId);
  }

  function compactCanvasPages(preservePageId?: string) {
    compactCanvasPagesInStore(preservePageId);
  }

  function changeWidgetSetting(widgetId: WidgetId, key: string, value: unknown) {
    updateWidgetSettingInStore(widgetId, key, value);
  }

  function changeWidgetSettings(widgetId: WidgetId, patch: Record<string, unknown>) {
    updateWidgetSettingsInStore(widgetId, patch);
  }

  function changeSearchWidgetSetting<K extends keyof SearchWidgetSettings>(key: K, value: SearchWidgetSettings[K]) {
    updateWidgetSettingInStore("search", key, value);
  }

  function changeShortcutGridWidgetSetting<K extends keyof ShortcutGridWidgetSettings>(
    key: K,
    value: ShortcutGridWidgetSettings[K],
    grid?: CanvasGrid & { cellWidth: number; cellHeight: number }
  ) {
    updateTabState((state) =>
      produce(state, (draft) => {
        const widget = draft.canvas.widgets.shortcutGrid;
        const previousSettings = widget.settings;
        widget.settings[key] = value;

        if (key === "iconSize" && typeof value === "number" && grid) {
          const currentWidth = widget.placement.width * grid.cellWidth;
          const currentHeight = widget.placement.height * grid.cellHeight;
          const previousScale = previousSettings.iconSize / 100;
          const nextScale = value / 100;
          const previousTileWidth = Math.max(84, 86 * previousScale + 30);
          const previousTileHeight = Math.max(84, 86 * previousScale + (previousSettings.showLabels ? 42 : 18));
          const columns = Math.max(1, Math.floor(currentWidth / previousTileWidth));
          const rows = Math.max(1, Math.floor((currentHeight - 56) / previousTileHeight));
          const nextTileWidth = Math.max(84, 86 * nextScale + 30);
          const nextTileHeight = Math.max(84, 86 * nextScale + (widget.settings.showLabels ? 42 : 18));
          const nextPlacement = {
            ...widget.placement,
            width: Math.max(widget.placement.width, Math.ceil((columns * nextTileWidth) / grid.cellWidth)),
            height: Math.max(widget.placement.height, Math.ceil((rows * nextTileHeight + 56) / grid.cellHeight))
          };

          widget.placement = resolveWidgetPlacement(nextPlacement, grid, draft.canvas.widgets, "shortcutGrid", widget.placement);
        }
      })
    );
  }

  function installWidget(manifest: WidgetManifest, repoId: string, grid: CanvasGrid) {
    const current = useTabStore.getState();
    const preferred = deriveDefaultWidgetPlacementForConstraints(grid, manifest.placement);
    const orderedPages = [
      ...current.canvas.pages.filter((page) => page.id === activeCanvasPageId),
      ...current.canvas.pages.filter((page) => page.id !== activeCanvasPageId)
    ];

    let targetPageId: string | null = null;
    let resolved: WidgetPlacement | null = null;

    for (const page of orderedPages) {
      const siblings = filterWidgetsOnPage(
        current.canvas.widgets,
        page.id,
        current.canvas.pages,
        current.canvas.homePageId
      );
      const fit = findNearestFreePlacement({ ...preferred, pageId: page.id }, grid, siblings, manifest.id);
      if (fit) {
        targetPageId = page.id;
        resolved = { ...fit, pageId: page.id };
        break;
      }
    }

    // No room on any existing page -> automatically create a new canvas page and switch to it.
    if (!targetPageId || !resolved) {
      targetPageId = createUniqueCanvasPageId(current.canvas.pages);
      resolved = { ...preferred, pageId: targetPageId };
    }

    const defaultSettings = buildDefaultWidgetSettings(manifest);

    installWidgetInStore(
      {
        id: manifest.id,
        installed: true,
        installedAt: new Date().toISOString(),
        repoId,
        manifest
      },
      resolved,
      defaultSettings
    );
    setActiveCanvasPageId(targetPageId);
  }

  function uninstallWidget(widgetId: WidgetId) {
    uninstallWidgetInStore(widgetId);
  }

  function resetWidget(widgetId: WidgetId, grid: CanvasGrid) {
    const manifest = tabState.installedWidgets[widgetId]?.manifest;
    if (!manifest) {
      return;
    }

    const preferred = deriveDefaultWidgetPlacementForConstraints(grid, manifest.placement);
    const resolved = findNearestFreePlacement(preferred, grid, tabState.canvas.widgets, widgetId) ?? preferred;
    resetWidgetDataInState(widgetId, buildDefaultWidgetSettings(manifest), resolved);
    void clearWidgetDataStore(widgetId).catch(() => {});
  }

  function openWidgetStore() {
    setIsSettingsDrawerOpen(false);
    setIsWidgetStoreOpen(true);
  }

  function openSettingsDrawer() {
    setIsWidgetStoreOpen(false);
    setIsSettingsDrawerOpen(true);
  }

  function changeLayout<K extends keyof TabState["layout"]>(key: K, value: TabState["layout"][K]) {
    setLayout(key, value);
  }

  function changeTheme(themeId: ThemeId) {
    setTheme(themeId);
  }

  function changePerformanceMode(mode: TabState["performanceMode"]) {
    setPerformanceMode(mode);
  }

  function renameFolder(folderId: string, title: string) {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      return;
    }

    updateTabState((state) =>
      produce(state, (draft) => {
        const folder = draft.tiles[folderId];
        if (folder?.kind !== "folder") {
          return;
        }

        folder.title = trimmedTitle;
        folder.icon.label = (trimmedTitle.slice(0, 1) || "?").toUpperCase();
      })
    );
  }

  function openEditShortcutDialog(shortcut: Shortcut, folderId: string | null = null) {
    setShortcutIconMessage(null);
    setShortcutDraft({
      id: shortcut.id,
      folderId,
      title: shortcut.title,
      url: shortcut.url,
      iconLabel: shortcut.icon.label,
      iconBackground: shortcut.icon.background,
      iconImageDataUrl: shortcut.icon.imageDataUrl ?? null,
      iconMediaId: shortcut.icon.imageMediaId ?? null,
      brandIconId: shortcut.icon.brandIconId ?? null
    });
  }

  function openEditFolderDialog(folder: Folder) {
    setFolderDraft({
      id: folder.id,
      title: folder.title,
      iconLabel: folder.icon.label,
      iconBackground: folder.icon.background
    });
  }

  async function saveShortcut(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!shortcutDraft) {
      return;
    }

    let draft = shortcutDraft;
    let createdMediaId: string | null = null;

    if (draft.iconImageDataUrl?.startsWith("data:")) {
      try {
        setShortcutIconMessage("Saving icon...");
        const asset = await createImageAssetFromDataUrl(draft.iconImageDataUrl);
        createdMediaId = asset.id;
        draft = { ...draft, iconImageDataUrl: null, iconMediaId: asset.id };
      } catch (error) {
        setShortcutIconMessage(error instanceof Error ? error.message : "Could not save that image.");
        return;
      }
    }

    const nextShortcut = createShortcutFromDraft(draft);
    if (!nextShortcut) {
      deleteMediaAssetQuietly(createdMediaId);
      return;
    }

    const previousTile = draft.id ? tabState.tiles[draft.id] : undefined;
    const nextState = upsertShortcut(tabState, nextShortcut, draft);
    persistState(nextState);
    if (!draft.id && !draft.folderId) {
      moveToTilePage(nextState, "shortcut", nextShortcut.id);
    }

    const writeError = await awaitPendingStorageWrite();
    if (writeError) {
      replaceTabState(tabState);
      await awaitPendingStorageWrite();
      deleteMediaAssetQuietly(createdMediaId);
      setShortcutIconMessage(getStorageWriteErrorMessage(writeError, "save the shortcut"));
      return;
    }

    const previousMediaId = previousTile?.kind === "shortcut" ? previousTile.icon.imageMediaId : null;
    if (previousMediaId && previousMediaId !== nextShortcut.icon.imageMediaId) {
      deleteMediaAssetQuietly(previousMediaId);
    }

    setShortcutIconMessage(null);
    setShortcutDraft(null);
  }

  async function deleteShortcut() {
    if (!shortcutDraft?.id) {
      return;
    }

    const tile = tabState.tiles[shortcutDraft.id];
    const mediaId = tile?.kind === "shortcut" ? tile.icon.imageMediaId : null;
    persistState(deleteShortcutFromState(tabState, shortcutDraft));
    setShortcutDraft(null);

    const writeError = await awaitPendingStorageWrite();
    if (!writeError) {
      deleteMediaAssetQuietly(mediaId);
    }
  }

  async function saveFolder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!folderDraft) {
      return;
    }

    const nextFolder = updateFolderFromDraft(tabState, folderDraft);
    if (!nextFolder) {
      return;
    }

    const nextState = updateFolder(tabState, nextFolder);
    persistState(nextState);
    setFolderDraft(null);
  }

  function deleteFolderById(folderId: string) {
    const current = useTabStore.getState();
    persistState(deleteFolderFromState(current, folderId));
    setActiveFolderIdState((active) => (active === folderId ? null : active));
  }

  function releaseFolderById(folderId: string) {
    const current = useTabStore.getState();
    persistState(releaseFolderFromState(current, folderId));
    setActiveFolderIdState((active) => (active === folderId ? null : active));
  }

  async function deleteFolder() {
    if (!folderDraft?.id) {
      return;
    }

    deleteFolderById(folderDraft.id);
    setFolderDraft(null);
  }

  function dispatchDropAction(action: DropAction) {
    updateTabState((state) =>
      produce(state, (draft) => {
        applyDropAction(draft, action);
      })
    );
  }

  async function uploadWallpaper(file: File | null) {
    if (!file) {
      return;
    }

    const isImage = file.type.startsWith("image/");
    const isVideo = file.type.startsWith("video/");
    if (!isImage && !isVideo) {
      setWallpaperMessage("Choose an image or video file.");
      return;
    }

    if (wallpaperUploadInFlight.current) {
      return;
    }

    wallpaperUploadInFlight.current = true;
    const previousWallpaper = tabState.wallpaper;
    let createdMediaId: string | null = null;

    try {
      setWallpaperMessage(isVideo ? "Saving video wallpaper..." : "Saving wallpaper...");
      const asset = isVideo
        ? await createVideoAssetFromFile(file)
        : await createImageAssetFromDataUrl(await readImageFileAsDataUrl(file, wallpaperImageConstraints));
      createdMediaId = asset.id;
      setWallpaper(wallpaperAssetInput(asset, previousWallpaper));

      const writeError = await awaitPendingStorageWrite();
      if (writeError) {
        setWallpaper(previousWallpaper);
        await awaitPendingStorageWrite();
        deleteMediaAssetQuietly(createdMediaId);
        setWallpaperMessage(getWallpaperSaveErrorMessage(writeError));
        return;
      }

      if (previousWallpaper.mediaId && previousWallpaper.mediaId !== createdMediaId) {
        deleteMediaAssetQuietly(previousWallpaper.mediaId);
      }
      setWallpaperMessage(isVideo ? "Video wallpaper saved." : "Wallpaper saved.");
    } catch (error) {
      deleteMediaAssetQuietly(createdMediaId);
      setWallpaperMessage(error instanceof Error ? error.message : "Could not save. Try a smaller file.");
    } finally {
      wallpaperUploadInFlight.current = false;
    }
  }

  async function setLiveWallpaper(id: LiveBackgroundId) {
    const previousWallpaper = tabState.wallpaper;
    const isSame = previousWallpaper.type === "live" && previousWallpaper.value === id;
    setWallpaper({
      type: "live",
      value: id,
      mediaId: null,
      dim: previousWallpaper.dim,
      blur: previousWallpaper.blur,
      liveConfig: isSame
        ? previousWallpaper.liveConfig
        : {
            preset: getLiveBackgroundMeta(id).defaultPresetId,
            speed: previousWallpaper.liveConfig?.speed ?? 1,
            mouseInteraction: previousWallpaper.liveConfig?.mouseInteraction ?? true
          }
    });

    const writeError = await awaitPendingStorageWrite();
    if (writeError) {
      setWallpaper(previousWallpaper);
      await awaitPendingStorageWrite();
      setWallpaperMessage(getWallpaperSaveErrorMessage(writeError));
      return;
    }

    deleteMediaAssetQuietly(previousWallpaper.mediaId);
    setWallpaperMessage(`${getLiveBackgroundMeta(id).name} live background applied.`);
  }

  function updateLiveWallpaperConfig(patch: Partial<LiveWallpaperConfig>) {
    const current = tabState.wallpaper;
    if (current.type !== "live") {
      return;
    }
    setWallpaper({
      ...current,
      liveConfig: {
        ...current.liveConfig,
        ...patch
      }
    });
  }

  async function setWallpaperFromUrl(rawUrl: string) {
    const trimmed = rawUrl.trim();
    if (!trimmed) {
      setWallpaperMessage("Enter an image or video URL.");
      return;
    }

    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      setWallpaperMessage("Enter a valid http(s) URL.");
      return;
    }

    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      setWallpaperMessage("URL must start with http:// or https://.");
      return;
    }

    const isVideo = /\.(mp4|webm|ogv|ogg|mov|m4v)(?:[?#]|$)/i.test(parsed.pathname);
    const previousWallpaper = tabState.wallpaper;
    setWallpaper({
      type: isVideo ? "video" : "image",
      value: parsed.toString(),
      mediaId: null,
      dim: previousWallpaper.dim,
      blur: previousWallpaper.blur
    });

    const writeError = await awaitPendingStorageWrite();
    if (writeError) {
      setWallpaper(previousWallpaper);
      await awaitPendingStorageWrite();
      setWallpaperMessage(getWallpaperSaveErrorMessage(writeError));
      return;
    }

    deleteMediaAssetQuietly(previousWallpaper.mediaId);
    setWallpaperMessage(isVideo ? "Video URL wallpaper applied." : "Image URL wallpaper applied.");
  }

  async function resetWallpaper() {
    const previousWallpaper = tabState.wallpaper;
    setWallpaper({
      type: "none",
      value: null,
      mediaId: null,
      dim: previousWallpaper.dim,
      blur: previousWallpaper.blur
    });

    const writeError = await awaitPendingStorageWrite();
    if (writeError) {
      setWallpaper(previousWallpaper);
      await awaitPendingStorageWrite();
      setWallpaperMessage(getWallpaperSaveErrorMessage(writeError));
      return;
    }

    deleteMediaAssetQuietly(previousWallpaper.mediaId);
    setWallpaperMessage("Wallpaper reset.");
  }

  async function changeWallpaperSetting(key: "dim" | "blur", value: number) {
    setWallpaper({
      ...tabState.wallpaper,
      [key]: value
    });
  }

  function changeWidgetOpacity(value: number) {
    const opacity = Math.min(100, Math.max(0, Math.round(value)));
    updateTabState((state) =>
      produce(state, (draft) => {
        draft.widgetOpacity = opacity;
        for (const widget of Object.values(draft.canvas.widgets)) {
          if (widget?.settings?.visual) {
            widget.settings.visual.backgroundOpacity = opacity;
          }
        }
        if (draft.canvas.widgets.search?.settings) {
          draft.canvas.widgets.search.settings.opacity = opacity;
        }
      })
    );
  }

  function changeWidgetColor(value: string) {
    const normalized = /^#[0-9a-f]{6}$/i.test(value.trim()) ? value.trim().toLowerCase() : "#0f172a";
    updateTabState((state) =>
      produce(state, (draft) => {
        draft.dynamicWidgetColor = false;
        draft.widgetColor = normalized;
        for (const widget of Object.values(draft.canvas.widgets)) {
          if (widget?.settings?.visual) {
            widget.settings.visual.backgroundColor = normalized;
            widget.settings.visual.showBackground = true;
          }
        }
      })
    );
  }

  function applyDynamicWidgetColor(surfaceHex: string) {
    const normalized = /^#[0-9a-f]{6}$/i.test(surfaceHex.trim()) ? surfaceHex.trim().toLowerCase() : "#0f172a";
    updateTabState((state) =>
      produce(state, (draft) => {
        draft.widgetColor = normalized;
        for (const widget of Object.values(draft.canvas.widgets)) {
          if (widget?.settings?.visual) {
            widget.settings.visual.backgroundColor = normalized;
            widget.settings.visual.showBackground = true;
          }
        }
      })
    );
  }

  function toggleDynamicWidgetColor(enabled: boolean) {
    updateTabState((state) =>
      produce(state, (draft) => {
        draft.dynamicWidgetColor = enabled;
      })
    );
  }

  async function exportBackup() {
    try {
      setBackupMessage("Preparing backup...");
      const { state, skippedVideo, missingAssets } = await materializeBackupState(tabState);
      const widgetIds = [
        ...Object.keys(state.canvas.widgets),
        ...Object.keys(state.installedWidgets)
      ];
      const widgetData = await exportWidgetDataMap(widgetIds);
      const backupPayload = {
        ...state,
        widgetData
      };
      const backupBlob = new Blob([JSON.stringify(backupPayload, null, 2)], {
        type: "application/json"
      });
      const objectUrl = URL.createObjectURL(backupBlob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `snaptab-backup-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(objectUrl);

      if (skippedVideo) {
        setBackupMessage("Backup exported (all settings, widgets, repos, and widget data; video wallpapers are skipped).");
      } else if (missingAssets > 0) {
        setBackupMessage("Backup exported without some media that could not be read.");
      } else {
        setBackupMessage("Backup exported with all settings, widgets, repos, and widget data.");
      }
    } catch (error) {
      setBackupMessage(error instanceof Error ? error.message : "Could not export the backup.");
    }
  }

  async function importBackup(file: File | null) {
    if (!file) {
      return;
    }

    try {
      const backupText = await file.text();
      const parsedBackup = JSON.parse(backupText) as unknown;
      const { state: importedState, widgetData } = parseTabStateBackupBundle(parsedBackup);
      const widgetDataCount = Object.keys(widgetData).length;
      const shouldReplace = window.confirm(`${describeBackupReplacement(importedState, widgetDataCount)} Continue?`);

      if (!shouldReplace) {
        setBackupMessage("Import cancelled.");
        return;
      }

      const migration = await migrateInlineMediaToAssets(importedState);
      persistState(migration.state);
      const writeError = await awaitPendingStorageWrite();
      if (writeError) {
        setBackupMessage(getStorageWriteErrorMessage(writeError, "import the backup"));
        return;
      }

      if (widgetDataCount > 0) {
        await importWidgetDataMap(widgetData).catch(() => {});
      }

      await cleanupOrphanMedia(useTabStore.getState());
      setActiveFolderId(null);
      setShortcutDraft(null);
      setFolderDraft(null);
      setBackupMessage(
        migration.failedCount > 0
          ? "Backup imported, but some media could not be saved."
          : "Backup imported with all settings, widgets, repos, and widget data."
      );
    } catch (error) {
      setBackupMessage(getBackupImportErrorMessage(error));
    }
  }

  return {
    activeFolder,
    activeFolderId,
    activeFolderOriginRect,
    activeCanvasPageId,
    setActiveCanvasPageId,
    canvasAnimPreviewNonce,
    shortcutAnimPreviewNonce,
    previewCanvasPageAnimation,
    previewShortcutPageAnimation,
    previewFolderAnimation,
    setCanvasPageAnimation,
    setCanvasHomePage,
    setCanvasShowPageDots,
    addCanvasPage,
    removeCanvasPage,
    moveWidgetToCanvasPage,
    compactCanvasPages,
    activeSearchProvider,
    activeShortcutPage,
    backupMessage,
    changeLayout,
    changeSearchProvider,
    changeSearchWidgetSetting,
    changeShortcutGridWidgetSetting,
    changeTheme,
    changePerformanceMode,
    changeWallpaperSetting,
    changeWidgetOpacity,
    changeWidgetColor,
    applyDynamicWidgetColor,
    toggleDynamicWidgetColor,
    changeWidgetSetting,
    changeWidgetSettings,
    deleteFolder,
    deleteFolderById,
    deleteShortcut,
    releaseFolderById,
    dispatchDropAction,
    exportBackup,
    folderDraft,
    gridRef,
    hasOverlayOpen,
    importBackup,
    installWidget,
    isSettingsDrawerOpen,
    isWidgetStoreOpen,
    openEditFolderDialog,
    openEditShortcutDialog,
    openSettingsDrawer,
    openWidgetStore,
    resetWidget,
    shortcutDraft,
    shortcutIconMessage,
    resetWallpaper,
    setLiveWallpaper,
    setWallpaperFromUrl,
    updateLiveWallpaperConfig,
    renameFolder,
    saveFolder,
    saveShortcut,
    setActiveFolderId,
    setActiveShortcutPage,
    setBackupMessage,
    setFolderDraft,
    setIsSettingsDrawerOpen,
    setIsWidgetStoreOpen,
    setShortcutDraft,
    setWidgetEnabled,
    tabState,
    topLevelTiles,
    uninstallWidget,
    updateWidgetPlacement,
    uploadWallpaper,
    wallpaperMessage
  };
}

function getWallpaperSaveErrorMessage(error: Error) {
  const message = error.message.toLowerCase();
  if (message.includes("quota")) {
    return "Browser storage is full. Try a smaller file or remove an existing one.";
  }

  return `Could not save the wallpaper: ${error.message}`;
}

function getStorageWriteErrorMessage(error: Error, action: string) {
  const message = error.message.toLowerCase();
  if (message.includes("quota")) {
    return "Browser storage is full. Remove some media or shortcuts and try again.";
  }

  return `Could not ${action}: ${error.message}`;
}

function deleteMediaAssetQuietly(mediaId: string | null | undefined) {
  if (!mediaId) {
    return;
  }

  void deleteMediaAsset(mediaId).catch(() => {
    // Orphaned media is harmless; the UI only reads ids referenced by state.
  });
}
