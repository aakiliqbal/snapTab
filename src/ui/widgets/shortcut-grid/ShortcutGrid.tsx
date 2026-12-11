import { useMemo, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from "motion/react";
import { ChevronLeft, ChevronRight, Pencil } from "lucide-react";
import { brandIcons } from "../../../domain/brandIcons";
import type { ShortcutPageAnimation } from "../../../domain/canvas";
import type { DropAction } from "../../../domain/dropActions";
import type { ResolvedTopLevelTile } from "../../../domain/tabOperations";
import type { Shortcut, TabState } from "../../../domain/tabState";
import { openShortcutUrl } from "../../../infrastructure/openShortcutUrl";
import type { DragSource } from "../../drag/dragModel";
import { useMediaAssetUrl } from "../../media";
import { ShortcutIcon } from "./shortcuts";
import { type ShortcutPageItem } from "./shortcutPageModel";
import { shortcutPageVariants, type PageTransitionCustom } from "./pageAnimations";
import { useGridDragSession } from "./useGridDragSession";

type ShortcutGridProps = {
  activeShortcutPageIndex: number;
  dragOverlayStyle: React.CSSProperties;
  dispatchDropAction: (action: DropAction) => void;
  gridRef: React.RefObject<HTMLElement | null>;
  outgoingDragSource: DragSource | null;
  onClearOutgoingDrag: () => void;
  onEditShortcut: (shortcut: Shortcut) => void;
  onSetActiveFolderId: (
    folderId: string | null,
    originRect?: { left: number; top: number; width: number; height: number } | null
  ) => void;
  onSetActiveShortcutPage: (pageIndex: number | ((current: number) => number), direction?: 1 | -1) => void;
  pageAnimation?: ShortcutPageAnimation;
  pageCapacity: number;
  pageCount: number;
  pageDirection?: 1 | -1;
  showPageDots?: boolean;
  showLabels: boolean;
  openInNewTab: boolean;
  tabState: TabState;
  visibleShortcutPageItems: ShortcutPageItem[];
};

export function ShortcutGrid({
  activeShortcutPageIndex,
  dragOverlayStyle,
  dispatchDropAction,
  gridRef,
  outgoingDragSource,
  onClearOutgoingDrag,
  onEditShortcut,
  onSetActiveFolderId,
  onSetActiveShortcutPage,
  pageAnimation = "slide",
  pageCapacity,
  pageCount,
  pageDirection = 1,
  showPageDots = true,
  showLabels,
  openInNewTab,
  tabState,
  visibleShortcutPageItems
}: ShortcutGridProps) {
  const reducedMotion = Boolean(useReducedMotion());
  const dragSession = useGridDragSession({
    activeShortcutPageIndex,
    dispatchDropAction,
    gridRef,
    outgoingDragSource,
    onClearOutgoingDrag,
    onSetActiveShortcutPage,
    pageCapacity,
    pageCount,
    tabState,
    visibleShortcutPageItems
  });

  const { dragState, dropTargetKey, confirmedZone, dropPosition, isCombinePreview, activePageEdge, pageEdgeStyle, onTileDragStart, onTileDragOver, onTileDragLeave, onTileDrop, onTileDragEnd, onGridDragEnter, onGridDragOver, onGridDrop, getTileShift } = dragSession;

  const effectiveZone = confirmedZone ?? dropPosition;
  const hasDragSession = dragState !== null || outgoingDragSource !== null;
  const pageTransitionCustom: PageTransitionCustom = useMemo(
    () => ({
      direction: pageDirection,
      animation: pageAnimation,
      instant: hasDragSession,
      reducedMotion
    }),
    [hasDragSession, pageAnimation, pageDirection, reducedMotion]
  );

  const backgroundSourceTile: ResolvedTopLevelTile | null = useMemo(() => {
    if (!dragState || dragState.sourcePageIndex === activeShortcutPageIndex) {
      return null;
    }

    const colonIndex = dragState.sourceKey.indexOf(":");
    const id = colonIndex >= 0 ? dragState.sourceKey.slice(colonIndex + 1) : dragState.sourceKey;
    const tileRecord = tabState.tiles[id];
    if (!tileRecord) {
      return null;
    }

    if (tileRecord.kind === "shortcut") {
      return { key: dragState.sourceKey, type: "shortcut", shortcut: tileRecord };
    }

    const children = tileRecord.childIds.flatMap((childId) => {
      const child = tabState.tiles[childId];
      return child?.kind === "shortcut" ? [child] : [];
    });

    return {
      key: dragState.sourceKey,
      type: "folder",
      folder: { ...tileRecord, shortcuts: children }
    };
  }, [activeShortcutPageIndex, dragState, tabState.tiles]);

  const pageIndicesToRender = useMemo(() => {
    if (dragState && dragState.sourcePageIndex !== activeShortcutPageIndex && backgroundSourceTile) {
      return [dragState.sourcePageIndex, activeShortcutPageIndex];
    }

    return [activeShortcutPageIndex];
  }, [activeShortcutPageIndex, backgroundSourceTile, dragState]);

  return (
    <>
      {pageCount > 1 && pageEdgeStyle && hasDragSession ? (
        <>
          <div
            className={["shortcut-page-edge", "shortcut-page-edge-prev", activePageEdge === "prev" ? "active" : ""]
              .filter(Boolean)
              .join(" ")}
            style={pageEdgeStyle.prev}
            aria-hidden="true"
          />
          <div
            className={["shortcut-page-edge", "shortcut-page-edge-next", activePageEdge === "next" ? "active" : ""]
              .filter(Boolean)
              .join(" ")}
            style={pageEdgeStyle.next}
            aria-hidden="true"
          />
        </>
      ) : null}
      <div
        className={`shortcut-grid-stage${pageAnimation === "cube" ? " is-perspective" : ""}`}
        ref={gridRef as React.RefObject<HTMLDivElement>}
        onDragEnter={onGridDragEnter}
        onDragOver={onGridDragOver}
        onDrop={onGridDrop}
      >
        <AnimatePresence initial={false} mode="sync" custom={pageTransitionCustom}>
          {pageIndicesToRender.map((pageIndex) => {
            const isBackgroundSourcePage = Boolean(
              dragState &&
                dragState.sourcePageIndex !== activeShortcutPageIndex &&
                pageIndex === dragState.sourcePageIndex
            );
            const itemsForLayer: ShortcutPageItem[] = isBackgroundSourcePage
              ? backgroundSourceTile
                ? [backgroundSourceTile]
                : []
              : visibleShortcutPageItems;

            return (
              <ShortcutPageLayer
                custom={pageTransitionCustom}
                isHiddenDragSource={isBackgroundSourcePage}
                key={`shortcut-page-${pageIndex}`}
              >
                {itemsForLayer.map((tile: ShortcutPageItem, index: number) => {
          const shift = isBackgroundSourcePage ? { x: 0, y: 0 } : getTileShift(tile.key);
          const tileShiftStyle = (shift.x !== 0 || shift.y !== 0) ? {
            transform: `translate(${shift.x}px, ${shift.y}px)`,
            transition: reducedMotion ? 'none' : 'transform 100ms ease-out'
          } : {};

          const isDragging = dragState?.sourceKey === tile.key;
          const isDropTarget = !isBackgroundSourcePage && dropTargetKey === tile.key;

          let tileClassName = [
            "quick-link",
            tile.type === "folder" ? "folder-link" : "",
            isDragging ? "dragging-origin" : "",
            isDropTarget && effectiveZone === "center" ? "drop-center" : "",
            isDropTarget && effectiveZone === "left" ? "drop-leading" : "",
            isDropTarget && effectiveZone === "right" ? "drop-trailing" : "",
            isCombinePreview ? "combine-preview" : ""
          ].filter(Boolean).join(" ");

          if (tile.type === "shortcut") {
            return (
              <div
                key={tile.key}
                data-tile-key={tile.key}
                className={tileClassName}
                style={{
                  transition: reducedMotion ? 'none' : 'transform 150ms ease',
                  ...tileShiftStyle
                }}
                draggable={true}
                onDragStart={(e) => onTileDragStart(e as unknown as React.DragEvent<HTMLElement>, tile.key, index)}
                onDragOver={(e) => onTileDragOver(e as unknown as React.DragEvent<HTMLElement>, tile.key)}
                onDragLeave={(e) => onTileDragLeave(e as unknown as React.DragEvent<HTMLElement>)}
                onDrop={(e) => onTileDrop(e as unknown as React.DragEvent<HTMLElement>, tile.key, index)}
                onDragEnd={(e) => onTileDragEnd(e as unknown as React.DragEvent<HTMLElement>)}
              >
                <a
                  className="quick-link-launch"
                  href={tile.shortcut.url}
                  draggable={false}
                  onClick={(event) => {
                    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
                      return;
                    }

                    event.preventDefault();
                    openShortcutUrl(tile.shortcut.url, openInNewTab);
                  }}
                >
                  <TileContent tile={tile} showLabels={showLabels} />
                </a>
                <button
                  className="quick-link-edit"
                  type="button"
                  aria-label={`Edit ${tile.shortcut.title}`}
                  onClick={(event: React.MouseEvent) => {
                    event.stopPropagation();
                    onEditShortcut(tile.shortcut);
                  }}
                >
                  <Pencil aria-hidden="true" />
                </button>
              </div>
            );
          }

          return (
            <div
              key={tile.key}
              data-tile-key={tile.key}
              className={tileClassName}
              style={{
                transition: reducedMotion ? 'none' : 'transform 150ms ease',
                ...tileShiftStyle
              }}
              draggable={true}
              onDragStart={(e) => onTileDragStart(e as unknown as React.DragEvent<HTMLElement>, tile.key, index)}
              onDragOver={(e) => onTileDragOver(e as unknown as React.DragEvent<HTMLElement>, tile.key)}
              onDragLeave={(e) => onTileDragLeave(e as unknown as React.DragEvent<HTMLElement>)}
              onDrop={(e) => onTileDrop(e as unknown as React.DragEvent<HTMLElement>, tile.key, index)}
              onDragEnd={(e) => onTileDragEnd(e as unknown as React.DragEvent<HTMLElement>)}
              role="button"
              tabIndex={0}
              onClick={(event) => {
                const iconEl = event.currentTarget.querySelector(".quick-link-icon") ?? event.currentTarget;
                const rect = iconEl.getBoundingClientRect();
                onSetActiveFolderId(tile.folder.id, {
                  left: rect.left,
                  top: rect.top,
                  width: rect.width,
                  height: rect.height
                });
              }}
              onKeyDown={(event: React.KeyboardEvent) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  const iconEl = event.currentTarget.querySelector(".quick-link-icon") ?? event.currentTarget;
                  const rect = iconEl.getBoundingClientRect();
                  onSetActiveFolderId(tile.folder.id, {
                    left: rect.left,
                    top: rect.top,
                    width: rect.width,
                    height: rect.height
                  });
                }
              }}
            >
              <TileContent tile={tile} showLabels={showLabels} />
            </div>
          );
        })}
              </ShortcutPageLayer>
            );
          })}
        </AnimatePresence>
      </div>
      <nav className="shortcut-page-footer" aria-label="Shortcut pages">
        {showPageDots && pageCount > 1 ? (
          <div className="shortcut-page-nav">
            <button
              aria-label="Previous shortcut page"
              className="shortcut-page-arrow"
              onClick={() => onSetActiveShortcutPage((current) => (current - 1 + pageCount) % pageCount, -1)}
              type="button"
            >
              <ChevronLeft size={14} strokeWidth={2.5} aria-hidden="true" />
            </button>
            <div className="shortcut-page-dots">
              {Array.from({ length: pageCount }, (_, index) => (
                <button
                  aria-label={`Go to shortcut page ${index + 1}`}
                  aria-current={index === activeShortcutPageIndex ? "page" : undefined}
                  className={index === activeShortcutPageIndex ? "active" : ""}
                  key={index}
                  onClick={() => onSetActiveShortcutPage(index)}
                  type="button"
                />
              ))}
            </div>
            <button
              aria-label="Next shortcut page"
              className="shortcut-page-arrow"
              onClick={() => onSetActiveShortcutPage((current) => (current + 1) % pageCount, 1)}
              type="button"
            >
              <ChevronRight size={14} strokeWidth={2.5} aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </nav>

      {dragSession.dragOverlay && Number.isFinite(dragSession.dragOverlay.x) && Number.isFinite(dragSession.dragOverlay.y)
        ? createPortal(
        <div
          className={["drag-overlay-tile", isCombinePreview ? "merge-active" : ""].filter(Boolean).join(" ")}
          style={{
            ...dragOverlayStyle,
            position: 'fixed',
            left: dragSession.dragOverlay.x,
            top: dragSession.dragOverlay.y,
            pointerEvents: 'none',
            zIndex: 9999,
          }}
        >
          <TileContent tile={dragSession.dragOverlay.tile} showLabels={showLabels} />
          {isCombinePreview ? (
            <span className="drag-overlay-merge" aria-hidden="true">
              +
            </span>
          ) : null}
        </div>,
        document.body
      )
        : null}
    </>
  );
}

