import { CSSProperties, Suspense, lazy, useEffect, useRef, useState } from "react";
import { Check, LayoutGrid, Settings, SlidersHorizontal, Store } from "lucide-react";
import { AnimatePresence, MotionConfig } from "motion/react";
import { getThemePreset } from "../../domain/themes";
import { subscribeToExternalTabStateChanges, useTabStore } from "../../stores/useTabStore";
import { useHydrationStore } from "../../stores/useHydrationStore";
import type { DragSource } from "../drag/dragModel";
import { CanvasWidgetHost } from "../canvas";
import { useNewTabController } from "./useNewTabController";
import { useCanvasMetrics } from "../canvas";
import { useWallpaperSource } from "../media";
import { LiveWallpaper } from "../wallpaper/LiveWallpaper";
import { isLiveBackgroundId } from "../wallpaper/liveBackgrounds";

const SettingsDrawer = lazy(() => import("../settings/SettingsDrawer").then((module) => ({ default: module.SettingsDrawer })));
const WidgetStoreDrawer = lazy(() => import("../store/WidgetStoreDrawer").then((module) => ({ default: module.WidgetStoreDrawer })));
const FolderModal = lazy(() => import("../modals/FolderModal").then((module) => ({ default: module.FolderModal })));
const ShortcutModal = lazy(() => import("../modals/ShortcutModal").then((module) => ({ default: module.ShortcutModal })));
const FolderPanel = lazy(() => import("../widgets/shortcut-grid/FolderPanel").then((module) => ({ default: module.FolderPanel })));

