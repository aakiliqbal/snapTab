import type { DropZone } from "../../domain/dropActions";
import type { DropPosition } from "./dragModel";

export type { DropPosition };

export type Point = {
  x: number;
  y: number;
};

export type Shift = {
  x: number;
  y: number;
};

export type PageEdgeDirection = "prev" | "next";

export type RectBounds = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};

export const emptyShift: Shift = { x: 0, y: 0 };

export function getPageEdgeDirection(clientX: number, viewportWidth: number, pageCount: number): PageEdgeDirection | null {
  if (pageCount <= 1 || viewportWidth <= 0) {
    return null;
  }

  const edgeWidth = Math.min(viewportWidth * 0.1, 130);
  if (clientX <= edgeWidth) {
    return "prev";
  }

  if (clientX >= viewportWidth - edgeWidth) {
    return "next";
  }

  return null;
}

export function getHorizontalGridPageEdgeDirection(
  clientX: number,
  clientY: number,
  rect: RectBounds | null | undefined,
  pageCount: number,
  edgeWidth: number
): PageEdgeDirection | null {
  if (pageCount <= 1 || !rect || clientY < rect.top || clientY > rect.bottom) {
    return null;
  }

  if (clientX >= rect.left - edgeWidth && clientX <= rect.left) {
    return "prev";
  }

  if (clientX >= rect.right && clientX <= rect.right + edgeWidth) {
    return "next";
  }

  return null;
}

export function getDropPosition(clientX: number, rect: DOMRect): DropPosition {
  if (rect.width <= 0) {
    return "center";
  }

  const relativeX = (clientX - rect.left) / rect.width;

  if (relativeX < 0.3) return "left";
  if (relativeX > 0.7) return "right";
  return "center";
}

export type GridSlotEntry = {
  key: string;
  index: number;
  rect: DOMRect;
};

export type GridPointerDropTarget = {
  key: string;
  position: DropPosition;
};

/**
 * Resolves a pointer coordinate against stationary (unshifted) grid slot rects so
 * visually shifting tiles out of the way never causes hit-test oscillation or
 * drops into gaps to fall back to the end of the page.
 */
export function resolveGridPointerDropTarget({
  clientX,
  clientY,
  items,
  slotRects,
  currentTargetKey = null,
  currentPosition = null,
  sourceKey = null
}: {
  clientX: number;
  clientY: number;
  items: ReadonlyArray<{ key: string }>;
  slotRects: Record<string, DOMRect>;
  currentTargetKey?: string | null;
  currentPosition?: DropPosition | null;
  sourceKey?: string | null;
}): GridPointerDropTarget | null {
  const entries: GridSlotEntry[] = [];
  for (let index = 0; index < items.length; index += 1) {
    const rect = slotRects[items[index].key];
    if (rect && rect.width > 0 && rect.height > 0) {
      entries.push({ key: items[index].key, index, rect });
    }
  }

  if (entries.length === 0) {
    return null;
  }

  const rows = groupGridEntriesIntoRows(entries);
  const row = findGridRowForY(rows, clientY);
  if (!row) {
    return null;
  }

  const openSlotIndex = getOpenSlotIndex(entries, currentTargetKey, currentPosition, sourceKey);

  for (const entry of row) {
    if (clientX >= entry.rect.left && clientX <= entry.rect.right) {
      if (sourceKey && entry.key === sourceKey) {
        return null;
      }

      if (
        entry.index === openSlotIndex &&
        currentTargetKey &&
        currentPosition &&
        currentPosition !== "center"
      ) {
        return { key: currentTargetKey, position: currentPosition };
      }

      return { key: entry.key, position: getDropPosition(clientX, entry.rect) };
    }
  }

  if (clientX < row[0].rect.left) {
    return sourceKey && row[0].key === sourceKey ? null : { key: row[0].key, position: "left" };
  }

  for (let index = 0; index < row.length - 1; index += 1) {
    const leftEntry = row[index];
    const rightEntry = row[index + 1];
    if (clientX > leftEntry.rect.right && clientX < rightEntry.rect.left) {
      if (currentTargetKey === leftEntry.key && currentPosition === "right") {
        return { key: leftEntry.key, position: "right" };
      }
      if (currentTargetKey === rightEntry.key && currentPosition === "left") {
        return { key: rightEntry.key, position: "left" };
      }

      const midpoint = (leftEntry.rect.right + rightEntry.rect.left) / 2;
      if (clientX < midpoint) {
        return sourceKey && leftEntry.key === sourceKey ? null : { key: leftEntry.key, position: "right" };
      }
      return sourceKey && rightEntry.key === sourceKey ? null : { key: rightEntry.key, position: "left" };
    }
  }

  const lastInRow = row[row.length - 1];
  if (lastInRow.index < entries.length - 1) {
    return sourceKey && lastInRow.key === sourceKey ? null : { key: lastInRow.key, position: "right" };
  }

  return null;
}

