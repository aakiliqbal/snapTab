import { CSSProperties, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { DropAction } from "../../../domain/dropActions";
import type { ResolvedTopLevelTile } from "../../../domain/tabOperations";
import type { Shortcut, TabState } from "../../../domain/tabState";
import type { DragSource } from "../../drag/dragModel";
import { deriveShortcutGridWidgetModel } from "./shortcutPageModel";
import { useShortcutGridMetrics } from "./useShortcutGridMetrics";
import { ShortcutGrid } from "./ShortcutGrid";
import { getWidgetSurfaceStyle } from "../widgetSurface";

type CanvasMetrics = {
  cellWidth: number;
  cellHeight: number;
};

type ShortcutGridWidgetProps = {
  activeShortcutPage: number;
  dispatchDropAction: (action: DropAction) => void;
  gridRef: RefObject<HTMLElement | null>;
  hasOverlayOpen: boolean;
  isCanvasEditMode: boolean;
  onClearOutgoingDrag: () => void;
  onEditShortcut: (shortcut: Shortcut) => void;
  onSetActiveFolderId: (
    folderId: string | null,
    originRect?: { left: number; top: number; width: number; height: number } | null
  ) => void;
  outgoingDragSource: DragSource | null;
  previewAnimationNonce?: number;
  setActiveShortcutPage: (pageIndex: number | ((current: number) => number)) => void;
  settings: TabState["canvas"]["widgets"]["shortcutGrid"]["settings"];
  tabState: TabState;
  topLevelTiles: ResolvedTopLevelTile[];
  widgetPlacement: TabState["canvas"]["widgets"]["shortcutGrid"]["placement"];
  canvasMetrics: CanvasMetrics;
};

export function ShortcutGridWidget({
  activeShortcutPage,
  canvasMetrics,
  dispatchDropAction,
  gridRef,
  hasOverlayOpen,
  isCanvasEditMode,
  onClearOutgoingDrag,
  onEditShortcut,
  onSetActiveFolderId,
  outgoingDragSource,
  previewAnimationNonce,
  setActiveShortcutPage,
  settings,
  tabState,
  topLevelTiles,
  widgetPlacement
}: ShortcutGridWidgetProps) {
  const [carouselWheelRef] = useState(() => ({ current: null as ((delta: number) => void) | null }));
  const wheelDeltaRef = useRef(0);
  const wheelLockUntilRef = useRef(0);
  const lastWheelTimeRef = useRef(0);
  const widgetElementRef = useRef<HTMLDivElement | null>(null);
  const [pageDirection, setPageDirection] = useState<1 | -1>(1);
  const { activeShortcutPageIndex, gridLayout, pageCapacity, pageCount, visibleShortcutPageItems } = useMemo(
    () => deriveShortcutGridWidgetModel({ activeShortcutPage, canvasMetrics, settings, tabState, topLevelTiles, widgetPlacement }),
    [
      activeShortcutPage,
      canvasMetrics.cellHeight,
      canvasMetrics.cellWidth,
      settings,
      tabState.layout.gridLayout,
      topLevelTiles,
      widgetPlacement
    ]
  );
  const { maxFittedIconSize, fittedLabelSize, fittedTileGap } = useShortcutGridMetrics(
    gridRef,
    gridLayout,
    settings.showLabels
  );
  const iconSize = `${Math.max(18, Math.min(maxFittedIconSize, (86 * gridLayout.iconSize) / 100))}px`;
  const labelFontSize = `${fittedLabelSize}px`;
  const tileGap = `${fittedTileGap}px`;
  const footerHeight = settings.showPageDots && pageCount > 1 ? 56 : 18;
  const layoutStyle = {
    "--icon-size": iconSize,
    "--grid-column-gap": `${(34 * gridLayout.columnSpacing) / 100}px`,
    "--grid-row-gap": `${(34 * gridLayout.lineSpacing) / 100}px`,
    "--grid-columns": `${gridLayout.columns}`,
    "--grid-rows": `${gridLayout.rows}`,
    "--quick-link-label-font-size": labelFontSize,
    "--quick-link-tile-gap": tileGap,
    ...getWidgetSurfaceStyle(settings),
    "--widget-padding": settings.showPageDots && pageCount > 1 ? "18px 18px 8px" : "18px 18px 0",
    "--widget-radius": "24px",
    "--shortcut-footer-height": `${footerHeight}px`
  } as CSSProperties;
  const dragOverlayStyle = {
    "--icon-size": iconSize,
    "--quick-link-label-font-size": labelFontSize,
    "--quick-link-tile-gap": tileGap
  } as CSSProperties;

  useEffect(() => {
    if (activeShortcutPage >= pageCount) {
      setActiveShortcutPage(pageCount - 1);
    }
  }, [activeShortcutPage, pageCount, setActiveShortcutPage]);

  // Clear leftover wheel accumulation when drag/page state changes so fallback
  // discrete wheel scrolling during drag never leaks into the next scroll gesture.
  useEffect(() => {
    wheelDeltaRef.current = 0;
    if (pageCount <= 1) {
      wheelLockUntilRef.current = 0;
    }
  }, [activeShortcutPageIndex, outgoingDragSource, pageCount]);

  const wheelHandlerRef = useRef<(event: WheelEvent) => void>(() => {});
  wheelHandlerRef.current = handleShortcutWheel;

  useEffect(() => {
    const element = widgetElementRef.current;
    if (!element) {
      return;
    }

    const onWheel = (event: WheelEvent) => wheelHandlerRef.current(event);
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, []);

  const handlePageSelect = useCallback(
    (updater: number | ((current: number) => number), explicitDirection?: 1 | -1) => {
      if (explicitDirection) {
        setPageDirection(explicitDirection);
      }
      setActiveShortcutPage((current) => {
        const next = typeof updater === "function" ? updater(current) : updater;
        if (!explicitDirection && next !== current) {
          setPageDirection(next > current ? 1 : -1);
        }
        return next;
      });
    },
    [setActiveShortcutPage]
  );

  function moveShortcutPage(direction: 1 | -1) {
    handlePageSelect((current) => {
      if (direction > 0) {
        return (current + 1) % pageCount;
      }

      return (current - 1 + pageCount) % pageCount;
    }, direction);
  }

  function handleShortcutWheel(event: WheelEvent) {
    if (isCanvasEditMode || hasOverlayOpen || pageCount <= 1 || isTextEntryControl(event.target)) {
      return;
    }

    event.preventDefault();
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (settings.pageAnimation !== "none" && carouselWheelRef.current) {
      carouselWheelRef.current(delta);
      return;
    }

    const now = Date.now();
    if (now < wheelLockUntilRef.current) {
      return;
    }

    if (now - lastWheelTimeRef.current > 300) {
      wheelDeltaRef.current = 0;
    }
    lastWheelTimeRef.current = now;

    wheelDeltaRef.current += delta;
    if (Math.abs(wheelDeltaRef.current) < 90) {
      return;
    }

    moveShortcutPage(wheelDeltaRef.current > 0 ? 1 : -1);
    wheelDeltaRef.current = 0;
    wheelLockUntilRef.current = now + 420;
  }

  function handleShortcutKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (isCanvasEditMode || hasOverlayOpen || pageCount <= 1 || isTextEntryControl(event.target)) {
      return;
    }

    if (event.key === "ArrowRight") {
      event.preventDefault();
      moveShortcutPage(1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      moveShortcutPage(-1);
    }
  }

  return (
    <div
      className={`shortcut-grid-widget widget-surface${settings.showPageDots && pageCount > 1 ? "" : " no-page-dots"}`}
      onKeyDown={handleShortcutKeyDown}
      ref={widgetElementRef}
      style={layoutStyle}
    >
      <ShortcutGrid
        activeShortcutPageIndex={activeShortcutPageIndex}
        cylinderWheelHandlerRef={carouselWheelRef}
        dragOverlayStyle={dragOverlayStyle}
        dispatchDropAction={dispatchDropAction}
        gridRef={gridRef}
        isCanvasEditMode={isCanvasEditMode}
        outgoingDragSource={isCanvasEditMode ? null : outgoingDragSource}
        onClearOutgoingDrag={onClearOutgoingDrag}
        onEditShortcut={onEditShortcut}
        onSetActiveFolderId={onSetActiveFolderId}
        onSetActiveShortcutPage={handlePageSelect}
        openInNewTab={settings.openInNewTab}
        pageAnimation={settings.pageAnimation}
        pageCapacity={pageCapacity}
        pageCount={pageCount}
        pageDirection={pageDirection}
        previewAnimationNonce={previewAnimationNonce}
        showLabels={settings.showLabels}
        showPageDots={settings.showPageDots}
        tabState={tabState}
        topLevelTiles={topLevelTiles}
        visibleShortcutPageItems={visibleShortcutPageItems}
      />
    </div>
  );
}

function isTextEntryControl(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  return Boolean(target.closest("input, select, textarea, [contenteditable='true']"));
}