export function App() {
  const controller = useNewTabController();
  const hasHydrated = useHydrationStore((state) => state.hasHydrated);
  const hydrationError = useHydrationStore((state) => state.hydrationError);
  const [query, setQuery] = useState("");
  const [isCanvasEditMode, setIsCanvasEditMode] = useState(false);
  const [canvasMenuTrigger, setCanvasMenuTrigger] = useState<{ nonce: number; x: number; y: number } | null>(null);
  const [outgoingDragSource, setOutgoingDragSource] = useState<DragSource | null>(null);
  const wallpaperVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => subscribeToExternalTabStateChanges(), []);

  const tabState = controller.tabState;
  const canvasMetrics = useCanvasMetrics(tabState.canvas.targetCellSize);
  const searchWidget = tabState.canvas.widgets.search;
  const searchSettings = searchWidget.settings;
  const theme = getThemePreset(tabState.themeId);
  const wallpaperSource = useWallpaperSource(tabState.wallpaper);

  useEffect(() => {
    if (wallpaperSource?.kind !== "video") {
      return;
    }

    const video = wallpaperVideoRef.current;
    if (!video) {
      return;
    }

    const syncPlayback = () => {
      if (document.visibilityState === "hidden") {
        video.pause();
        return;
      }

      void video.play().catch(() => {
        // Autoplay can be blocked; the poster/first frame remains visible.
      });
    };

    document.addEventListener("visibilitychange", syncPlayback);
    syncPlayback();
    return () => document.removeEventListener("visibilitychange", syncPlayback);
  }, [wallpaperSource?.kind, wallpaperSource?.url]);

  const searchBoxHeight = Math.max(44, searchWidget.placement.height * canvasMetrics.cellHeight);
  const searchBoxRoundness = Math.min(100, Math.max(0, searchSettings.radius));
  const searchBoxRadius = (searchBoxHeight / 2) * (searchBoxRoundness / 100);

  const layoutStyle = {
    ...theme.tokens,
    "--search-box-size": "100%",
    "--search-box-height": `${searchBoxHeight}px`,
    "--search-box-mark-size": `${Math.max(24, (32 * tabState.layout.searchBoxSize) / 100)}px`,
    "--search-box-font-size": `${Math.max(15, (18 * tabState.layout.searchBoxSize) / 100)}px`,
    "--search-category-font-size": `${Math.max(13, (16 * tabState.layout.searchBoxSize) / 100)}px`,
    "--search-category-gap": `${Math.max(14, (38 * tabState.layout.searchBoxSize) / 100)}px`,
    "--search-box-radius": `${searchBoxRadius}px`,
    "--search-box-opacity": `${searchSettings.opacity / 100}`,
    "--wallpaper-dim": `${tabState.wallpaper.dim / 100}`,
    "--wallpaper-blur": `${tabState.wallpaper.blur}px`
  } as CSSProperties;

  if (hydrationError) {
    return (
      <main className="new-tab loading">
        <section className="loading-panel" role="alert">
          <h1>SnapTab could not load your saved data</h1>
          <p>{hydrationError}</p>
          <p>Your existing data has not been changed.</p>
          <button
            className="primary-button"
            type="button"
            onClick={() => {
              useHydrationStore.getState().resetHydration();
              void useTabStore.persist.rehydrate();
            }}
          >
            Try again
          </button>
        </section>
      </main>
    );
  }

  if (!hasHydrated) {
    return <main className="new-tab loading">Loading</main>;
  }

  return (
    <MotionConfig reducedMotion="user">
      <main className="new-tab" data-theme={theme.id} style={layoutStyle}>
        <div className="wallpaper" aria-hidden="true">
          {tabState.wallpaper.type === "live" && isLiveBackgroundId(tabState.wallpaper.value) ? (
            <LiveWallpaper config={tabState.wallpaper.liveConfig} id={tabState.wallpaper.value} />
          ) : wallpaperSource?.kind === "image" ? (
            <img className="wallpaper-media" src={wallpaperSource.url} alt="" />
          ) : wallpaperSource?.kind === "video" ? (
            <video
              className="wallpaper-media"
              ref={wallpaperVideoRef}
              src={wallpaperSource.url}
              autoPlay
              loop
              muted
              playsInline
            />
          ) : null}
        </div>

        <section className="workspace" aria-label="New tab workspace">
          <div className="toolbar">
            {isCanvasEditMode ? (
              <button
                className="toolbar-widgets-button"
                type="button"
                aria-label="Manage widgets"
                onClick={(event) => {
                  const rect = event.currentTarget.getBoundingClientRect();
                  setCanvasMenuTrigger((current) => ({
                    nonce: (current?.nonce ?? 0) + 1,
                    x: rect.left,
                    y: rect.bottom + 8
                  }));
                }}
              >
                <LayoutGrid size={16} strokeWidth={2.3} aria-hidden="true" />
                <span>Widgets</span>
              </button>
            ) : null}
            <button
              className={`edit-mode-button${isCanvasEditMode ? " active" : ""}`}
              type="button"
              aria-pressed={isCanvasEditMode}
              aria-label={isCanvasEditMode ? "Turn off canvas edit mode" : "Turn on canvas edit mode"}
              onClick={() => setIsCanvasEditMode((current) => !current)}
            >
              {isCanvasEditMode ? (
                <Check size={16} strokeWidth={2.5} aria-hidden="true" />
              ) : (
                <SlidersHorizontal size={16} strokeWidth={2.3} aria-hidden="true" />
              )}
              <span>{isCanvasEditMode ? "Done" : "Edit"}</span>
            </button>
            <button
              className="store-button"
              type="button"
              aria-label="Open widget store"
              onClick={() => controller.openWidgetStore()}
            >
              <Store size={19} strokeWidth={2.1} aria-hidden="true" />
            </button>
            <button
              className="settings-button"
              type="button"
              aria-label="Open settings menu"
              onClick={() => controller.openSettingsDrawer()}
            >
              <span className="gear-icon" aria-hidden="true">
                <Settings size={20} strokeWidth={2.1} />
              </span>
            </button>
          </div>

          <CanvasWidgetHost
            canvasMenuTrigger={canvasMenuTrigger}
            canvasMetrics={canvasMetrics}
            controller={controller}
            isCanvasEditMode={isCanvasEditMode}
            outgoingDragSource={outgoingDragSource}
            query={query}
            setOutgoingDragSource={setOutgoingDragSource}
            setQuery={setQuery}
            tabState={tabState}
          />
        </section>

        <Suspense fallback={null}>
          <AnimatePresence>
            {controller.isWidgetStoreOpen ? (
              <WidgetStoreDrawer
                canvasMetrics={canvasMetrics}
                close={() => controller.setIsWidgetStoreOpen(false)}
                key="widget-store-drawer"
                onInstallWidget={controller.installWidget}
                onResetWidget={controller.resetWidget}
                onSetWidgetEnabled={controller.setWidgetEnabled}
                onUninstallWidget={controller.uninstallWidget}
                tabState={tabState}
              />
            ) : null}

            {controller.isSettingsDrawerOpen ? (
              <SettingsDrawer
                activeThemeId={tabState.themeId}
                backupMessage={controller.backupMessage}
                changeTheme={controller.changeTheme}
                changeWallpaperSetting={controller.changeWallpaperSetting}
                changeWidgetOpacity={controller.changeWidgetOpacity}
                close={() => controller.setIsSettingsDrawerOpen(false)}
                exportBackup={controller.exportBackup}
                importBackup={controller.importBackup}
                key="settings-drawer"
                resetWallpaper={controller.resetWallpaper}
                setLiveWallpaper={controller.setLiveWallpaper}
                setWallpaperFromUrl={controller.setWallpaperFromUrl}
                updateLiveWallpaperConfig={controller.updateLiveWallpaperConfig}
                uploadWallpaper={controller.uploadWallpaper}
                wallpaper={tabState.wallpaper}
                wallpaperMessage={controller.wallpaperMessage}
                widgetOpacity={tabState.widgetOpacity}
              />
            ) : null}

            {controller.activeFolder ? (
              <FolderPanel
                activeFolder={controller.activeFolder}
                activeShortcutPageIndex={controller.activeShortcutPage}
                dispatchDropAction={controller.dispatchDropAction}
                key={`folder-panel-${controller.activeFolder.id}`}
                onClose={() => controller.setActiveFolderId(null)}
                onEditShortcut={(shortcut) => controller.openEditShortcutDialog(shortcut, controller.activeFolder?.id ?? null)}
                onRenameFolder={controller.renameFolder}
                onStartOutgoingDrag={(source) => {
                  setOutgoingDragSource(source);
                }}
                originRect={controller.activeFolderOriginRect}
                tabState={tabState}
              />
            ) : null}

            {controller.shortcutDraft ? (
              <ShortcutModal
                draft={controller.shortcutDraft}
                iconMessage={controller.shortcutIconMessage}
                key="shortcut-modal"
                onChangeDraft={controller.setShortcutDraft}
                onClose={() => controller.setShortcutDraft(null)}
                onDelete={() => void controller.deleteShortcut()}
                onSave={controller.saveShortcut}
              />
            ) : null}

            {controller.folderDraft ? (
              <FolderModal
                draft={controller.folderDraft}
                key="folder-modal"
                onChangeDraft={controller.setFolderDraft}
                onClose={() => controller.setFolderDraft(null)}
                onDelete={() => void controller.deleteFolder()}
                onSave={controller.saveFolder}
              />
            ) : null}
          </AnimatePresence>
        </Suspense>
      </main>
    </MotionConfig>
  );
}
