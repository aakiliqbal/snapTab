import { MouseEvent, useEffect, useMemo, useState } from "react";
import { Grid3X3 } from "lucide-react";
import { AnimatePresence } from "motion/react";
import {
  centerWidgetPlacement,
  deriveDefaultWidgetPlacementForConstraints,
  deriveDefaultWidgetPlacements,
  doesPlacementOverlap,
  findNearestFreePlacement,
  getCanvasAlignmentGuides,
  nudgeWidgetPlacement,
  resizeWidgetPlacementEdge,
  resolveResponsiveDefaultWidgetPlacement,
  type CanvasWidgets,
  type GridSnapStep,
  type WidgetId,
  type WidgetNudgeDirection,
  type WidgetPlacement
} from "../../domain/canvas";
import type { TabState } from "../../domain/tabState";
import type { DragSource } from "../drag/dragModel";
import { WidgetContextMenu, type ContextMenuState } from "../widgets/WidgetContextMenu";
import { WidgetFrame } from "../widgets/WidgetFrame";
import {
  renderWidget,
  resolveInstalledWidgetDefinitions,
  type CanvasWidgetController,
  type RegisteredWidgetDefinition
} from "../widgets/widgetRegistry";
import { CanvasSurface, type CanvasDropPreview } from "./CanvasSurface";
import { FinePositionPanel } from "./FinePositionPanel";

const GRID_STEP_OPTIONS: readonly GridSnapStep[] = [1, 0.5, 0.25];

type CanvasMetrics = ReturnType<typeof import("./useCanvasMetrics").useCanvasMetrics>;

export type { CanvasWidgetController };

type CanvasWidgetHostProps = {
  canvasMenuTrigger?: { nonce: number; x: number; y: number } | null;
  canvasMetrics: CanvasMetrics;
  controller: CanvasWidgetController;
  isCanvasEditMode: boolean;
  outgoingDragSource: DragSource | null;
  query: string;
  setOutgoingDragSource: (source: DragSource | null) => void;
  setQuery: (query: string) => void;
  tabState: TabState;
};

