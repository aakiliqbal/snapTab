import { Component, CSSProperties, Suspense, lazy, useEffect, useRef, useState, type ErrorInfo, type ReactNode } from "react";
import { Check, LayoutGrid, Settings, SlidersHorizontal, Sparkles, Store, X } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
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
import { extractWallpaperPalette, type DynamicWallpaperPalette } from "../wallpaper/wallpaperPalette";
import { WidgetStoreDrawer } from "../store/WidgetStoreDrawer";
import {
  fetchGitHubReleases,
  getInstalledExtensionInfo,
  isVersionNewer,
  readCachedUpdateInfo,
  readLastSeenVersion,
  reloadExtensionToUpdate,
  subscribeUpdateAvailable,
  writeLastSeenVersion,
  type ReleaseSummary
} from "../../infrastructure/updateChecker";
import { WhatsNewModal } from "../updates/WhatsNewModal";

const SettingsDrawer = lazy(() => import("../settings/SettingsDrawer").then((module) => ({ default: module.SettingsDrawer })));
const FolderModal = lazy(() => import("../modals/FolderModal").then((module) => ({ default: module.FolderModal })));
const ShortcutModal = lazy(() => import("../modals/ShortcutModal").then((module) => ({ default: module.ShortcutModal })));
const FolderPanel = lazy(() => import("../widgets/shortcut-grid/FolderPanel").then((module) => ({ default: module.FolderPanel })));

type OverlayErrorBoundaryProps = {
  children: ReactNode;
  onDismiss: () => void;
  resetKey: string;
};

type OverlayErrorBoundaryState = {
  error: Error | null;
};

