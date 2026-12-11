import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { produce } from "immer";
import { useShallow } from "zustand/react/shallow";
import { findBrandIconRecommendations, type BrandIcon } from "../../domain/brandIcons";
import { type FolderEditDraft, type ShortcutDraft } from "../../domain/drafts";
import {
  describeBackupReplacement,
  getBackupImportErrorMessage,
  parseTabStateBackup
} from "../../domain/backup";
import {
  searchProviders,
  type Folder,
  type Shortcut,
  type SearchProviderId,
  type TabState
} from "../../domain/tabState";
import type { ThemeId } from "../../domain/themes";
import {
  applyRecommendedIcon,
  createShortcutFromDraft,
  deleteFolderFromState,
  deleteShortcutFromState,
  getShortcutPageIndex,
  updateFolder,
  updateFolderFromDraft,
  resolveActiveFolder,
  resolveTopLevelTiles,
  upsertShortcut
} from "../../domain/tabOperations";
import { applyDropAction, type DropAction } from "../../domain/dropActions";
import {
  type CanvasGrid,
  type DateTimeWidgetSettings,
  type RssWidgetSettings,
  type SearchWidgetSettings,
  type ShortcutGridWidgetSettings,
  type WeatherWidgetSettings,
  type WidgetId,
  type WidgetPlacement,
  findNearestFreePlacement,
  resolveWidgetPlacement
} from "../../domain/canvas";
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
import { useTabStore } from "../../stores/useTabStore";
import { useHydrationStore } from "../../stores/useHydrationStore";

