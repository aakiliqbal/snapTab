import type { ShortcutGridWidgetSettings, ShortcutPageAnimation, WidgetState } from "../../../domain/canvas";
import { RangeRow, WidgetVisualControls } from "../WidgetContextMenuControls";
import { shortcutPageAnimations } from "./pageAnimations";

type ShortcutGridWidgetContextMenuProps = {
  changeShortcutGridWidgetSetting: <K extends keyof ShortcutGridWidgetSettings>(
    key: K,
    value: ShortcutGridWidgetSettings[K]
  ) => void;
  onPreviewPageAnimation?: () => void;
  setEnabled: (enabled: boolean) => void;
  shortcutGridWidget: WidgetState<ShortcutGridWidgetSettings>;
};

export function ShortcutGridWidgetContextMenu({
  changeShortcutGridWidgetSetting,
  onPreviewPageAnimation,
  setEnabled,
  shortcutGridWidget
}: ShortcutGridWidgetContextMenuProps) {
  const activeAnimation =
    shortcutPageAnimations.find((option) => option.id === shortcutGridWidget.settings.pageAnimation) ??
    shortcutPageAnimations[0];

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
