import { useState, useRef, useEffect, useLayoutEffect, useMemo, type RefObject } from "react";
import { produce } from "immer";
import { applyDropAction, type DropAction } from "../../../domain/dropActions";
import { resolveTopLevelTiles, type ResolvedTopLevelTile } from "../../../domain/tabOperations";
import type { TabState } from "../../../domain/tabState";
import { createDropAction } from "../../drag/dropActionAdapter";
import { hideNativeDragImage } from "../../drag/dragImage";
import {
  captureTileRects,
  computeDropIndex,
  emptyShift,
  getDropPosition,
  getHorizontalGridPageEdgeDirection,
  getTileIdFromKey,
  resolveGridPointerDropTarget,
  toDropZone,
  type PageEdgeDirection,
  type DropPosition,
  type Shift
} from "../../drag/dragGeometry";
import type { DragSource } from "../../drag/dragModel";
import type { ShortcutPageItem } from "./shortcutPageModel";
import { getTilePagePosition, getVisualPageEndPosition } from "./shortcutPageModel";
import { useNativeDragOverlayPointer, type DragOverlayState } from "./useNativeDragOverlay";

type DragState = {
  sourcePageId: string;
  sourcePageIndex: number;
  sourcePageTileIndex: number;
  sourceIndex: number;
  sourceKey: string;
  initialRects: Record<string, DOMRect>;
};

type PendingMoveTarget =
  | { kind: "slot"; key: string; position: Exclude<DropPosition, "center"> }
  | { kind: "page-end" };

const PAGE_EDGE_HOVER_MS = 300;
const PAGE_EDGE_REPEAT_MS = 900;
const REORDER_HOVER_MS = 200;
const FLIP_DURATION_MS = 240;

export type GridDragSession = {
  dragState: DragState | null;
  dragOverlay: DragOverlayState;
  dropTargetKey: string | null;
  confirmedZone: DropPosition | null;
  dropPosition: DropPosition | null;
  isCombinePreview: boolean;
  activeDraggedKey: string | null;
  isInPreviewGrid: boolean;
  renderedItems: ShortcutPageItem[];
  activePageEdge: PageEdgeDirection | null;
  pageEdgeStyle: { prev: React.CSSProperties; next: React.CSSProperties } | null;
  onTileDragStart: (e: React.DragEvent<HTMLElement>, tileKey: string, index: number) => void;
  onTileDragOver: (e: React.DragEvent<HTMLElement>, tileKey: string) => void;
  onTileDragLeave: (e: React.DragEvent<HTMLElement>) => void;
  onTileDrop: (e: React.DragEvent<HTMLElement>, tileKey: string, index: number) => void;
  onTileDragEnd: (e: React.DragEvent<HTMLElement>) => void;
  onGridDragEnter: (e: React.DragEvent<HTMLElement>) => void;
  onGridDragOver: (e: React.DragEvent<HTMLElement>) => void;
  onGridDrop: (e: React.DragEvent<HTMLElement>) => void;
  getTileShift: (tileKey: string) => Shift;
};

