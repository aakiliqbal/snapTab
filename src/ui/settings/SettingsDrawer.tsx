import { useRef } from "react";
import { X } from "lucide-react";
import { motion } from "motion/react";
import { type LiveWallpaperConfig, type PerformanceMode, type TabState } from "../../domain/tabState";
import type { CanvasState, ShortcutPageAnimation } from "../../domain/canvas";
import type { ThemeId } from "../../domain/themes";
import type { LiveBackgroundId } from "../wallpaper/liveBackgrounds";
import type { DynamicWallpaperPalette } from "../wallpaper/wallpaperPalette";
import { useDialogFocus } from "../modals/useDialogFocus";
import { BackupSettingsSection } from "./BackupSettingsSection";
import { CanvasPagesSettingsSection } from "./CanvasPagesSettingsSection";
import { PerformanceSettingsSection } from "./PerformanceSettingsSection";
import { ThemeSettingsSection } from "./ThemeSettingsSection";
import { WallpaperSettingsSection } from "./WallpaperSettingsSection";
import { WidgetSettingsSection } from "./WidgetSettingsSection";

const settingsSections = [
  { id: "settings-section-wallpaper", label: "Wallpaper" },
  { id: "settings-section-pages", label: "Pages" },
  { id: "settings-section-theme", label: "Theme" },
  { id: "settings-section-widgets", label: "Widgets" },
  { id: "settings-section-performance", label: "Performance" },
  { id: "settings-section-backup", label: "Backup" }
] as const;

type SettingsDrawerProps = {
  activeCanvasPageId: string;
  backupMessage: string | null;
  canvas: CanvasState;
  changeTheme: (themeId: ThemeId) => void;
  changePerformanceMode: (mode: PerformanceMode) => void;
  changeWallpaperSetting: (key: "dim" | "blur", value: number) => void;
  changeWidgetOpacity: (value: number) => void;
  changeWidgetColor: (color: string) => void;
  dynamicPalette: DynamicWallpaperPalette | null;
  dynamicWidgetColor: boolean;
  previewCanvasPageAnimation?: () => void;
  removeCanvasPage: (pageId: string) => void;
  setActiveCanvasPageId: (pageId: string) => void;
  setCanvasHomePage: (pageId: string) => void;
  setCanvasPageAnimation: (animation: ShortcutPageAnimation) => void;
  setCanvasShowPageDots: (show: boolean) => void;
  setShortcutShowPageDots: (show: boolean) => void;
  toggleDynamicWidgetColor: (enabled: boolean) => void;
  close: () => void;
  exportBackup: () => void;
  importBackup: (file: File | null) => void;
  resetWallpaper: () => void;
  setLiveWallpaper: (id: LiveBackgroundId) => void;
  setWallpaperFromUrl: (url: string) => void;
  updateLiveWallpaperConfig: (patch: Partial<LiveWallpaperConfig>) => void;
  activeThemeId: ThemeId;
  performanceMode: PerformanceMode;
  wallpaper: TabState["wallpaper"];
  uploadWallpaper: (file: File | null) => void;
  wallpaperMessage: string | null;
  widgetColor: string;
  widgetOpacity: number;
};

export function SettingsDrawer({
  activeCanvasPageId,
  backupMessage,
  canvas,
  changeTheme,
  changePerformanceMode,
  changeWallpaperSetting,
  changeWidgetOpacity,
  changeWidgetColor,
  dynamicPalette,
  dynamicWidgetColor,
  previewCanvasPageAnimation,
  removeCanvasPage,
  setActiveCanvasPageId,
  setCanvasHomePage,
  setCanvasPageAnimation,
  setCanvasShowPageDots,
  setShortcutShowPageDots,
  toggleDynamicWidgetColor,
  close,
  exportBackup,
  importBackup,
  resetWallpaper,
  setLiveWallpaper,
  setWallpaperFromUrl,
  updateLiveWallpaperConfig,
  activeThemeId,
  performanceMode,
  wallpaper,
  uploadWallpaper,
  wallpaperMessage,
  widgetColor,
  widgetOpacity
}: SettingsDrawerProps) {
  const drawerRef = useRef<HTMLElement | null>(null);
  useDialogFocus(drawerRef);

  function jumpToSection(sectionId: string) {
    const target = drawerRef.current?.querySelector<HTMLElement>(`#${sectionId}`);
    if (!target) {
      return;
    }

    const prefersReduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: prefersReduced ? "auto" : "smooth", block: "start" });
  }

  return (
    <motion.div
      animate={{ opacity: 1 }}
      className="settings-drawer-backdrop"
      exit={{ opacity: 0 }}
      initial={{ opacity: 0 }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          close();
        }
      }}
      role="presentation"
      transition={{ duration: 0.18, ease: "easeOut" }}
    >
      <motion.aside
        animate={{ opacity: 1, x: 0 }}
        aria-labelledby="settings-drawer-title"
        aria-modal="true"
        className="settings-drawer"
        exit={{ opacity: 0, x: 28 }}
        initial={{ opacity: 0, x: 36 }}
        ref={drawerRef}
        role="dialog"
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      >
        <header className="settings-drawer-header">
          <div>
            <span className="settings-drawer-kicker">SnapTab</span>
            <h1 id="settings-drawer-title">Settings</h1>
          </div>
          <button className="drawer-close" type="button" onClick={close} aria-label="Close settings">
            <X size={18} strokeWidth={2.4} aria-hidden="true" />
          </button>
        </header>

        <nav className="settings-drawer-nav" aria-label="Settings sections">
          {settingsSections.map((section) => (
            <button key={section.id} type="button" onClick={() => jumpToSection(section.id)}>
              {section.label}
            </button>
          ))}
        </nav>

        <div className="settings-drawer-body">
          <section className="settings-drawer-section">
            <WallpaperSettingsSection
              changeWallpaperSetting={changeWallpaperSetting}
              performanceMode={performanceMode}
              resetWallpaper={resetWallpaper}
              setLiveWallpaper={setLiveWallpaper}
              setWallpaperFromUrl={setWallpaperFromUrl}
              updateLiveWallpaperConfig={updateLiveWallpaperConfig}
              wallpaper={wallpaper}
              uploadWallpaper={uploadWallpaper}
              wallpaperMessage={wallpaperMessage}
            />
            <CanvasPagesSettingsSection
              activeCanvasPageId={activeCanvasPageId}
              canvas={canvas}
              onPreviewPageAnimation={previewCanvasPageAnimation}
              removeCanvasPage={removeCanvasPage}
              setActiveCanvasPageId={setActiveCanvasPageId}
              setCanvasHomePage={setCanvasHomePage}
              setCanvasPageAnimation={setCanvasPageAnimation}
              setCanvasShowPageDots={setCanvasShowPageDots}
              setShortcutShowPageDots={setShortcutShowPageDots}
            />
            <ThemeSettingsSection activeThemeId={activeThemeId} changeTheme={changeTheme} />
            <WidgetSettingsSection
              changeWidgetColor={changeWidgetColor}
              changeWidgetOpacity={changeWidgetOpacity}
              dynamicPalette={dynamicPalette}
              dynamicWidgetColor={dynamicWidgetColor}
              toggleDynamicWidgetColor={toggleDynamicWidgetColor}
              widgetColor={widgetColor}
              widgetOpacity={widgetOpacity}
            />
            <PerformanceSettingsSection
              changePerformanceMode={changePerformanceMode}
              performanceMode={performanceMode}
            />
            <BackupSettingsSection backupMessage={backupMessage} exportBackup={exportBackup} importBackup={importBackup} />
          </section>
        </div>
      </motion.aside>
    </motion.div>
  );
}