function TileContent({ showLabels, tile }: { showLabels: boolean; tile: ResolvedTopLevelTile }) {
  if (tile.type === "shortcut") {
    return (
      <>
        <ShortcutIcon shortcut={tile.shortcut} />
        {showLabels ? <span className="quick-link-title">{tile.shortcut.title}</span> : null}
      </>
    );
  }

  return (
    <>
      <span className="quick-link-icon folder-icon folder-preview-icon" aria-hidden="true">
        <span className="folder-preview-grid">
          {tile.folder.shortcuts.slice(0, 9).map((shortcut) => (
            <span className="folder-preview-child" key={shortcut.id} style={{ backgroundColor: shortcut.icon.background }}>
              <FolderPreviewChild shortcut={shortcut} />
            </span>
          ))}
        </span>
      </span>
      {showLabels ? <span className="quick-link-title">{tile.folder.title}</span> : null}
    </>
  );
}

function FolderPreviewChild({ shortcut }: { shortcut: Shortcut }) {
  const brandIcon = shortcut.icon.type === "brand" && shortcut.icon.brandIconId ? brandIcons[shortcut.icon.brandIconId] : null;
  const imageUrl = useMediaAssetUrl(shortcut.icon.imageMediaId, shortcut.icon.imageDataUrl);

  if (shortcut.icon.type === "image" && imageUrl) {
    return <img src={imageUrl} alt="" />;
  }

  if (brandIcon) {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={brandIcon.path} />
      </svg>
    );
  }

  return shortcut.icon.label.slice(0, 1);
}

function ShortcutPageLayer({
  children,
  custom,
  isHiddenDragSource = false
}: {
  children: ReactNode;
  custom: PageTransitionCustom;
  isHiddenDragSource?: boolean;
}) {
  const isPresent = useIsPresent();

  return (
    <motion.section
      animate="animate"
      aria-hidden={!isPresent || isHiddenDragSource || undefined}
      aria-label="Quick links"
      className="quick-link-grid"
      custom={custom}
      data-drag-source-layer={isHiddenDragSource ? "true" : undefined}
      data-exiting={!isPresent ? "true" : undefined}
      exit="exit"
      initial="initial"
      style={{
        opacity: isHiddenDragSource ? 0 : undefined,
        pointerEvents: !isPresent || isHiddenDragSource ? "none" : undefined,
        zIndex: isHiddenDragSource ? -1 : undefined,
        backfaceVisibility: custom.animation === "cube" ? "hidden" : undefined
      }}
      variants={shortcutPageVariants}
    >
      {children}
    </motion.section>
  );
}
