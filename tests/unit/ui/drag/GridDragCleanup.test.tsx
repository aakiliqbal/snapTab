// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultTabState, type TabState } from "../../../../src/domain/tabState";
import { FolderPanel } from "../../../../src/ui/widgets/shortcut-grid/FolderPanel";
import { ShortcutGrid } from "../../../../src/ui/widgets/shortcut-grid/ShortcutGrid";
import type { ShortcutPageItem } from "../../../../src/ui/widgets/shortcut-grid/shortcutPageModel";

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

if (!document.elementsFromPoint) {
  document.elementsFromPoint = () => [];
}

if (!window.matchMedia) {
  window.matchMedia = () =>
    ({
      matches: false,
      media: "",
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false
    }) as MediaQueryList;
}

describe("ShortcutGrid drag-outside cleanup", () => {
  let root: ReturnType<typeof createRoot> | undefined;
  let container: HTMLDivElement | undefined;

  afterEach(() => {
    if (root) {
      act(() => root?.unmount());
    }
    container?.remove();
    root = undefined;
    container = undefined;
  });

  function mount(element: React.ReactNode) {
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    act(() => {
      root?.render(element);
    });
    return container;
  }

  function createDragEvent(type: string, clientX = 0, clientY = 0) {
    const event = new Event(type, { bubbles: true, cancelable: true }) as Event & {
      dataTransfer: { effectAllowed: string; dropEffect: string; setData: () => void; setDragImage: () => void };
      clientX: number;
      clientY: number;
    };
    event.dataTransfer = {
      effectAllowed: "move",
      dropEffect: "move",
      setData: vi.fn(),
      setDragImage: vi.fn()
    };
    event.clientX = clientX;
    event.clientY = clientY;
    return event;
  }

  it("clears the floating drag overlay when dropped outside the grid or released via dragend/mouseup", () => {
    const gridRef = { current: null as HTMLElement | null };
    const githubTile = {
      key: "shortcut:github",
      type: "shortcut" as const,
      shortcut: {
        kind: "shortcut" as const,
        id: "github",
        title: "GitHub",
        url: "https://github.com",
        icon: { type: "fallback" as const, label: "GH", background: "#111827" }
      }
    };
    const docsTile = {
      key: "shortcut:docs",
      type: "shortcut" as const,
      shortcut: {
        kind: "shortcut" as const,
        id: "docs",
        title: "Docs",
        url: "https://docs.google.com",
        icon: { type: "fallback" as const, label: "DC", background: "#2563eb" }
      }
    };
    const state: TabState = {
      ...defaultTabState,
      tiles: {
        github: githubTile.shortcut,
        docs: docsTile.shortcut
      },
      pages: [
        { id: "page-1", tileIds: ["github"] },
        { id: "page-2", tileIds: ["docs"] }
      ]
    };

    const props = {
      dragOverlayStyle: {},
      dispatchDropAction: vi.fn(),
      gridRef,
      outgoingDragSource: null,
      onClearOutgoingDrag: vi.fn(),
      onEditShortcut: vi.fn(),
      onSetActiveFolderId: vi.fn(),
      onSetActiveShortcutPage: vi.fn(),
      openInNewTab: true,
      pageCapacity: 12,
      pageCount: 2,
      showLabels: true,
      showPageDots: true,
      tabState: state
    };

    const host = mount(
      <ShortcutGrid
        {...props}
        activeShortcutPageIndex={0}
        visibleShortcutPageItems={[githubTile] as ShortcutPageItem[]}
      />
    );

    const tile = host.querySelector<HTMLElement>('[data-tile-key="shortcut:github"]');
    expect(tile).not.toBeNull();

    act(() => {
      tile?.dispatchEvent(createDragEvent("dragstart", 60, 60));
    });
    const overlay = document.body.querySelector<HTMLElement>(".drag-overlay-tile");
    expect(overlay).not.toBeNull();
    expect(overlay?.style.left).toBe("60px");
    expect(overlay?.style.top).toBe("60px");

    // Drag outside widget and switch page while dragging
    act(() => {
      root?.render(
        <ShortcutGrid
          {...props}
          activeShortcutPageIndex={1}
          visibleShortcutPageItems={[docsTile] as ShortcutPageItem[]}
        />
      );
    });
    expect(host.querySelector('[data-drag-source-layer="true"] [data-tile-key="shortcut:github"]')).toBe(tile);

    const dragOverOutside = createDragEvent("dragover", 1200, 900);
    act(() => {
      window.dispatchEvent(dragOverOutside);
    });
    expect(dragOverOutside.defaultPrevented).toBe(true);

    // Dropping outside grid cancels the drag overlay cleanly without leaving it stuck
    act(() => {
      window.dispatchEvent(createDragEvent("drop", 1200, 900));
    });
    expect(document.body.querySelector(".drag-overlay-tile")).toBeNull();
  });

  it("clears outgoing folder drag overlay cleanly on mouseup outside grid", () => {
    const onStartOutgoingDrag = vi.fn();
    const onClose = vi.fn();
    const github = {
      kind: "shortcut" as const,
      id: "github",
      title: "GitHub",
      url: "https://github.com",
      icon: { type: "fallback" as const, label: "GH", background: "#111827" }
    };
    const folder = {
      kind: "folder" as const,
      id: "folder-1",
      title: "Work",
      icon: { type: "fallback" as const, label: "WK", background: "#64748b" },
      childIds: ["github"],
      shortcuts: [github]
    };
    const state: TabState = {
      ...defaultTabState,
      tiles: {
        github,
        "folder-1": { kind: "folder", id: "folder-1", title: "Work", icon: folder.icon, childIds: ["github"] }
      }
    };

    const host = mount(
      <FolderPanel
        activeFolder={folder}
        activeShortcutPageIndex={0}
        dispatchDropAction={vi.fn()}
        onClose={onClose}
        onEditShortcut={vi.fn()}
        onRenameFolder={vi.fn()}
        onStartOutgoingDrag={onStartOutgoingDrag}
        tabState={state}
      />
    );

    const item = host.querySelector<HTMLElement>('[data-tile-key="github"]');
    const backdrop = host.querySelector<HTMLElement>(".folder-backdrop");

    act(() => {
      item?.dispatchEvent(createDragEvent("dragstart", 120, 120));
    });
    expect(document.body.querySelector(".drag-overlay-tile")).not.toBeNull();

    act(() => {
      backdrop?.dispatchEvent(createDragEvent("dragover", 20, 20));
    });
    expect(backdrop?.classList.contains("outgoing-closing")).toBe(true);
    expect(onStartOutgoingDrag).toHaveBeenCalledTimes(1);

    act(() => {
      window.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    });
    expect(document.body.querySelector(".drag-overlay-tile")).toBeNull();
  });
});