export function useNewTabController() {
  const tabState = useTabStore(
    useShallow(
      (state): TabState => ({
        canvas: state.canvas,
        layout: state.layout,
        pages: state.pages,
        schemaVersion: state.schemaVersion,
        searchProvider: state.searchProvider,
        themeId: state.themeId,
        tiles: state.tiles,
        wallpaper: state.wallpaper,
        widgetOpacity: state.widgetOpacity
      })
    )
  );
  const replaceTabState = useTabStore((state) => state.replaceState);
  const updateTabState = useTabStore((state) => state.updateState);
  const setLayout = useTabStore((state) => state.setLayout);
  const setSearchProvider = useTabStore((state) => state.setSearchProvider);
  const setTheme = useTabStore((state) => state.setTheme);
  const setWallpaper = useTabStore((state) => state.setWallpaper);
  const [shortcutDraft, setShortcutDraft] = useState<ShortcutDraft | null>(null);
  const [folderDraft, setFolderDraft] = useState<FolderEditDraft | null>(null);
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [isSettingsDrawerOpen, setIsSettingsDrawerOpen] = useState(false);
  const [wallpaperMessage, setWallpaperMessage] = useState<string | null>(null);
  const [shortcutIconMessage, setShortcutIconMessage] = useState<string | null>(null);
  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const [activeShortcutPage, setActiveShortcutPage] = useState(0);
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
        // Inline media still renders through the legacy fallback, so a failed
        // migration should not block the new-tab page.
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
      setShortcutDraft(null);
      setFolderDraft(null);
      setActiveFolderId(null);
    }

    window.addEventListener("keydown", closeOverlays);
    return () => window.removeEventListener("keydown", closeOverlays);
  }, []);

  const activeSearchProvider = useMemo(() => {
    return searchProviders[tabState.canvas.widgets.search.settings.searchProvider];
  }, [tabState.canvas.widgets.search.settings.searchProvider]);

  const topLevelTiles = useMemo(() => resolveTopLevelTiles(tabState), [tabState.pages, tabState.tiles]);
  const hasOverlayOpen = isSettingsDrawerOpen || shortcutDraft !== null || folderDraft !== null || activeFolderId !== null;
  const activeFolder = useMemo(() => resolveActiveFolder(tabState, activeFolderId), [activeFolderId, tabState.tiles]);
  const shortcutIconRecommendations = useMemo(
    () => (shortcutDraft ? findBrandIconRecommendations(shortcutDraft.title, shortcutDraft.url) : []),
    [shortcutDraft?.title, shortcutDraft?.url]
  );

  function persistState(nextState: TabState) {
    replaceTabState(nextState);
  }

  function moveToTilePage(nextState: TabState, type: "shortcut" | "folder", id: string) {
    const pageIndex = getShortcutPageIndex(nextState, id);
    if (pageIndex >= 0) {
      setActiveShortcutPage(pageIndex);
    }
  }

  function changeSearchProvider(providerId: SearchProviderId) {
    setSearchProvider(providerId);
  }

  function updateWidgetPlacement(widgetId: WidgetId, placement: WidgetPlacement, grid: CanvasGrid) {
    updateTabState((state) =>
      produce(state, (draft) => {
        const widget = draft.canvas.widgets[widgetId];
        const nextPlacement = widgetId === "search" ? { ...placement, height: 1 } : placement;
        // Placement validation stays in the domain so Canvas UI cannot persist overlap or out-of-bounds Widgets.
        widget.placement = resolveWidgetPlacement(nextPlacement, grid, draft.canvas.widgets, widgetId, widget.placement);
      })
    );
  }

  function setWidgetEnabled(widgetId: WidgetId, enabled: boolean, grid?: CanvasGrid) {
    updateTabState((state) =>
      produce(state, (draft) => {
        const widget = draft.canvas.widgets[widgetId];
        if (enabled && grid) {
          // Re-enabling a Widget may need a nearby free slot because disabled Widgets do not reserve Canvas space.
          const nextPlacement = findNearestFreePlacement(widget.placement, grid, draft.canvas.widgets, widgetId);
          if (nextPlacement) {
            widget.placement = nextPlacement;
          }
        }

        widget.enabled = enabled;
      })
    );
  }

  function changeSearchWidgetSetting<K extends keyof SearchWidgetSettings>(key: K, value: SearchWidgetSettings[K]) {
    updateTabState((state) =>
      produce(state, (draft) => {
        draft.canvas.widgets.search.settings[key] = value;
        if (key === "searchProvider") {
          // Keep the legacy top-level provider mirror in sync for persisted-state compatibility.
          draft.searchProvider = value as SearchProviderId;
        }
      })
    );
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

  function changeWeatherWidgetSetting<K extends keyof WeatherWidgetSettings>(key: K, value: WeatherWidgetSettings[K]) {
    updateTabState((state) =>
      produce(state, (draft) => {
        draft.canvas.widgets.weather.settings[key] = value;
      })
    );
  }

  function changeWeatherWidgetSettings(settings: Partial<WeatherWidgetSettings>) {
    updateTabState((state) =>
      produce(state, (draft) => {
        draft.canvas.widgets.weather.settings = {
          ...draft.canvas.widgets.weather.settings,
          ...settings
        };
      })
    );
  }

  function changeDateTimeWidgetSetting<K extends keyof DateTimeWidgetSettings>(key: K, value: DateTimeWidgetSettings[K]) {
    updateTabState((state) =>
      produce(state, (draft) => {
        draft.canvas.widgets.dateTime.settings[key] = value;
      })
    );
  }

  function changeRssWidgetSetting<K extends keyof RssWidgetSettings>(key: K, value: RssWidgetSettings[K]) {
    updateTabState((state) =>
      produce(state, (draft) => {
        draft.canvas.widgets.rss.settings[key] = value;
      })
    );
  }

  function changeRssWidgetSettings(settings: Partial<RssWidgetSettings>) {
    updateTabState((state) =>
      produce(state, (draft) => {
        draft.canvas.widgets.rss.settings = {
          ...draft.canvas.widgets.rss.settings,
          ...settings
        };
      })
    );
  }

  function changeLayout<K extends keyof TabState["layout"]>(key: K, value: TabState["layout"][K]) {
    setLayout(key, value);
  }

  function changeTheme(themeId: ThemeId) {
    setTheme(themeId);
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

  async function deleteFolder() {
    if (!folderDraft?.id) {
      return;
    }

    persistState(deleteFolderFromState(tabState, folderDraft.id));

    if (activeFolderId === folderDraft.id) {
      setActiveFolderId(null);
    }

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

  function chooseRecommendedIcon(icon: BrandIcon) {
    if (!shortcutDraft) {
      return;
    }

    setShortcutDraft(applyRecommendedIcon(shortcutDraft, icon));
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
          widget.settings.visual.backgroundOpacity = opacity;
        }
        draft.canvas.widgets.search.settings.opacity = opacity;
      })
    );
  }

  async function exportBackup() {
    try {
      setBackupMessage("Preparing backup...");
      const { state, skippedVideo, missingAssets } = await materializeBackupState(tabState);
      const backupBlob = new Blob([JSON.stringify(state, null, 2)], {
        type: "application/json"
      });
      const objectUrl = URL.createObjectURL(backupBlob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `snaptab-backup-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(objectUrl);

      if (skippedVideo) {
        setBackupMessage("Backup exported. Video wallpapers are not included in JSON backups.");
      } else if (missingAssets > 0) {
        setBackupMessage("Backup exported without some media that could not be read.");
      } else {
        setBackupMessage("Backup exported.");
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
      const importedState = parseTabStateBackup(parsedBackup);
      const shouldReplace = window.confirm(`${describeBackupReplacement(importedState)} Continue?`);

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

      await cleanupOrphanMedia(useTabStore.getState());
      setActiveFolderId(null);
      setShortcutDraft(null);
      setFolderDraft(null);
      setBackupMessage(
        migration.failedCount > 0
          ? "Backup imported, but some media could not be saved."
          : "Backup imported."
      );
    } catch (error) {
      setBackupMessage(getBackupImportErrorMessage(error));
    }
  }

  return {
    activeFolder,
    activeFolderId,
    activeSearchProvider,
    activeShortcutPage,
    backupMessage,
    changeLayout,
    changeDateTimeWidgetSetting,
    changeRssWidgetSetting,
    changeRssWidgetSettings,
    changeSearchProvider,
    changeSearchWidgetSetting,
    changeWeatherWidgetSetting,
    changeShortcutGridWidgetSetting,
    changeTheme,
    changeWallpaperSetting,
    changeWidgetOpacity,
    changeWeatherWidgetSettings,
    chooseRecommendedIcon,
    deleteFolder,
    deleteShortcut,
    dispatchDropAction,
    exportBackup,
    folderDraft,
    gridRef,
    hasOverlayOpen,
    importBackup,
    isSettingsDrawerOpen,
    openEditFolderDialog,
    openEditShortcutDialog,
    shortcutDraft,
    shortcutIconMessage,
    shortcutIconRecommendations,
    resetWallpaper,
    renameFolder,
    saveFolder,
    saveShortcut,
    setActiveFolderId,
    setActiveShortcutPage,
    setBackupMessage,
    setFolderDraft,
    setIsSettingsDrawerOpen,
    setShortcutDraft,
    setWidgetEnabled,
    tabState,
    topLevelTiles,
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