function groupGridEntriesIntoRows(entries: GridSlotEntry[]): GridSlotEntry[][] {
  const rows: GridSlotEntry[][] = [];
  for (const entry of entries) {
    const currentRow = rows[rows.length - 1];
    if (!currentRow) {
      rows.push([entry]);
      continue;
    }

    const rowAnchor = currentRow[0].rect;
    const sameRowThreshold = Math.min(rowAnchor.height, entry.rect.height) * 0.5;
    if (Math.abs(entry.rect.top - rowAnchor.top) <= sameRowThreshold) {
      currentRow.push(entry);
    } else {
      rows.push([entry]);
    }
  }
  return rows;
}

function findGridRowForY(rows: GridSlotEntry[][], clientY: number): GridSlotEntry[] | null {
  const lastRow = rows[rows.length - 1];
  const lastRowBottom = Math.max(...lastRow.map((entry) => entry.rect.bottom));
  if (clientY > lastRowBottom) {
    return null;
  }

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const rowTop = Math.min(...row.map((entry) => entry.rect.top));
    const rowBottom = Math.max(...row.map((entry) => entry.rect.bottom));

    if (clientY <= rowBottom) {
      return row;
    }

    const nextRow = rows[index + 1];
    if (nextRow) {
      const nextRowTop = Math.min(...nextRow.map((entry) => entry.rect.top));
      if (clientY < (rowBottom + nextRowTop) / 2) {
        return row;
      }
    }
  }

  return lastRow;
}

function getOpenSlotIndex(
  entries: GridSlotEntry[],
  currentTargetKey: string | null,
  currentPosition: DropPosition | null,
  sourceKey: string | null
): number {
  if (!currentTargetKey || !currentPosition || currentPosition === "center") {
    return -1;
  }

  const targetEntry = entries.find((entry) => entry.key === currentTargetKey);
  if (!targetEntry) {
    return -1;
  }

  if (!sourceKey) {
    return currentPosition === "right" ? targetEntry.index + 1 : targetEntry.index;
  }

  const sourceEntry = entries.find((entry) => entry.key === sourceKey);
  if (!sourceEntry) {
    return -1;
  }

  return computeDropIndex(sourceEntry.index, targetEntry.index, currentPosition);
}

export function computeDropIndex(sourceIndex: number, targetIndex: number, position: Exclude<DropPosition, "center">) {
  if (sourceIndex < targetIndex) {
    return position === "right" ? targetIndex : targetIndex - 1;
  }

  return position === "right" ? targetIndex + 1 : targetIndex;
}

export function getTileIdFromKey(key: string) {
  return key.includes(":") ? key.split(":").slice(1).join(":") : key;
}

export function toDropZone(position: DropPosition): DropZone {
  if (position === "left") {
    return "leading";
  }

  if (position === "right") {
    return "trailing";
  }

  return "center";
}

export function getShiftBetweenRects(from: DOMRect | undefined, to: DOMRect | undefined): Shift {
  if (!from || !to) {
    return emptyShift;
  }

  return {
    x: to.left - from.left,
    y: to.top - from.top
  };
}

export function captureTileRects(root: HTMLElement | null, selector = ".quick-link") {
  const rects: Record<string, DOMRect> = {};

  if (!root) {
    return rects;
  }

  const stageRect = root.getBoundingClientRect();

  root.querySelectorAll(selector).forEach((element) => {
    if (element.closest('[data-exiting="true"], [data-drag-source-layer="true"], [data-scrub-page][aria-hidden="true"]')) {
      return;
    }

    const key = element.getAttribute("data-tile-key");
    if (!key) {
      return;
    }

    const htmlElement = element as HTMLElement;
    const grid = htmlElement.closest<HTMLElement>(".quick-link-grid");
    // Use untransformed layout offsets inside animated carousel faces so mid-transition
    // slide/3D transforms never skew drag hit-testing rects.
    if (grid && htmlElement.offsetParent === grid && htmlElement.offsetWidth > 0 && htmlElement.offsetHeight > 0) {
      const left =
        stageRect.left + root.clientLeft + grid.offsetLeft + htmlElement.offsetLeft - grid.scrollLeft;
      const top =
        stageRect.top + root.clientTop + grid.offsetTop + htmlElement.offsetTop - grid.scrollTop;
      rects[key] =
        typeof DOMRect === "function"
          ? new DOMRect(left, top, htmlElement.offsetWidth, htmlElement.offsetHeight)
          : ({
              x: left,
              y: top,
              left,
              top,
              right: left + htmlElement.offsetWidth,
              bottom: top + htmlElement.offsetHeight,
              width: htmlElement.offsetWidth,
              height: htmlElement.offsetHeight,
              toJSON: () => ({})
            } as DOMRect);
      return;
    }

    rects[key] = element.getBoundingClientRect();
  });

  return rects;
}