class OverlayErrorBoundary extends Component<OverlayErrorBoundaryProps, OverlayErrorBoundaryState> {
  state: OverlayErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): OverlayErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("SnapTab overlay crashed:", error, info.componentStack);
  }

  componentDidUpdate(prevProps: OverlayErrorBoundaryProps) {
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  render() {
    if (this.state.error) {
      return (
        <div className="settings-drawer-backdrop" role="alertdialog" aria-modal="true" aria-label="Overlay error">
          <div className="loading-panel" style={{ margin: "auto", maxWidth: 420 }}>
            <h1>Could not open panel</h1>
            <p>{this.state.error.message || "Something went wrong while loading this view."}</p>
            <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
              <button
                className="primary-button"
                onClick={() => window.location.reload()}
                type="button"
              >
                Reload tab
              </button>
              <button
                className="secondary-button"
                onClick={() => {
                  this.setState({ error: null });
                  this.props.onDismiss();
                }}
                type="button"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

function isDarkHexColor(hex: string): boolean {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!match) return false;
  const r = parseInt(match[1], 16) / 255;
  const g = parseInt(match[2], 16) / 255;
  const b = parseInt(match[3], 16) / 255;
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance < 0.52;
}

export function App() {
  const controller = useNewTabController();
  const hasHydrated = useHydrationStore((state) => state.hasHydrated);
  const hydrationError = useHydrationStore((state) => state.hydrationError);
  const [query, setQuery] = useState("");
  const [isCanvasEditMode, setIsCanvasEditMode] = useState(false);
  const [canvasMenuTrigger, setCanvasMenuTrigger] = useState<{ nonce: number; x: number; y: number } | null>(null);
  const [outgoingDragSource, setOutgoingDragSource] = useState<DragSource | null>(null);
  const wallpaperVideoRef = useRef<HTMLVideoElement | null>(null);

  const [installedInfo] = useState(() => getInstalledExtensionInfo());
  const [releases, setReleases] = useState<ReleaseSummary[]>([]);
  const [isCheckingUpdates, setIsCheckingUpdates] = useState(false);
  const [isWhatsNewOpen, setIsWhatsNewOpen] = useState(false);
  const [lastSeenVersion, setLastSeenVersion] = useState<string | null>(null);
  const [readyToReloadVersion, setReadyToReloadVersion] = useState<string | null>(null);
  const [toastDismissed, setToastDismissed] = useState(false);

  useEffect(() => {
    let active = true;
    void readLastSeenVersion().then((seen) => {
      if (active) setLastSeenVersion(seen);
    });
    void readCachedUpdateInfo().then((cached) => {
      if (active && cached?.releases.length) setReleases(cached.releases);
    });
    void fetchGitHubReleases().then((next) => {
      if (active && next.length) setReleases(next);
    });
    const unsubUpdate = subscribeUpdateAvailable((version) => {
      if (active) {
        setReadyToReloadVersion(version);
        setToastDismissed(false);
      }
    });
    return () => {
      active = false;
      unsubUpdate();
    };
  }, []);

  async function checkForUpdatesNow() {
    setIsCheckingUpdates(true);
    try {
      const next = await fetchGitHubReleases({ force: true });
      if (next.length) setReleases(next);
    } finally {
      setIsCheckingUpdates(false);
    }
  }

  function openWhatsNew() {
    setIsWhatsNewOpen(true);
    setToastDismissed(true);
    setLastSeenVersion(installedInfo.version);
    void writeLastSeenVersion(installedInfo.version);
  }

  const latestRelease = releases[0] ?? null;
  const hasNewerRelease = Boolean(
    latestRelease && isVersionNewer(latestRelease.version, installedInfo.version)
  );
  const hasJustUpdated = Boolean(
    installedInfo.isExtension &&
      lastSeenVersion &&
      isVersionNewer(installedInfo.version, lastSeenVersion)
  );
  const showToolbarDot = Boolean(readyToReloadVersion || hasNewerRelease || hasJustUpdated);
  const showUpdateToast = Boolean(!toastDismissed && !isWhatsNewOpen && (readyToReloadVersion || hasNewerRelease || hasJustUpdated));

  useEffect(() => subscribeToExternalTabStateChanges(), []);

  const tabState = controller.tabState;
  const canvasMetrics = useCanvasMetrics(tabState.canvas.targetCellSize);
  const searchWidget = tabState.canvas.widgets.search;
  const searchSettings = searchWidget.settings;
  const theme = getThemePreset(tabState.themeId);
  const wallpaperSource = useWallpaperSource(tabState.wallpaper);
  const [dynamicPalette, setDynamicPalette] = useState<DynamicWallpaperPalette | null>(null);

  useEffect(() => {
    if (!tabState.dynamicWidgetColor) {
      setDynamicPalette(null);
      return;
    }

    let cancelled = false;
    const fallbackAccent = String(theme.tokens["--theme-accent"] ?? "#7dd3fc");
    void extractWallpaperPalette(tabState.wallpaper, wallpaperSource?.url ?? null, fallbackAccent).then((palette) => {
      if (cancelled) return;
      setDynamicPalette(palette);
      if (palette.surface !== tabState.widgetColor) {
        controller.applyDynamicWidgetColor(palette.surface);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    tabState.dynamicWidgetColor,
    tabState.wallpaper.type,
    tabState.wallpaper.value,
    tabState.wallpaper.liveConfig?.preset,
    wallpaperSource?.url,
    theme.id
  ]);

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
  const searchBgColor = searchSettings.visual?.showBackground
    ? searchSettings.visual.backgroundColor
    : "#ffffff";
  const searchIsDark = isDarkHexColor(searchBgColor);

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
    "--search-box-bg-color": searchBgColor,
    "--search-box-text-color": searchIsDark ? "#f8fafc" : "#202124",
    "--search-box-placeholder-color": searchIsDark ? "rgba(248, 250, 252, 0.62)" : "rgba(32, 33, 36, 0.56)",
    ...(tabState.dynamicWidgetColor && dynamicPalette
      ? { "--widget-gradient-accent": dynamicPalette.accent }
      : {}),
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
    <MotionConfig reducedMotion={tabState.performanceMode === "saver" ? "always" : "user"}>
      <main className="new-tab" data-perf={tabState.performanceMode} data-theme={theme.id} style={layoutStyle}>
        <div className="wallpaper" aria-hidden="true">
          {tabState.wallpaper.type === "live" && isLiveBackgroundId(tabState.wallpaper.value) ? (
            <LiveWallpaper
              config={tabState.wallpaper.liveConfig}
              id={tabState.wallpaper.value}
              performanceMode={tabState.performanceMode}
            />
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
              className="whatsnew-button"
              type="button"
              aria-label="What's new and updates"
              title="What's new & updates"
              onClick={openWhatsNew}
            >
              <Sparkles size={18} strokeWidth={2.1} aria-hidden="true" />
              {showToolbarDot ? (
                <span
                  aria-hidden="true"
                  className={`whatsnew-dot${readyToReloadVersion || hasNewerRelease ? " update" : ""}`}
                />
              ) : null}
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

        <AnimatePresence>
          {showUpdateToast ? (
            <motion.div
              animate={{ opacity: 1, y: 0, scale: 1 }}
              className={`wn-toast${readyToReloadVersion || hasNewerRelease ? " is-update" : ""}`}
              exit={{ opacity: 0, y: -10, scale: 0.95 }}
              initial={{ opacity: 0, y: -12, scale: 0.95 }}
              key="wn-toast"
              role="status"
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            >
              <button
                className="wn-toast-main"
                onClick={() => (readyToReloadVersion ? reloadExtensionToUpdate() : openWhatsNew())}
                type="button"
              >
                <Sparkles size={14} aria-hidden="true" />
                <span>
                  {readyToReloadVersion
                    ? `Update v${readyToReloadVersion} ready · Reload`
                    : hasNewerRelease && latestRelease
                      ? `SnapTab v${latestRelease.version} available · View`
                      : `Updated to v${installedInfo.version} · What's new`}
                </span>
              </button>
              <button
                aria-label="Dismiss update notification"
                className="wn-toast-dismiss"
                onClick={() => {
                  setToastDismissed(true);
                  if (hasJustUpdated) {
                    setLastSeenVersion(installedInfo.version);
                    void writeLastSeenVersion(installedInfo.version);
                  }
                }}
                type="button"
              >
                <X size={13} aria-hidden="true" />
              </button>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <OverlayErrorBoundary
          onDismiss={() => {
            controller.setIsWidgetStoreOpen(false);
            controller.setIsSettingsDrawerOpen(false);
            setIsWhatsNewOpen(false);
            controller.setActiveFolderId(null);
            controller.setShortcutDraft(null);
            controller.setFolderDraft(null);
          }}
          resetKey={`${controller.isWidgetStoreOpen}-${controller.isSettingsDrawerOpen}-${isWhatsNewOpen}-${controller.activeFolder?.id ?? ""}-${Boolean(controller.shortcutDraft)}-${Boolean(controller.folderDraft)}`}
        >
          <Suspense fallback={null}>
            <AnimatePresence>
              {isWhatsNewOpen ? (
                <WhatsNewModal
                  close={() => setIsWhatsNewOpen(false)}
                  installedInfo={installedInfo}
                  isChecking={isCheckingUpdates}
                  key="whats-new-modal"
                  onCheckUpdates={checkForUpdatesNow}
                  readyToReloadVersion={readyToReloadVersion}
                  releases={releases}
                />
              ) : null}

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
                activeCanvasPageId={controller.activeCanvasPageId}
                activeThemeId={tabState.themeId}
                performanceMode={tabState.performanceMode}
                backupMessage={controller.backupMessage}
                canvas={tabState.canvas}
                changeTheme={controller.changeTheme}
                changePerformanceMode={controller.changePerformanceMode}
                changeWallpaperSetting={controller.changeWallpaperSetting}
                changeWidgetOpacity={controller.changeWidgetOpacity}
                changeWidgetColor={controller.changeWidgetColor}
                dynamicPalette={dynamicPalette}
                dynamicWidgetColor={tabState.dynamicWidgetColor}
                previewCanvasPageAnimation={controller.previewCanvasPageAnimation}
                removeCanvasPage={controller.removeCanvasPage}
                setActiveCanvasPageId={controller.setActiveCanvasPageId}
                setCanvasHomePage={controller.setCanvasHomePage}
                setCanvasPageAnimation={controller.setCanvasPageAnimation}
                setCanvasShowPageDots={controller.setCanvasShowPageDots}
                setShortcutShowPageDots={(show) =>
                  controller.changeShortcutGridWidgetSetting("showPageDots", show, canvasMetrics)
                }
                toggleDynamicWidgetColor={controller.toggleDynamicWidgetColor}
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
                widgetColor={tabState.widgetColor}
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
        </OverlayErrorBoundary>
      </main>
    </MotionConfig>
  );
}
