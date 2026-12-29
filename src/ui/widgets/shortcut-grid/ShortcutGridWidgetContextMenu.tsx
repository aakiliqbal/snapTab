import { useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { Folder } from "lucide-react";
import type { FolderAnimation, ShortcutGridWidgetSettings, ShortcutPageAnimation, WidgetState } from "../../../domain/canvas";
import { RangeRow, WidgetVisualControls } from "../WidgetContextMenuControls";
import { folderAnimations, getFolderAnimationMeta } from "./folderAnimations";
import { shortcutPageAnimations } from "./pageAnimations";

type ShortcutGridWidgetContextMenuProps = {
  changeShortcutGridWidgetSetting: <K extends keyof ShortcutGridWidgetSettings>(
    key: K,
    value: ShortcutGridWidgetSettings[K]
  ) => void;
  onPreviewFolderAnimation?: () => boolean;
  onPreviewPageAnimation?: () => void;
  setEnabled: (enabled: boolean) => void;
  shortcutGridWidget: WidgetState<ShortcutGridWidgetSettings>;
};

export function ShortcutGridWidgetContextMenu({
  changeShortcutGridWidgetSetting,
  onPreviewFolderAnimation,
  onPreviewPageAnimation,
  setEnabled,
  shortcutGridWidget
}: ShortcutGridWidgetContextMenuProps) {
  const activeAnimation =
    shortcutPageAnimations.find((option) => option.id === shortcutGridWidget.settings.pageAnimation) ??
    shortcutPageAnimations[0];
  const folderAnimation: FolderAnimation = shortcutGridWidget.settings.folderAnimation ?? "spring";
  const activeFolderAnimation = getFolderAnimationMeta(folderAnimation);
  const [fallbackPreviewOpen, setFallbackPreviewOpen] = useState(false);
  const previewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function triggerFolderPreview(nextAnimation?: FolderAnimation) {
    const mode = nextAnimation ?? folderAnimation;
    if (mode === "none") {
      return;
    }

    // Prefer opening & closing a real folder from the Shortcut Grid itself!
    if (onPreviewFolderAnimation) {
      // Wait 1 tick so React flushes the newly selected folderAnimation into tabState first.
      setTimeout(() => {
        const openedRealFolder = onPreviewFolderAnimation();
        if (!openedRealFolder) {
          showFallbackPreview(mode);
        }
      }, 24);
      return;
    }

    showFallbackPreview(mode);
  }

  function showFallbackPreview(mode: FolderAnimation) {
    if (previewTimerRef.current) {
      clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    const meta = getFolderAnimationMeta(mode);
    setFallbackPreviewOpen(false);
    setTimeout(() => {
      setFallbackPreviewOpen(true);
      previewTimerRef.current = setTimeout(() => {
        setFallbackPreviewOpen(false);
        previewTimerRef.current = null;
      }, Math.max(600, meta.openMs + 380));
    }, 20);
  }

  return (
    <>
      <header className="widget-context-header">
        <span>Widget</span>
        <strong>Shortcut Grid</strong>
      </header>
      <label className="context-toggle-row">
        <span>Enabled</span>
        <input checked={shortcutGridWidget.enabled} onChange={(event) => setEnabled(event.target.checked)} type="checkbox" />
      </label>
      <label className="context-toggle-row">
        <span>Open shortcuts in new tab</span>
        <input
          checked={shortcutGridWidget.settings.openInNewTab}
          onChange={(event) => changeShortcutGridWidgetSetting("openInNewTab", event.target.checked)}
          type="checkbox"
        />
      </label>
      <label>
        <span>Page scroll animation</span>
        <select
          value={shortcutGridWidget.settings.pageAnimation}
          onChange={(event) => {
            changeShortcutGridWidgetSetting("pageAnimation", event.target.value as ShortcutPageAnimation);
            onPreviewPageAnimation?.();
          }}
        >
          {shortcutPageAnimations.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <div className="shortcut-anim-preview-header">
        <span>{activeAnimation.description}</span>
        <button onClick={() => onPreviewPageAnimation?.()} type="button">
          Preview
        </button>
      </div>
      <label>
        <span>Folder open / close animation</span>
        <select
          value={folderAnimation}
          onChange={(event) => {
            const next = event.target.value as FolderAnimation;
            changeShortcutGridWidgetSetting("folderAnimation", next);
            triggerFolderPreview(next);
          }}
        >
          {folderAnimations.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <div className="shortcut-anim-preview-header">
        <span>{activeFolderAnimation.description}</span>
        <button onClick={() => triggerFolderPreview()} type="button">
          Preview
        </button>
      </div>
      {typeof document !== "undefined"
        ? createPortal(
            <AnimatePresence>
              {fallbackPreviewOpen ? (
                <motion.div
                  animate={{ opacity: 1 }}
                  className="folder-backdrop folder-preview-backdrop"
                  exit={{ opacity: 0, transition: { duration: Math.max(0.01, activeFolderAnimation.closeMs / 1000) } }}
                  initial={{ opacity: 0 }}
                  key="folder-anim-preview"
                  role="presentation"
                  style={{ zIndex: 130, pointerEvents: "none" }}
                  transition={{ duration: 0.16 }}
                >
                  {folderAnimation === "crt" ? (
                    <div aria-hidden="true" className="folder-crt-beam" data-folder-phase="open" />
                  ) : null}
                  <div
                    className={`folder-panel folder-preview-card${folderAnimation === "crt" ? " is-crt" : ""}`}
                    data-folder-anim={folderAnimation}
                    data-folder-phase="open"
                    style={{ width: 320, minHeight: 190 } as CSSProperties}
                  >
                    <div className="folder-header" style={{ padding: "16px 20px 12px" }}>
                      <div className="folder-header-leading">
                        <span className="folder-header-badge" style={{ backgroundColor: "#3b82f6" }}>
                          <Folder size={17} strokeWidth={2.2} aria-hidden="true" />
                        </span>
                        <div>
                          <h1 style={{ margin: 0, fontSize: 16 }}>{activeFolderAnimation.label}</h1>
                          <span>Folder animation preview</span>
                        </div>
                      </div>
                    </div>
                    <div className="folder-preview-dots" aria-hidden="true">
                      <span /><span /><span /><span />
                    </div>
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>,
            document.body
          )
        : null}
      <RangeRow
        label="Icon size"
        max={220}
        min={50}
        onChange={(value) => changeShortcutGridWidgetSetting("iconSize", value)}
        suffix="%"
        value={shortcutGridWidget.settings.iconSize}
      />
      <RangeRow
        label="Column spacing"
        max={100}
        min={0}
        onChange={(value) => changeShortcutGridWidgetSetting("columnSpacing", value)}
        suffix="%"
        value={shortcutGridWidget.settings.columnSpacing}
      />
      <RangeRow
        label="Line spacing"
        max={100}
        min={0}
        onChange={(value) => changeShortcutGridWidgetSetting("lineSpacing", value)}
        suffix="%"
        value={shortcutGridWidget.settings.lineSpacing}
      />
      <WidgetVisualControls
        visual={shortcutGridWidget.settings.visual}
        onChange={(visual) => changeShortcutGridWidgetSetting("visual", visual)}
      />
      <label className="context-toggle-row">
        <span>Labels</span>
        <input
          checked={shortcutGridWidget.settings.showLabels}
          onChange={(event) => changeShortcutGridWidgetSetting("showLabels", event.target.checked)}
          type="checkbox"
        />
      </label>
      <label className="context-toggle-row">
        <span>Page dots</span>
        <input
          checked={shortcutGridWidget.settings.showPageDots}
          onChange={(event) => changeShortcutGridWidgetSetting("showPageDots", event.target.checked)}
          type="checkbox"
        />
      </label>
    </>
  );
}
