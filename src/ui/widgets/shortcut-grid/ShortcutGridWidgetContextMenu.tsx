import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { ShortcutGridWidgetSettings, ShortcutPageAnimation, WidgetState } from "../../../domain/canvas";
import { RangeRow, WidgetVisualControls } from "../WidgetContextMenuControls";
import { shortcutPageAnimations, shortcutPageVariants, type PageTransitionCustom } from "./pageAnimations";

type ShortcutGridWidgetContextMenuProps = {
  changeShortcutGridWidgetSetting: <K extends keyof ShortcutGridWidgetSettings>(
    key: K,
    value: ShortcutGridWidgetSettings[K]
  ) => void;
  setEnabled: (enabled: boolean) => void;
  shortcutGridWidget: WidgetState<ShortcutGridWidgetSettings>;
};

const previewSwatches = [
  ["#38bdf8", "#818cf8", "#34d399", "#fbbf24"],
  ["#f472b6", "#fb7185", "#a78bfa", "#22d3ee"]
];

export function ShortcutGridWidgetContextMenu({
  changeShortcutGridWidgetSetting,
  setEnabled,
  shortcutGridWidget
}: ShortcutGridWidgetContextMenuProps) {
  const [previewPage, setPreviewPage] = useState(0);
  const [previewDirection, setPreviewDirection] = useState<1 | -1>(1);
  const reducedMotion = Boolean(useReducedMotion());
  const activeAnimation =
    shortcutPageAnimations.find((option) => option.id === shortcutGridWidget.settings.pageAnimation) ??
    shortcutPageAnimations[0];

  function triggerPreview(nextDirection: 1 | -1 = 1) {
    setPreviewDirection(nextDirection);
    setPreviewPage((current) => (current + 1) % 2);
  }

  const previewCustom: PageTransitionCustom = {
    direction: previewDirection,
    animation: shortcutGridWidget.settings.pageAnimation,
    instant: false,
    reducedMotion
  };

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
      <div className="shortcut-anim-preview-card">
        <div className="shortcut-anim-preview-header">
          <span>{activeAnimation.description}</span>
          <button onClick={() => triggerPreview(previewPage === 0 ? 1 : -1)} type="button">
            Preview
          </button>
        </div>
        <div
          aria-hidden="true"
          className={`shortcut-anim-preview-stage${shortcutGridWidget.settings.pageAnimation === "cube" ? " is-perspective" : ""}${shortcutGridWidget.settings.pageAnimation === "cylinder" ? " is-cylinder" : ""}`}
        >
          {shortcutGridWidget.settings.pageAnimation === "cylinder" && !reducedMotion ? (
            <>
              {previewSwatches.map((swatches, idx) => {
                const pos = idx === previewPage ? 0 : previewPage === 0 ? 1 : -1;
                const abs = Math.abs(pos);
                const rotY = 58 * pos;
                const depthZ = Math.round(Math.sin(abs * Math.PI * 0.5) * 28);
                return (
                  <motion.div
                    animate={{
                      transform: `translateX(${pos * 100}%) translateZ(-${depthZ}px) rotateY(${rotY}deg)`,
                      opacity: idx === previewPage ? 1 : 0.4
                    }}
                    className="shortcut-anim-preview-page shortcut-anim-preview-face"
                    initial={false}
                    key={idx}
                    style={{
                      transformOrigin: pos < 0 ? "100% 50%" : "0% 50%"
                    }}
                    transition={{ type: "spring", stiffness: 180, damping: 24 }}
                  >
                    {swatches.map((color) => (
                      <span className="shortcut-anim-preview-dot" key={color} style={{ background: color }} />
                    ))}
                  </motion.div>
                );
              })}
            </>
          ) : (
            <AnimatePresence initial={false} mode="sync" custom={previewCustom}>
              <motion.div
                animate="animate"
                className="shortcut-anim-preview-page"
                custom={previewCustom}
                exit="exit"
                initial="initial"
                key={previewPage}
                style={{
                  backfaceVisibility: shortcutGridWidget.settings.pageAnimation === "cube" ? "hidden" : undefined
                }}
                variants={shortcutPageVariants}
              >
                {previewSwatches[previewPage].map((color) => (
                  <span className="shortcut-anim-preview-dot" key={color} style={{ background: color }} />
                ))}
              </motion.div>
            </AnimatePresence>
          )}
        </div>
      </div>
      <label>
        <span>Page scroll animation</span>
        <select
          value={shortcutGridWidget.settings.pageAnimation}
          onChange={(event) => {
            changeShortcutGridWidgetSetting("pageAnimation", event.target.value as ShortcutPageAnimation);
            triggerPreview(1);
          }}
        >
          {shortcutPageAnimations.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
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