export function useGridDragSession({
  activeShortcutPageIndex,
  dispatchDropAction,
  gridRef,
  outgoingDragSource,
  onClearOutgoingDrag,
  onSetActiveShortcutPage,
  pageCapacity,
  pageCount,
  reducedMotion = false,
  tabState,
  visibleShortcutPageItems
}: {
  activeShortcutPageIndex: number;
  dispatchDropAction: (action: DropAction) => void;
  gridRef: RefObject<HTMLElement | null>;
  outgoingDragSource: DragSource | null;
  onClearOutgoingDrag: () => void;
  onSetActiveShortcutPage: (pageIndex: number | ((current: number) => number), direction?: 1 | -1) => void;
  pageCapacity: number;
  pageCount: number;
  reducedMotion?: boolean;
  tabState: TabState;
  visibleShortcutPageItems: ShortcutPageItem[];
}): GridDragSession {
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [previewState, setPreviewState] = useState<TabState | null>(null);
  const [dropTargetKey, setDropTargetKey] = useState<string | null>(null);
  const [dropPosition, setDropPosition] = useState<DropPosition | null>(null);
  const [activePageEdge, setActivePageEdge] = useState<PageEdgeDirection | null>(null);
  const [pageEdgeStyle, setPageEdgeStyle] = useState<{ prev: React.CSSProperties; next: React.CSSProperties } | null>(null);
  const [dragOverlay, setDragOverlay] = useState<DragOverlayState>(null);

  const previewStateRef = useRef<TabState | null>(null);
  const dropTargetKeyRef = useRef<string | null>(null);
  const dropPositionRef = useRef<DropPosition | null>(null);
  const pendingMoveRef = useRef<PendingMoveTarget | null>(null);
  const moveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeLayoutRectsRef = useRef<Record<string, DOMRect>>({});
  const pendingFlipFirstRectsRef = useRef<Record<string, DOMRect> | null>(null);
  const runningAnimationsRef = useRef<Animation[]>([]);
  const pageEdgeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pageEdgeDirectionRef = useRef<PageEdgeDirection | null>(null);
  const pageEdgeDelayRef = useRef(PAGE_EDGE_HOVER_MS);
  const dropHandledRef = useRef(false);

  const activeDraggedKey = dragState
    ? dragState.sourceKey
    : outgoingDragSource?.kind === "folder-child"
      ? `shortcut:${outgoingDragSource.shortcutId}`
      : null;
  const activeDraggedId = activeDraggedKey ? getTileIdFromKey(activeDraggedKey) : null;

  const renderedItems = useMemo(() => {
    if (!previewState) {
      return visibleShortcutPageItems;
    }

    const previewTiles = resolveTopLevelTiles(previewState);
    return previewTiles.slice(activeShortcutPageIndex * pageCapacity, (activeShortcutPageIndex + 1) * pageCapacity);
  }, [activeShortcutPageIndex, pageCapacity, previewState, visibleShortcutPageItems]);

  const draggableTiles = useMemo(
    () => renderedItems.filter((item): item is ResolvedTopLevelTile => item.type === "shortcut" || item.type === "folder"),
    [renderedItems]
  );
  const draggableTileByKey = useMemo(
    () => new Map(draggableTiles.map((tile, index) => [tile.key, { index, tile }])),
    [draggableTiles]
  );

  useNativeDragOverlayPointer(dragOverlay, setDragOverlay);

  const cancelRunningAnimations = () => {
    for (const animation of runningAnimationsRef.current) {
      animation.cancel();
    }
    runningAnimationsRef.current = [];
  };

  useLayoutEffect(() => {
    cancelRunningAnimations();
    const lastRects = captureTileRects(gridRef.current);
    activeLayoutRectsRef.current = lastRects;

    const firstRects = pendingFlipFirstRectsRef.current;
    pendingFlipFirstRectsRef.current = null;

    if (!firstRects || reducedMotion || !gridRef.current) {
      return;
    }

    const elements = gridRef.current.querySelectorAll<HTMLElement>(".quick-link");
    const animations: Animation[] = [];
    elements.forEach((element) => {
      if (element.closest('[data-exiting="true"], [data-drag-source-layer="true"]')) {
        return;
      }

      const key = element.getAttribute("data-tile-key");
      if (!key || key === activeDraggedKey) {
        return;
      }

      const firstRect = firstRects[key];
      const lastRect = lastRects[key];
      if (!firstRect || !lastRect || firstRect.width <= 0 || lastRect.width <= 0) {
        return;
      }

      const dx = firstRect.left - lastRect.left;
      const dy = firstRect.top - lastRect.top;
      if (Math.abs(dx) <= 0.5 && Math.abs(dy) <= 0.5) {
        return;
      }

      if (typeof element.animate === "function") {
        element.style.pointerEvents = "none";
        const animation = element.animate(
          [
            { transform: `translate(${dx}px, ${dy}px)` },
            { transform: "translate(0px, 0px)" }
          ],
          { duration: FLIP_DURATION_MS, easing: "cubic-bezier(0.2, 0, 0, 1)" }
        );
        const restorePointerEvents = () => {
          element.style.pointerEvents = "";
        };
        animation.onfinish = restorePointerEvents;
        animation.oncancel = restorePointerEvents;
        animations.push(animation);
      }
    });
    runningAnimationsRef.current = animations;
  }, [activeDraggedKey, activeShortcutPageIndex, previewState, reducedMotion, visibleShortcutPageItems]);

  const clearMoveTimer = () => {
    if (moveTimerRef.current) {
      clearTimeout(moveTimerRef.current);
      moveTimerRef.current = null;
    }
    pendingMoveRef.current = null;
  };

  const setDropPreview = (key: string | null, position: DropPosition | null) => {
    dropTargetKeyRef.current = key;
    dropPositionRef.current = position;
    setDropTargetKey(key);
    setDropPosition(position);
  };

  const clearDropPreview = () => {
    clearMoveTimer();
    setDropPreview(null, null);
  };

  const clearPageEdgeTimer = () => {
    if (pageEdgeTimerRef.current) {
      clearTimeout(pageEdgeTimerRef.current);
      pageEdgeTimerRef.current = null;
    }
    pageEdgeDirectionRef.current = null;
    pageEdgeDelayRef.current = PAGE_EDGE_HOVER_MS;
    setActivePageEdge(null);
    setPageEdgeStyle(null);
  };

  const clearDragSession = () => {
    cancelRunningAnimations();
    clearPageEdgeTimer();
    clearDropPreview();
    setDragState(null);
    previewStateRef.current = null;
    setPreviewState(null);
    pendingFlipFirstRectsRef.current = null;
    activeLayoutRectsRef.current = {};
    setDragOverlay(null);
  };

  useEffect(() => {
    if (!outgoingDragSource) {
      return;
    }

    clearDragSession();
    dropHandledRef.current = false;
    activeLayoutRectsRef.current = captureTileRects(gridRef.current);

    const rafId = requestAnimationFrame(() => {
      if (!previewStateRef.current) {
        activeLayoutRectsRef.current = captureTileRects(gridRef.current);
      }
    });

    return () => cancelAnimationFrame(rafId);
  }, [outgoingDragSource]);

  useEffect(() => {
    if (!outgoingDragSource || outgoingDragSource.kind !== "folder-child") return;
    const shortcut = tabState.tiles[outgoingDragSource.shortcutId];
    if (!shortcut || shortcut.kind !== "shortcut") return;
    const tile: ResolvedTopLevelTile = {
      type: "shortcut",
      key: `shortcut:${shortcut.id}`,
      shortcut
    };
    setDragOverlay({
      tile,
      x: outgoingDragSource.initialPosition?.x ?? Number.NaN,
      y: outgoingDragSource.initialPosition?.y ?? Number.NaN
    });
  }, [outgoingDragSource, tabState]);

  useEffect(() => {
    if (!dragState && !outgoingDragSource) return;

    const handleGlobalEnd = () => {
      dropHandledRef.current = false;
      if (outgoingDragSource) {
        onClearOutgoingDrag();
      }
      clearDragSession();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        handleGlobalEnd();
      }
    };

    window.addEventListener("dragend", handleGlobalEnd);
    window.addEventListener("mouseup", handleGlobalEnd);
    window.addEventListener("pointerdown", handleGlobalEnd);
    window.addEventListener("blur", handleGlobalEnd);
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("dragend", handleGlobalEnd);
      window.removeEventListener("mouseup", handleGlobalEnd);
      window.removeEventListener("pointerdown", handleGlobalEnd);
      window.removeEventListener("blur", handleGlobalEnd);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [dragState, outgoingDragSource, onClearOutgoingDrag]);

  const computeNextPreviewState = (
    baseState: TabState,
    target: PendingMoveTarget
  ): TabState | null => {
    if (!activeDraggedId) {
      return null;
    }

    if (target.kind === "page-end") {
      const endPos = getVisualPageEndPosition(baseState, activeShortcutPageIndex, pageCapacity);
      if (outgoingDragSource?.kind === "folder-child" && !previewStateRef.current) {
        return produce(baseState, (draft) => {
          applyDropAction(draft, {
            type: "PROMOTE",
            tileId: outgoingDragSource.shortcutId,
            fromFolderId: outgoingDragSource.folderId,
            toPageId: endPos.pageId,
            toIndex: endPos.index
          });
        });
      }

      const sourcePos = getTilePagePosition(baseState, activeDraggedId);
      if (!sourcePos) {
        return null;
      }

      if (sourcePos.pageId === endPos.pageId) {
        const toIndex = sourcePos.index < endPos.index ? Math.max(0, endPos.index - 1) : endPos.index;
        if (toIndex === sourcePos.index) {
          return null;
        }

        return produce(baseState, (draft) => {
          applyDropAction(draft, {
            type: "REORDER",
            tileId: activeDraggedId,
            targetPageId: endPos.pageId,
            toIndex
          });
        });
      }

      return produce(baseState, (draft) => {
        applyDropAction(draft, {
          type: "CROSS_PAGE",
          tileId: activeDraggedId,
          fromPageId: sourcePos.pageId,
          toPageId: endPos.pageId,
          toIndex: endPos.index
        });
      });
    }

    const targetTileId = getTileIdFromKey(target.key);
    const targetPos = getTilePagePosition(baseState, targetTileId);
    if (!targetPos) {
      return null;
    }

    if (outgoingDragSource?.kind === "folder-child" && !previewStateRef.current) {
      const toIndex = target.position === "right" ? targetPos.index + 1 : targetPos.index;
      return produce(baseState, (draft) => {
        applyDropAction(draft, {
          type: "PROMOTE",
          tileId: outgoingDragSource.shortcutId,
          fromFolderId: outgoingDragSource.folderId,
          toPageId: targetPos.pageId,
          toIndex
        });
      });
    }

    const sourcePos = getTilePagePosition(baseState, activeDraggedId);
    if (!sourcePos) {
      return null;
    }

    if (sourcePos.pageId === targetPos.pageId) {
      const toIndex = computeDropIndex(sourcePos.index, targetPos.index, target.position);
      if (toIndex === sourcePos.index) {
        return null;
      }

      return produce(baseState, (draft) => {
        applyDropAction(draft, {
          type: "REORDER",
          tileId: activeDraggedId,
          targetPageId: targetPos.pageId,
          toIndex
        });
      });
    }

    const toIndex = target.position === "right" ? targetPos.index + 1 : targetPos.index;
    return produce(baseState, (draft) => {
      applyDropAction(draft, {
        type: "CROSS_PAGE",
        tileId: activeDraggedId,
        fromPageId: sourcePos.pageId,
        toPageId: targetPos.pageId,
        toIndex
      });
    });
  };

  const applyPreviewMove = (target: PendingMoveTarget) => {
    const baseState = previewStateRef.current ?? tabState;
    const nextState = computeNextPreviewState(baseState, target);
    if (!nextState) {
      return;
    }

    pendingFlipFirstRectsRef.current = captureTileRects(gridRef.current);
    previewStateRef.current = nextState;
    setPreviewState(nextState);
    setDropPreview(null, null);
  };

  const schedulePreviewMove = (target: PendingMoveTarget) => {
    const currentPending = pendingMoveRef.current;
    if (
      currentPending &&
      currentPending.kind === target.kind &&
      (target.kind === "page-end" ||
        (currentPending.kind === "slot" &&
          currentPending.key === target.key &&
          currentPending.position === target.position))
    ) {
      return;
    }

    clearMoveTimer();
    const baseState = previewStateRef.current ?? tabState;
    if (!computeNextPreviewState(baseState, target)) {
      return;
    }

    pendingMoveRef.current = target;
    moveTimerRef.current = setTimeout(() => {
      moveTimerRef.current = null;
      const moveTarget = pendingMoveRef.current;
      pendingMoveRef.current = null;
      if (moveTarget) {
        applyPreviewMove(moveTarget);
      }
    }, REORDER_HOVER_MS);
  };

  const getCurrentLayoutRects = (): Record<string, DOMRect> => {
    if (hasValidRects(activeLayoutRectsRef.current)) {
      return activeLayoutRectsRef.current;
    }

    const captured = captureTileRects(gridRef.current);
    if (hasValidRects(captured)) {
      activeLayoutRectsRef.current = captured;
    }
    return captured;
  };

  const handleResolvedPointerTarget = (resolved: { key: string; position: DropPosition } | null) => {
    if (!resolved) {
      setDropPreview(null, null);
      if (previewStateRef.current) {
        schedulePreviewMove({ kind: "page-end" });
      } else {
        clearMoveTimer();
      }
      return;
    }

    if (resolved.key === activeDraggedKey) {
      clearDropPreview();
      return;
    }

    if (resolved.position === "center") {
      clearMoveTimer();
      setDropPreview(resolved.key, "center");
      return;
    }

    const slotTarget: PendingMoveTarget = { kind: "slot", key: resolved.key, position: resolved.position };
    const baseState = previewStateRef.current ?? tabState;
    if (!computeNextPreviewState(baseState, slotTarget)) {
      clearDropPreview();
      return;
    }

    setDropPreview(resolved.key, resolved.position);
    schedulePreviewMove(slotTarget);
  };

  const updateDropTargetAtPoint = (
    clientX: number,
    clientY: number,
    fallbackTarget?: { key: string; rect: DOMRect }
  ) => {
    if (!dragState && !outgoingDragSource) return;

    const rects = getCurrentLayoutRects();
    if (hasValidRects(rects)) {
      const resolved = resolveGridPointerDropTarget({
        clientX,
        clientY,
        items: draggableTiles,
        slotRects: rects
      });
      handleResolvedPointerTarget(resolved);
      return;
    }

    if (fallbackTarget) {
      const position = getDropPosition(clientX, fallbackTarget.rect);
      handleResolvedPointerTarget({ key: fallbackTarget.key, position });
      return;
    }

    handleResolvedPointerTarget(null);
  };

  const handleDragStart = (e: React.DragEvent<HTMLElement>, tileKey: string, index: number) => {
    const tile = draggableTileByKey.get(tileKey)?.tile;
    if (!tile) return;
    dropHandledRef.current = false;
    const initialRects = captureTileRects(gridRef.current);
    activeLayoutRectsRef.current = initialRects;
    const sourceId = getTileIdFromKey(tileKey);
    const sourcePagePosition = getTilePagePosition(tabState, sourceId) ?? {
      pageId: tabState.pages[activeShortcutPageIndex]?.id ?? "page-1",
      index
    };
    setDragState({
      sourcePageId: sourcePagePosition.pageId,
      sourcePageIndex: activeShortcutPageIndex,
      sourcePageTileIndex: sourcePagePosition.index,
      sourceIndex: index,
      sourceKey: tileKey,
      initialRects
    });
    previewStateRef.current = null;
    setPreviewState(null);
    clearDropPreview();
    setDragOverlay({ tile, x: e.clientX, y: e.clientY });
    e.dataTransfer.effectAllowed = "move";
    hideNativeDragImage(e.dataTransfer);
    e.dataTransfer.setData("text/plain", tileKey);
  };

  const getGridEdgeWidth = () => Math.min(window.innerWidth * 0.1, 130);

  const handlePageEdgePointer = (clientX: number, clientY: number) => {
    if (pageCount <= 1 || (!dragState && !outgoingDragSource)) {
      clearPageEdgeTimer();
      return;
    }
    const rect = gridRef.current?.getBoundingClientRect();
    const direction = getHorizontalGridPageEdgeDirection(clientX, clientY, rect, pageCount, getGridEdgeWidth());
    if (!direction) {
      clearPageEdgeTimer();
      return;
    }
    setActivePageEdge(direction);
    if (pageEdgeDirectionRef.current === direction && pageEdgeTimerRef.current) {
      return;
    }
    if (pageEdgeDirectionRef.current !== direction) {
      clearPageEdgeTimer();
      setActivePageEdge(direction);
      pageEdgeDirectionRef.current = direction;
    }
    pageEdgeTimerRef.current = setTimeout(() => {
      onSetActiveShortcutPage(
        (current) => {
          if (direction === "next") {
            return (current + 1) % pageCount;
          }
          return (current - 1 + pageCount) % pageCount;
        },
        direction === "next" ? 1 : -1
      );
      pageEdgeTimerRef.current = null;
      pageEdgeDelayRef.current = PAGE_EDGE_REPEAT_MS;
      clearDropPreview();
      activeLayoutRectsRef.current = {};
      requestAnimationFrame(() => {
        activeLayoutRectsRef.current = captureTileRects(gridRef.current);
      });
    }, pageEdgeDelayRef.current);
  };

  const cancelDragOutsideGrid = () => {
    if (outgoingDragSource) {
      onClearOutgoingDrag();
    }
    clearDragSession();
  };

  const isPointInsideGrid = (clientX: number, clientY: number) => {
    const rect = gridRef.current?.getBoundingClientRect();
    return Boolean(
      rect &&
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom
    );
  };

  const isDropInsideGridElement = (event: DragEvent | React.DragEvent<HTMLElement>) => {
    const grid = gridRef.current;
    if (!grid) {
      return false;
    }

    if (typeof document.elementsFromPoint === "function") {
      return document
        .elementsFromPoint(event.clientX, event.clientY)
        .some((element) => element === grid || grid.contains(element));
    }

    return isPointInsideGrid(event.clientX, event.clientY);
  };

  const isPointVerticallyInsideGrid = (_clientX: number, clientY: number) => {
    const rect = gridRef.current?.getBoundingClientRect();
    return Boolean(rect && clientY >= rect.top && clientY <= rect.bottom);
  };

  const syncPageEdgeStyle = () => {
    const rect = gridRef.current?.getBoundingClientRect();
    if (!rect) {
      setPageEdgeStyle(null);
      return;
    }
    const edgeWidth = getGridEdgeWidth();
    setPageEdgeStyle({
      prev: { top: rect.top, left: Math.max(0, rect.left - edgeWidth), width: edgeWidth, height: rect.height },
      next: { top: rect.top, left: rect.right, width: edgeWidth, height: rect.height }
    });
  };

  useEffect(() => {
    if (!dragState && !outgoingDragSource) {
      return;
    }
    const handleWindowDragOver = (event: DragEvent) => {
      // Allow drops anywhere on the viewport so dropping outside the widget always fires `drop` cleanly instead of stranding the drag overlay.
      event.preventDefault();
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = "move";
      }

      const insideGrid = isPointInsideGrid(event.clientX, event.clientY);
      if (!isPointVerticallyInsideGrid(event.clientX, event.clientY)) {
        clearDropPreview();
        clearPageEdgeTimer();
        return;
      }
      if (!insideGrid) {
        clearDropPreview();
      }
      handlePageEdgePointer(event.clientX, event.clientY);
    };
    const handleWindowDrop = (event: DragEvent) => {
      if (!isDropInsideGridElement(event)) {
        event.preventDefault();
        cancelDragOutsideGrid();
      }
    };
    syncPageEdgeStyle();
    window.addEventListener("dragover", handleWindowDragOver);
    window.addEventListener("drop", handleWindowDrop, true);
    window.addEventListener("resize", syncPageEdgeStyle);
    return () => {
      window.removeEventListener("dragover", handleWindowDragOver);
      window.removeEventListener("drop", handleWindowDrop, true);
      window.removeEventListener("resize", syncPageEdgeStyle);
    };
  }, [dragState, outgoingDragSource, pageCount, activeShortcutPageIndex]);

  const resolveDropAtEvent = (
    e: React.DragEvent<HTMLElement>,
    fallbackTile?: { key: string }
  ): { key: string; position: DropPosition } | null => {
    const rects = getCurrentLayoutRects();
    if (hasValidRects(rects) && (e.clientX !== 0 || e.clientY !== 0)) {
      return resolveGridPointerDropTarget({
        clientX: e.clientX,
        clientY: e.clientY,
        items: draggableTiles,
        slotRects: rects
      });
    }

    if (dropTargetKeyRef.current && dropPositionRef.current) {
      return { key: dropTargetKeyRef.current, position: dropPositionRef.current };
    }

    if (fallbackTile) {
      return {
        key: fallbackTile.key,
        position: getDropPosition(e.clientX, e.currentTarget.getBoundingClientRect())
      };
    }

    return null;
  };

  const commitDrop = (resolvedTarget: { key: string; position: DropPosition } | null) => {
    if (!dragState && !outgoingDragSource) {
      clearDragSession();
      return;
    }

    if (resolvedTarget && resolvedTarget.position === "center" && resolvedTarget.key !== activeDraggedKey) {
      const targetId = getTileIdFromKey(resolvedTarget.key);
      const targetTile = tabState.tiles[targetId];
      const targetPos = getTilePagePosition(tabState, targetId);
      if (targetTile && targetPos) {
        if (outgoingDragSource) {
          const action = createDropAction(outgoingDragSource, {
            kind: "top-level-tile",
            tileKind: targetTile.kind,
            tileId: targetId,
            pageId: targetPos.pageId,
            index: targetPos.index,
            zone: "center"
          });
          if (action.type !== "CANCEL") {
            dispatchDropAction(action);
          }
          onClearOutgoingDrag();
        } else if (dragState) {
          const sourceId = getTileIdFromKey(dragState.sourceKey);
          const sourceTileKind = tabState.tiles[sourceId]?.kind;
          if (sourceTileKind === "shortcut" || sourceTileKind === "folder") {
            const action = createDropAction(
              {
                kind: "top-level",
                tileKind: sourceTileKind,
                tileId: sourceId,
                pageId: dragState.sourcePageId,
                index: dragState.sourcePageTileIndex
              },
              {
                kind: "top-level-tile",
                tileKind: targetTile.kind,
                tileId: targetId,
                pageId: targetPos.pageId,
                index: targetPos.index,
                zone: "center"
              }
            );
            if (action.type !== "CANCEL") {
              dispatchDropAction(action);
            }
          }
        }
      } else if (outgoingDragSource) {
        onClearOutgoingDrag();
      }
      clearDragSession();
      return;
    }

    let finalState = previewStateRef.current;
    if (resolvedTarget && resolvedTarget.key !== activeDraggedKey && resolvedTarget.position !== "center") {
      const next = computeNextPreviewState(finalState ?? tabState, {
        kind: "slot",
        key: resolvedTarget.key,
        position: resolvedTarget.position
      });
      if (next) {
        finalState = next;
      }
    } else if (!resolvedTarget && finalState) {
      const next = computeNextPreviewState(finalState, { kind: "page-end" });
      if (next) {
        finalState = next;
      }
    }

    if (finalState && activeDraggedId) {
      const finalPos = getTilePagePosition(finalState, activeDraggedId);
      if (finalPos) {
        if (outgoingDragSource?.kind === "folder-child") {
          dispatchDropAction({
            type: "PROMOTE",
            tileId: outgoingDragSource.shortcutId,
            fromFolderId: outgoingDragSource.folderId,
            toPageId: finalPos.pageId,
            toIndex: finalPos.index
          });
        } else if (dragState) {
          const sourceId = getTileIdFromKey(dragState.sourceKey);
          if (finalPos.pageId === dragState.sourcePageId) {
            if (finalPos.index !== dragState.sourcePageTileIndex) {
              dispatchDropAction({
                type: "REORDER",
                tileId: sourceId,
                targetPageId: finalPos.pageId,
                toIndex: finalPos.index
              });
            }
          } else {
            dispatchDropAction({
              type: "CROSS_PAGE",
              tileId: sourceId,
              fromPageId: dragState.sourcePageId,
              toPageId: finalPos.pageId,
              toIndex: finalPos.index
            });
          }
        }
      }
    } else if (outgoingDragSource) {
      const targetPosition = getVisualPageEndPosition(tabState, activeShortcutPageIndex, pageCapacity);
      const action = createDropAction(outgoingDragSource, {
        kind: "page-surface",
        pageId: targetPosition.pageId,
        index: targetPosition.index
      });
      if (action.type !== "CANCEL") {
        dispatchDropAction(action);
      }
    } else if (dragState && !resolvedTarget) {
      const sourceId = getTileIdFromKey(dragState.sourceKey);
      const sourceTile = tabState.tiles[sourceId];
      const targetPosition = getVisualPageEndPosition(tabState, activeShortcutPageIndex, pageCapacity);
      if (sourceTile?.kind === "shortcut" || sourceTile?.kind === "folder") {
        const toIndex =
          dragState.sourcePageId === targetPosition.pageId && dragState.sourcePageTileIndex < targetPosition.index
            ? Math.max(0, targetPosition.index - 1)
            : targetPosition.index;
        const action = createDropAction(
          {
            kind: "top-level",
            tileKind: sourceTile.kind,
            tileId: sourceId,
            pageId: dragState.sourcePageId,
            index: dragState.sourcePageTileIndex
          },
          {
            kind: "page-surface",
            pageId: targetPosition.pageId,
            index: toIndex
          }
        );
        if (action.type !== "CANCEL") {
          dispatchDropAction(action);
        }
      }
    }

    if (outgoingDragSource) {
      onClearOutgoingDrag();
    }
    clearDragSession();
  };

  const handleDrop = (e: React.DragEvent<HTMLElement>, targetKey: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (dropHandledRef.current) return;
    dropHandledRef.current = true;

    const resolvedTarget = resolveDropAtEvent(e, { key: targetKey });
    commitDrop(resolvedTarget);
  };

  const handleDragEnd = () => {
    dropHandledRef.current = false;
    clearDragSession();
  };

  const sourceIsShortcut =
    dragState
      ? tabState.tiles[getTileIdFromKey(dragState.sourceKey)]?.kind === "shortcut"
      : outgoingDragSource?.kind === "folder-child";
  const overTile = dropTargetKey ? draggableTileByKey.get(dropTargetKey)?.tile : null;
  const isCombinePreview =
    sourceIsShortcut &&
    dropTargetKey !== null &&
    dropPosition === "center" &&
    dropTargetKey !== activeDraggedKey &&
    overTile?.type === "shortcut";

  const onTileDragStart = (e: React.DragEvent<HTMLElement>, tileKey: string, index: number) => {
    handleDragStart(e, tileKey, index);
  };

  const onTileDragOver = (e: React.DragEvent<HTMLElement>, tileKey: string) => {
    e.preventDefault();
    if (!dragState && !outgoingDragSource) return;
    handlePageEdgePointer(e.clientX, e.clientY);
    updateDropTargetAtPoint(e.clientX, e.clientY, {
      key: tileKey,
      rect: e.currentTarget.getBoundingClientRect()
    });
  };

  const onTileDragLeave = () => {};

  const onTileDrop = (e: React.DragEvent<HTMLElement>, tileKey: string) => {
    handleDrop(e, tileKey);
  };

  const onTileDragEnd = () => {
    handleDragEnd();
  };

  const onGridDragEnter = (e: React.DragEvent<HTMLElement>) => {
    if (outgoingDragSource) {
      e.preventDefault();
    }
  };

  const onGridDragOver = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    if (!dragState && !outgoingDragSource) return;
    if (e.target instanceof HTMLElement && e.target.closest(".quick-link")) {
      return;
    }
    handlePageEdgePointer(e.clientX, e.clientY);
    updateDropTargetAtPoint(e.clientX, e.clientY);
  };

  const onGridDrop = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    if (!isDropInsideGridElement(e)) {
      cancelDragOutsideGrid();
      return;
    }
    if (dropHandledRef.current) return;
    dropHandledRef.current = true;

    const resolvedTarget = resolveDropAtEvent(e);
    commitDrop(resolvedTarget);
  };

  return {
    dragState,
    dragOverlay,
    dropTargetKey,
    confirmedZone: dropPosition,
    dropPosition,
    isCombinePreview,
    activeDraggedKey,
    isInPreviewGrid: previewState !== null,
    renderedItems,
    activePageEdge,
    pageEdgeStyle,
    onTileDragStart,
    onTileDragOver,
    onTileDragLeave,
    onTileDrop,
    onTileDragEnd,
    onGridDragEnter,
    onGridDragOver,
    onGridDrop,
    getTileShift: () => emptyShift
  };
}

function hasValidRects(rects: Record<string, DOMRect>) {
  return Object.values(rects).some((rect) => rect.width > 0 && rect.height > 0);
}
