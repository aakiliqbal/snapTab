import type { CSSProperties } from "react";
import { Move } from "lucide-react";
import { motion } from "motion/react";
import type { TabState } from "../../domain/tabState";
import type { WidgetId } from "../../domain/canvas";
import { renderWidgetContextMenu, type CanvasWidgetController, type RegisteredWidgetDefinition, type WidgetCanvasMetrics } from "./widgetRegistry";

type ContextMenuState =
  | { type: "canvas"; x: number; y: number }
  | { type: "widget"; widgetId: WidgetId; x: number; y: number };

type WidgetContextMenuProps = {
  canvasMetrics: WidgetCanvasMetrics;
  close: () => void;
  controller: CanvasWidgetController;
  menu: ContextMenuState;
  onOpenFinePosition?: (widgetId: WidgetId) => void;
  setWidgetEnabled: (widgetId: WidgetId, enabled: boolean) => void;
  tabState: TabState;
  widgetDefinitionByType: Record<WidgetId, RegisteredWidgetDefinition>;
};

export type { ContextMenuState };

export function WidgetContextMenu({
  canvasMetrics,
  close,
  controller,
  menu,
  onOpenFinePosition,
  setWidgetEnabled,
  tabState,
  widgetDefinitionByType
}: WidgetContextMenuProps) {
  // This shell owns menu positioning and Canvas-level toggles; each Widget owns its settings section.
  const style = {
    "--context-menu-x": `${menu.x}px`,
    "--context-menu-y": `${menu.y}px`
  } as CSSProperties;

  return (
    <div className="widget-context-backdrop" onMouseDown={close} role="presentation">
      <motion.section
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="widget-context-menu"
        exit={{ opacity: 0, scale: 0.96, y: -4 }}
        initial={{ opacity: 0, scale: 0.96, y: -6 }}
        onMouseDown={(event) => event.stopPropagation()}
        role="menu"
        style={style}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
      >
        {menu.type === "canvas" ? (
          <>
            <header className="widget-context-header">
              <span>Canvas</span>
              <strong>Widgets</strong>
            </header>
            {Object.values(widgetDefinitionByType).map((definition) => {
              const widget = tabState.canvas.widgets[definition.type];
              return (
                <label className="context-toggle-row" key={definition.type}>
                  <span>{definition.label}</span>
                  <input
                    checked={widget.enabled}
                    onChange={(event) => setWidgetEnabled(definition.type, event.target.checked)}
                    type="checkbox"
                  />
                </label>
              );
            })}
          </>
        ) : (
          <>
            {renderWidgetContextMenu(widgetDefinitionByType[menu.widgetId], tabState.canvas.widgets[menu.widgetId], {
              canvasMetrics,
              controller,
              setWidgetEnabled,
              tabState
            })}
            {onOpenFinePosition ? (
              <div className="context-menu-footer">
                <button
                  className="context-action-button"
                  onClick={() => onOpenFinePosition(menu.widgetId)}
                  type="button"
                >
                  <Move size={14} strokeWidth={2.2} aria-hidden="true" />
                  <span>Fine positioning</span>
                </button>
              </div>
            ) : null}
          </>
        )}
      </motion.section>
    </div>
  );
}