export function CanvasWidgetHost({
  canvasMenuTrigger,
  canvasMetrics,
  controller,
  isCanvasEditMode,
  outgoingDragSource,
  query,
  setOutgoingDragSource,
  setQuery,
  tabState
}: CanvasWidgetHostProps) {
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [selectedWidgetId, setSelectedWidgetId] = useState<WidgetId | null>(null);
  const [gridStep, setGridStep] = useState<GridSnapStep>(0.5);
  const [activeInteraction, setActiveInteraction] = useState<{
    widgetId: WidgetId;
    placement: WidgetPlacement;
    step: GridSnapStep;
  } | null>(null);

  const definitions = useMemo(
    () => resolveInstalledWidgetDefinitions(tabState.installedWidgets),
    [tabState.installedWidgets]
  );

  const definitionByType = useMemo<Record<string, RegisteredWidgetDefinition>>(
    () => Object.fromEntries(definitions.map((definition) => [definition.type, definition])),
    [definitions]
  );

  const resolvedWidgets = useMemo<CanvasWidgets>(() => {
    const next: Record<string, CanvasWidgets[string]> = {};
    for (const definition of definitions) {
      const widget = tabState.canvas.widgets[definition.type];
      if (!widget) {
        continue;
      }
      next[definition.type] = {
        ...widget,
        placement: resolveResponsiveDefaultWidgetPlacement(definition.type, widget.placement, canvasMetrics)
      };
    }

    return next as CanvasWidgets;
  }, [canvasMetrics, definitions, tabState.canvas.widgets]);

  useEffect(() => {
    if (!isCanvasEditMode) {
      setContextMenu(null);
      setSelectedWidgetId(null);
      setActiveInteraction(null);
    }
  }, [isCanvasEditMode]);

  useEffect(() => {
    if (selectedWidgetId && !definitionByType[selectedWidgetId]) {
      setSelectedWidgetId(null);
    }
  }, [definitionByType, selectedWidgetId]);

  useEffect(() => {
    if (!canvasMenuTrigger || !isCanvasEditMode) {
      return;
    }

    setContextMenu({ type: "canvas", x: canvasMenuTrigger.x, y: canvasMenuTrigger.y });
  }, [canvasMenuTrigger, isCanvasEditMode]);

  useEffect(() => {
    if (!contextMenu) {
      return;
    }

    function closeContextMenu(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setContextMenu(null);
      }
    }

    window.addEventListener("keydown", closeContextMenu);
    return () => window.removeEventListener("keydown", closeContextMenu);
  }, [contextMenu]);

  useEffect(() => {
    if (!isCanvasEditMode || !selectedWidgetId || contextMenu || controller.hasOverlayOpen) {
      return;
    }

    const activeWidgetId = selectedWidgetId;
    const activeDefinition = definitionByType[activeWidgetId];
    const activeWidget = resolvedWidgets[activeWidgetId];
    if (!activeDefinition || !activeWidget) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.key === "Escape") {
        setSelectedWidgetId(null);
        return;
      }

      const directionByKey: Record<string, WidgetNudgeDirection> = {
        ArrowLeft: "left",
        ArrowRight: "right",
        ArrowUp: "up",
        ArrowDown: "down"
      };
      const direction = directionByKey[event.key];
      if (!direction) {
        return;
      }

      event.preventDefault();
      const step = event.shiftKey ? 0.25 : gridStep;
      const nextPlacement = nudgeWidgetPlacement(
        activeWidget.placement,
        direction,
        step,
        canvasMetrics,
        resolvedWidgets,
        activeWidgetId,
        activeDefinition.constraints
      );
      controller.updateWidgetPlacement(activeWidgetId, nextPlacement, canvasMetrics);
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [canvasMetrics, contextMenu, controller, definitionByType, gridStep, isCanvasEditMode, resolvedWidgets, selectedWidgetId]);

  function openCanvasContextMenu(event: MouseEvent<HTMLElement>) {
    if (!isCanvasEditMode || event.target !== event.currentTarget) {
      return;
    }

    event.preventDefault();
    setContextMenu({ type: "canvas", x: event.clientX, y: event.clientY });
  }

  function openWidgetContextMenu(widgetId: WidgetId, event: MouseEvent<HTMLElement>) {
    if (!isCanvasEditMode) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    setContextMenu({ type: "widget", widgetId, x: event.clientX, y: event.clientY });
  }

  function resetWidgetPlacement(widgetId: WidgetId) {
    const def = definitionByType[widgetId];
    const defaults = deriveDefaultWidgetPlacements(canvasMetrics);
    const preferred =
      widgetId === "search"
        ? defaults.search
        : widgetId === "shortcutGrid"
          ? defaults.shortcutGrid
          : def
            ? deriveDefaultWidgetPlacementForConstraints(canvasMetrics, def.constraints)
            : { x: 0, y: 0, width: 6, height: 4, zIndex: 8 };

    const resolved = !doesPlacementOverlap(preferred, resolvedWidgets, widgetId)
      ? preferred
      : findNearestFreePlacement(preferred, canvasMetrics, resolvedWidgets, widgetId);
    if (resolved) {
      controller.updateWidgetPlacement(widgetId, resolved, canvasMetrics);
    }
  }

  const dropPreview: CanvasDropPreview | null = activeInteraction
    ? {
        widgetId: activeInteraction.widgetId,
        placement: activeInteraction.placement,
        step: activeInteraction.step,
        valid: !doesPlacementOverlap(activeInteraction.placement, resolvedWidgets, activeInteraction.widgetId),
        guides: getCanvasAlignmentGuides(
          activeInteraction.placement,
          canvasMetrics,
          resolvedWidgets,
          activeInteraction.widgetId
        )
      }
    : null;

  const selectedDefinition = selectedWidgetId ? definitionByType[selectedWidgetId] : null;
  const selectedWidget = selectedWidgetId ? resolvedWidgets[selectedWidgetId] : null;

  function openFinePosition(targetWidgetId: WidgetId, toggle = false) {
    setSelectedWidgetId((current) => {
      const next = toggle && current === targetWidgetId ? null : targetWidgetId;
      if (next) {
        setGridStep((currentStep) => (currentStep === 1 ? 0.25 : currentStep));
      }
      return next;
    });
  }

  return (
    <>
      <CanvasSurface
        dropPreview={dropPreview}
        editMode={isCanvasEditMode}
        gridStep={gridStep}
        metrics={canvasMetrics}
        onCanvasBackgroundClick={() => setSelectedWidgetId(null)}
        onCanvasContextMenu={openCanvasContextMenu}
      >
        {definitions.map((definition) => {
          const resolvedWidget = resolvedWidgets[definition.type];
          if (!resolvedWidget) {
            return null;
          }

          return (
            <WidgetFrame
              editMode={isCanvasEditMode}
              enabled={resolvedWidget.enabled}
              fixedHeight={definition.fixedHeight}
              isSelected={selectedWidgetId === definition.type}
              key={definition.type}
              label={definition.label}
              metrics={canvasMetrics}
              onConfigureWidget={(targetWidgetId, position) =>
                setContextMenu({ type: "widget", widgetId: targetWidgetId, x: position.x, y: position.y })
              }
              onFinePosition={(targetWidgetId) => openFinePosition(targetWidgetId, true)}
              onInteractionChange={setActiveInteraction}
              onMove={(nextPlacement) => controller.updateWidgetPlacement(definition.type, nextPlacement, canvasMetrics)}
              onResize={(nextPlacement) => controller.updateWidgetPlacement(definition.type, nextPlacement, canvasMetrics)}
              onSelect={setSelectedWidgetId}
              onWidgetContextMenu={openWidgetContextMenu}
              placement={resolvedWidget.placement}
              resizeAxis={definition.resizeAxis}
              snapStep={gridStep}
              widgetId={definition.type}
            >
              {renderWidget(definition, resolvedWidget, {
                canvasMetrics,
                controller,
                isCanvasEditMode,
                onOpenSettings: (targetId) =>
                  setContextMenu({ type: "widget", widgetId: targetId, x: window.innerWidth / 2 - 140, y: 120 }),
                outgoingDragSource,
                query,
                setOutgoingDragSource,
                setQuery,
                tabState
              })}
            </WidgetFrame>
          );
        })}
      </CanvasSurface>

      {isCanvasEditMode && !selectedWidgetId && !contextMenu ? (
        <div aria-label="Grid precision" className="canvas-grid-step-bar" role="region">
          <span className="canvas-grid-step-label">
            <Grid3X3 size={13} strokeWidth={2.3} aria-hidden="true" />
            <span>Grid</span>
          </span>
          <div className="canvas-grid-step-options" role="group" aria-label="Grid cell subdivision">
            {GRID_STEP_OPTIONS.map((stepOption) => (
              <button
                aria-pressed={gridStep === stepOption}
                className={gridStep === stepOption ? "active" : ""}
                key={stepOption}
                onClick={() => setGridStep(stepOption)}
                type="button"
              >
                {stepOption}×
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <AnimatePresence>
        {isCanvasEditMode && selectedWidgetId && selectedDefinition && selectedWidget && !contextMenu ? (
          <FinePositionPanel
            grid={canvasMetrics}
            gridStep={gridStep}
            key={`fine-position-${selectedWidgetId}`}
            label={selectedDefinition.label}
            onCenter={(axis) =>
              controller.updateWidgetPlacement(
                selectedWidgetId,
                centerWidgetPlacement(
                  selectedWidget.placement,
                  axis,
                  canvasMetrics,
                  resolvedWidgets,
                  selectedWidgetId,
                  gridStep
                ),
                canvasMetrics
              )
            }
            onChangeGridStep={setGridStep}
            onClose={() => setSelectedWidgetId(null)}
            onNudge={(direction, stepOverride) =>
              controller.updateWidgetPlacement(
                selectedWidgetId,
                nudgeWidgetPlacement(
                  selectedWidget.placement,
                  direction,
                  stepOverride ?? gridStep,
                  canvasMetrics,
                  resolvedWidgets,
                  selectedWidgetId,
                  selectedDefinition.constraints
                ),
                canvasMetrics
              )
            }
            onOpenOptions={(anchor) =>
              setContextMenu({ type: "widget", widgetId: selectedWidgetId, x: anchor.x, y: anchor.y })
            }
            onResetPlacement={() => resetWidgetPlacement(selectedWidgetId)}
            onResizeEdge={(edge, delta) =>
              controller.updateWidgetPlacement(
                selectedWidgetId,
                resizeWidgetPlacementEdge(
                  selectedWidget.placement,
                  edge,
                  delta,
                  gridStep,
                  canvasMetrics,
                  resolvedWidgets,
                  selectedWidgetId,
                  selectedDefinition.resizeAxis,
                  selectedDefinition.constraints
                ),
                canvasMetrics
              )
            }
            placement={selectedWidget.placement}
            resizeAxis={selectedDefinition.resizeAxis}
            widgetId={selectedWidgetId}
          />
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {contextMenu ? (
          <WidgetContextMenu
            canvasMetrics={canvasMetrics}
            close={() => setContextMenu(null)}
            controller={controller}
            key="widget-context-menu"
            menu={contextMenu}
            onOpenFinePosition={(targetWidgetId) => {
              setContextMenu(null);
              openFinePosition(targetWidgetId, false);
            }}
            setWidgetEnabled={(widgetId, enabled) => controller.setWidgetEnabled(widgetId, enabled, canvasMetrics)}
            tabState={tabState}
            widgetDefinitionByType={definitionByType}
          />
        ) : null}
      </AnimatePresence>
    </>
  );
}
