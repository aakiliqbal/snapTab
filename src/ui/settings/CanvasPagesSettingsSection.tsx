import { Home, Trash2 } from "lucide-react";
import {
  countWidgetsOnCanvasPage,
  type CanvasState,
  type ShortcutPageAnimation
} from "../../domain/canvas";
import { shortcutPageAnimations } from "../widgets/shortcut-grid/pageAnimations";

type CanvasPagesSettingsSectionProps = {
  activeCanvasPageId: string;
  canvas: CanvasState;
  onPreviewPageAnimation?: () => void;
  removeCanvasPage: (pageId: string) => void;
  setActiveCanvasPageId: (pageId: string) => void;
  setCanvasHomePage: (pageId: string) => void;
  setCanvasPageAnimation: (animation: ShortcutPageAnimation) => void;
  setCanvasShowPageDots: (show: boolean) => void;
  setShortcutShowPageDots: (show: boolean) => void;
};

export function CanvasPagesSettingsSection({
  activeCanvasPageId,
  canvas,
  onPreviewPageAnimation,
  removeCanvasPage,
  setActiveCanvasPageId,
  setCanvasHomePage,
  setCanvasPageAnimation,
  setCanvasShowPageDots,
  setShortcutShowPageDots
}: CanvasPagesSettingsSectionProps) {
  const activeAnimation =
    shortcutPageAnimations.find((option) => option.id === canvas.pageAnimation) ??
    shortcutPageAnimations[0];

  return (
    <section
      className="settings-group"
      id="settings-section-pages"
      aria-labelledby="settings-pages-title"
    >
      <h2 id="settings-pages-title">Pages</h2>

      <label>
        <span>Page transition</span>
        <select
          aria-label="Canvas page transition animation"
          onChange={(event) => {
            setCanvasPageAnimation(event.target.value as ShortcutPageAnimation);
            onPreviewPageAnimation?.();
          }}
          value={canvas.pageAnimation}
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

      <label className="context-toggle-row">
        <span>Show canvas page indicator</span>
        <input
          checked={canvas.showPageDots}
          onChange={(event) => setCanvasShowPageDots(event.target.checked)}
          type="checkbox"
        />
      </label>

      <label className="context-toggle-row">
        <span>Show shortcut page indicator</span>
        <input
          checked={canvas.widgets.shortcutGrid.settings.showPageDots}
          onChange={(event) => setShortcutShowPageDots(event.target.checked)}
          type="checkbox"
        />
      </label>

      <div className="canvas-pages-list-wrap">
        <span className="canvas-pages-list-title">Home & pages</span>
        <ul className="canvas-pages-list">
          {canvas.pages.map((page, index) => {
            const count = countWidgetsOnCanvasPage(
              canvas.widgets,
              page.id,
              canvas.pages,
              canvas.homePageId
            );
            const isHome = page.id === canvas.homePageId;
            const isActive = page.id === activeCanvasPageId;

            return (
              <li className={`canvas-page-row${isActive ? " active" : ""}`} key={page.id}>
                <button
                  className="canvas-page-row-jump"
                  onClick={() => setActiveCanvasPageId(page.id)}
                  type="button"
                >
                  <strong>{page.label || `Page ${index + 1}`}</strong>
                  <small>
                    {count} {count === 1 ? "widget" : "widgets"}
                  </small>
                </button>
                <button
                  aria-label={`Set Page ${index + 1} as home`}
                  aria-pressed={isHome}
                  className={`canvas-page-home-btn${isHome ? " active" : ""}`}
                  onClick={() => setCanvasHomePage(page.id)}
                  title={isHome ? "Home page" : "Set as home page"}
                  type="button"
                >
                  <Home size={13} aria-hidden="true" />
                  <span>{isHome ? "Home" : "Set"}</span>
                </button>
                {canvas.pages.length > 1 ? (
                  <button
                    aria-label={`Remove Page ${index + 1}`}
                    className="canvas-page-remove-btn"
                    onClick={() => removeCanvasPage(page.id)}
                    title="Remove page (widgets move to Home)"
                    type="button"
                  >
                    <Trash2 size={13} aria-hidden="true" />
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>

      <p className="launcher-message">
        In Edit Mode, drag any widget to the screen edge to move it across pages or create a new page. Empty pages are removed automatically.
      </p>
    </section>
  );
}
