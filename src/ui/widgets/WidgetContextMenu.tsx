import type { CSSProperties } from "react";
import { Move, RotateCcw, Store, Trash2 } from "lucide-react";
import { motion } from "motion/react";
import type { TabState } from "../../domain/tabState";
import type { WidgetId } from "../../domain/canvas";
import {
  renderWidgetContextMenu,
  type CanvasWidgetController,
  type RegisteredWidgetDefinition,
  type WidgetCanvasMetrics
} from "./widgetRegistry";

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
  widgetDefinitionByType: Record<string, RegisteredWidgetDefinition>;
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
  const style = {
    "--context-menu-x": `${menu.x}px`,
    "--context-menu-y": `${menu.y}px`
  } as CSSProperties;

  const activeDefinition = menu.type === "widget" ? widgetDefinitionByType[menu.widgetId] : null;
  const activeWidget = menu.type === "widget" ? tabState.canvas.widgets[menu.widgetId] : null;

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
              if (!widget) {
                return null;
              }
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
            {controller.openWidgetStore ? (
              <div className="context-menu-footer">
                <button
                  className="context-action-button"
                  onClick={() => {
                    close();
                    controller.openWidgetStore?.();
                  }}
                  type="button"
                >
                  <Store size={14} strokeWidth={2.2} aria-hidden="true" />
                  <span>Open Widget Store</span>
                </button>
              </div>
            ) : null}
          </>
        ) : activeDefinition && activeWidget ? (
          <>
            {renderWidgetContextMenu(activeDefinition, activeWidget, {
              canvasMetrics,
              controller,
              setWidgetEnabled,
              tabState
            })}
            <div className="context-menu-footer">
              {onOpenFinePosition ? (
                <button
                  className="context-action-button"
                  onClick={() => onOpenFinePosition(menu.widgetId)}
                  type="button"
                >
                  <Move size={14} strokeWidth={2.2} aria-hidden="true" />
                  <span>Fine positioning</span>
                </button>
              ) : null}
              {!activeDefinition.isCore && controller.resetWidget ? (
                <button
                  className="context-action-button"
                  onClick={() => {
                    if (window.confirm(`Reset all settings and cached data for ${activeDefinition.label}?`)) {
                      controller.resetWidget?.(menu.widgetId, canvasMetrics);
                      close();
                    }
                  }}
                  type="button"
                >
                  <RotateCcw size={14} strokeWidth={2.2} aria-hidden="true" />
                  <span>Reset data</span>
                </button>
              ) : null}
              {!activeDefinition.isCore && controller.uninstallWidget ? (
                <button
                  className="context-action-button"
                  onClick={() => {
                    controller.uninstallWidget?.(menu.widgetId);
                    close();
                  }}
                  type="button"
                >
                  <Trash2 size={14} strokeWidth={2.2} aria-hidden="true" />
                  <span>Uninstall</span>
                </button>
              ) : null}
            </div>
          </>
        ) : null}
      </motion.section>
    </div>
  );
}
