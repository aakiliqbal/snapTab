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

if (!globalThis.ResizeObserver) {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}

describe("ShortcutGrid drag-outside cleanup", () => {
  let root: ReturnType<typeof createRoot> | undefined;
  let container: HTMLDivElement | undefined;

  afterEach(() => {
    vi.useRealTimers();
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
        onDeleteFolder={vi.fn()}
        onEditShortcut={vi.fn()}
        onReleaseFolder={vi.fn()}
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

  it("opens delete confirmation popup and routes release, delete, and Escape actions", () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    const onDeleteFolder = vi.fn();
    const onReleaseFolder = vi.fn();
    const github = {
      kind: "shortcut" as const,
      id: "github",
      title: "GitHub",
      url: "https://github.com",
      icon: { type: "fallback" as const, label: "GH", background: "#111827" }
    };
    const docs = {
      kind: "shortcut" as const,
      id: "docs",
      title: "Docs",
      url: "https://docs.google.com",
      icon: { type: "fallback" as const, label: "DC", background: "#2563eb" }
    };
    const folder = {
      kind: "folder" as const,
      id: "folder-1",
      title: "Work",
      icon: { type: "fallback" as const, label: "WK", background: "#64748b" },
      childIds: ["github", "docs"],
      shortcuts: [github, docs]
    };
    const state: TabState = {
      ...defaultTabState,
      tiles: {
        github,
        docs,
        "folder-1": { kind: "folder", id: "folder-1", title: "Work", icon: folder.icon, childIds: ["github", "docs"] }
      }
    };

    const host = mount(
      <FolderPanel
        activeFolder={folder}
        activeShortcutPageIndex={0}
        dispatchDropAction={vi.fn()}
        onClose={onClose}
        onDeleteFolder={onDeleteFolder}
        onEditShortcut={vi.fn()}
        onReleaseFolder={onReleaseFolder}
        onRenameFolder={vi.fn()}
        onStartOutgoingDrag={vi.fn()}
        tabState={state}
      />
    );

    expect(host.querySelector('[aria-label="Close folder"]')?.textContent).toBe("");
    const deleteTrigger = host.querySelector<HTMLButtonElement>('[aria-label="Delete folder"]');
    expect(deleteTrigger).not.toBeNull();

    // Open confirm popup and dismiss with Escape without closing folder
    act(() => {
      deleteTrigger?.click();
    });
    expect(document.body.querySelector('[role="alertdialog"]')).not.toBeNull();
    const escapeEvent = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    let bubbleReached = false;
    window.addEventListener("keydown", () => {
      bubbleReached = true;
    }, { once: true });
    act(() => {
      window.dispatchEvent(escapeEvent);
      vi.advanceTimersByTime(250);
    });
    expect(bubbleReached).toBe(false);
    expect(onClose).not.toHaveBeenCalled();

    // Reopen and choose "Move shortcuts to main page"
    act(() => {
      deleteTrigger?.click();
    });
    const releaseBtn = Array.from(document.body.querySelectorAll<HTMLButtonElement>(".folder-confirm-btn")).find((btn) =>
      btn.textContent?.includes("Move shortcuts to main page")
    );
    act(() => {
      releaseBtn?.click();
    });
    expect(onReleaseFolder).toHaveBeenCalledWith("folder-1");
    expect(onDeleteFolder).not.toHaveBeenCalled();

    // Reopen and choose "Delete folder & 2 shortcuts"
    act(() => {
      deleteTrigger?.click();
    });
    const deleteAllBtn = Array.from(document.body.querySelectorAll<HTMLButtonElement>(".folder-confirm-btn")).find((btn) =>
      btn.textContent?.includes("Delete folder & 2 shortcuts")
    );
    act(() => {
      deleteAllBtn?.click();
    });
    expect(onDeleteFolder).toHaveBeenCalledWith("folder-1");
  });

  it("places an outgoing folder shortcut between two parent shortcuts without oscillating or jumping to page end", () => {
    const gridRef = { current: null as HTMLElement | null };
    const dispatchDropAction = vi.fn();
    const onClearOutgoingDrag = vi.fn();
    const mkShortcut = (id: string, title: string) => ({
      kind: "shortcut" as const,
      id,
      title,
      url: `https://${id}.example.com`,
      icon: { type: "fallback" as const, label: title.slice(0, 2).toUpperCase(), background: "#111827" }
    });

    const docs = mkShortcut("docs", "Docs");
    const mail = mkShortcut("mail", "Mail");
    const github = mkShortcut("github", "GitHub");
    const notion = mkShortcut("notion", "Notion");
    const reddit = mkShortcut("reddit", "Reddit");
    const folderRecord = {
      kind: "folder" as const,
      id: "work-folder",
      title: "Work",
      icon: { type: "fallback" as const, label: "WK", background: "#64748b" },
      childIds: ["notion", "reddit"]
    };

    const state: TabState = {
      ...defaultTabState,
      tiles: {
        docs,
        mail,
        github,
        notion,
        reddit,
        "work-folder": folderRecord
      },
      pages: [{ id: "page-1", tileIds: ["docs", "mail", "github", "work-folder"] }]
    };

    const visibleItems: ShortcutPageItem[] = [
      { key: "shortcut:docs", type: "shortcut", shortcut: docs },
      { key: "shortcut:mail", type: "shortcut", shortcut: mail },
      { key: "shortcut:github", type: "shortcut", shortcut: github },
      {
        key: "folder:work-folder",
        type: "folder",
        folder: { ...folderRecord, shortcuts: [notion, reddit] }
      }
    ];

    const host = mount(
      <ShortcutGrid
        activeShortcutPageIndex={0}
        dragOverlayStyle={{}}
        dispatchDropAction={dispatchDropAction}
        gridRef={gridRef}
        outgoingDragSource={{
          kind: "folder-child",
          shortcutId: "notion",
          folderId: "work-folder",
          pageId: "page-1",
          index: 0,
          initialPosition: { x: 240, y: 140 }
        }}
        onClearOutgoingDrag={onClearOutgoingDrag}
        onEditShortcut={vi.fn()}
        onSetActiveFolderId={vi.fn()}
        onSetActiveShortcutPage={vi.fn()}
        openInNewTab={true}
        pageCapacity={12}
        pageCount={1}
        showLabels={true}
        showPageDots={true}
        tabState={state}
        visibleShortcutPageItems={visibleItems}
      />
    );

    const makeRect = (left: number, top: number, width = 100, height = 100) =>
      ({
        left,
        top,
        right: left + width,
        bottom: top + height,
        width,
        height,
        x: left,
        y: top,
        toJSON: () => ({})
      }) as DOMRect;

    const stage = host.querySelector<HTMLElement>(".shortcut-grid-stage")!;
    const docsEl = host.querySelector<HTMLElement>('[data-tile-key="shortcut:docs"]')!;
    const mailEl = host.querySelector<HTMLElement>('[data-tile-key="shortcut:mail"]')!;
    const githubEl = host.querySelector<HTMLElement>('[data-tile-key="shortcut:github"]')!;
    const folderEl = host.querySelector<HTMLElement>('[data-tile-key="folder:work-folder"]')!;

    stage.getBoundingClientRect = () => makeRect(80, 80, 620, 300);
    docsEl.getBoundingClientRect = () => makeRect(100, 100, 100, 100);
    mailEl.getBoundingClientRect = () => makeRect(230, 100, 100, 100);
    githubEl.getBoundingClientRect = () => makeRect(360, 100, 100, 100);
    folderEl.getBoundingClientRect = () => makeRect(490, 100, 100, 100);

    // Re-render to ensure initial rects are captured with mocked bounding boxes
    act(() => {
      root?.render(
        <ShortcutGrid
          activeShortcutPageIndex={0}
          dragOverlayStyle={{}}
          dispatchDropAction={dispatchDropAction}
          gridRef={gridRef}
          outgoingDragSource={{
            kind: "folder-child",
            shortcutId: "notion",
            folderId: "work-folder",
            pageId: "page-1",
            index: 0,
            initialPosition: { x: 240, y: 140 }
          }}
          onClearOutgoingDrag={onClearOutgoingDrag}
          onEditShortcut={vi.fn()}
          onSetActiveFolderId={vi.fn()}
          onSetActiveShortcutPage={vi.fn()}
          openInNewTab={true}
          pageCapacity={12}
          pageCount={1}
          showLabels={true}
          showPageDots={true}
          tabState={state}
          visibleShortcutPageItems={visibleItems}
        />
      );
    });

    vi.useFakeTimers();

    // Hover on the leading edge of Mail (index 1); after 200ms Notion enters the live grid
    // as a placeholder between Docs and Mail and dissolves the 2-item source folder.
    act(() => {
      mailEl.dispatchEvent(createDragEvent("dragover", 240, 140));
    });
    expect(mailEl.classList.contains("drop-leading")).toBe(true);

    act(() => {
      vi.advanceTimersByTime(220);
    });

    const previewKeys = Array.from(host.querySelectorAll<HTMLElement>(".quick-link")).map((el) =>
      el.getAttribute("data-tile-key")
    );
    expect(previewKeys).toEqual([
      "shortcut:docs",
      "shortcut:notion",
      "shortcut:mail",
      "shortcut:github",
      "shortcut:reddit"
    ]);
    const notionPlaceholder = host.querySelector<HTMLElement>('[data-tile-key="shortcut:notion"]')!;
    expect(notionPlaceholder.classList.contains("dragging-placeholder")).toBe(true);

    // Update mocked layout rects for the new preview slots and verify subsequent dragover
    // over the placeholder slot stays stable instead of oscillating or jumping to page end.
    notionPlaceholder.getBoundingClientRect = () => makeRect(230, 100, 100, 100);
    mailEl.getBoundingClientRect = () => makeRect(360, 100, 100, 100);
    githubEl.getBoundingClientRect = () => makeRect(490, 100, 100, 100);
    const redditEl = host.querySelector<HTMLElement>('[data-tile-key="shortcut:reddit"]')!;
    redditEl.getBoundingClientRect = () => makeRect(620, 100, 100, 100);

    act(() => {
      stage.dispatchEvent(createDragEvent("dragover", 240, 140));
      vi.advanceTimersByTime(220);
    });

    const stableKeys = Array.from(host.querySelectorAll<HTMLElement>(".quick-link")).map((el) =>
      el.getAttribute("data-tile-key")
    );
    expect(stableKeys).toEqual([
      "shortcut:docs",
      "shortcut:notion",
      "shortcut:mail",
      "shortcut:github",
      "shortcut:reddit"
    ]);

    // Dropping on the grid stage at that slot promotes Notion to index 1 (between Docs and Mail).
    const origElementsFromPoint = document.elementsFromPoint;
    document.elementsFromPoint = () => [stage];
    try {
      act(() => {
        stage.dispatchEvent(createDragEvent("drop", 220, 140));
      });
    } finally {
      document.elementsFromPoint = origElementsFromPoint;
    }

    expect(dispatchDropAction).toHaveBeenCalledWith({
      type: "PROMOTE",
      tileId: "notion",
      fromFolderId: "work-folder",
      toPageId: "page-1",
      toIndex: 1
    });
  });

  it("keeps the dragged tile DOM node mounted on dragstart in multi-page carousel mode", async () => {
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
      pageAnimation: "slide" as const,
      pageCapacity: 1,
      pageCount: 2,
      pageDirection: 1 as const,
      showLabels: true,
      showPageDots: true,
      tabState: state,
      topLevelTiles: [githubTile, docsTile]
    };

    const host = mount(
      <ShortcutGrid
        {...props}
        activeShortcutPageIndex={0}
        visibleShortcutPageItems={[githubTile] as ShortcutPageItem[]}
      />
    );

    const stage = host.querySelector<HTMLElement>(".shortcut-grid-stage");
    expect(stage?.classList.contains("is-scrubbable")).toBe(true);

    const tileBefore = host.querySelector<HTMLElement>('[data-scrub-page="0"] [data-tile-key="shortcut:github"]');
    expect(tileBefore).not.toBeNull();

    act(() => {
      tileBefore?.dispatchEvent(createDragEvent("dragstart", 60, 60));
    });

    // Must be the EXACT same DOM element instance so the browser does not cancel native drag,
    // and page scrubbing is paused while dragging.
    const tileAfter = host.querySelector<HTMLElement>('[data-scrub-page="0"] [data-tile-key="shortcut:github"]');
    expect(tileAfter).toBe(tileBefore);
    expect(stage?.classList.contains("is-scrubbable")).toBe(false);
    expect(document.body.querySelector(".drag-overlay-tile")).not.toBeNull();

    // Switching pages during drag keeps the carousel transition animated (not snapped to "none")
    // while keeping the drag source face visible so native drag is never aborted.
    act(() => {
      root?.render(
        <ShortcutGrid
          {...props}
          activeShortcutPageIndex={1}
          visibleShortcutPageItems={[docsTile] as ShortcutPageItem[]}
        />
      );
    });

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 60));
    });

    const sourceFace = host.querySelector<HTMLElement>('[data-scrub-page="0"]');
    const targetFace = host.querySelector<HTMLElement>('[data-scrub-page="1"]');
    expect(sourceFace?.getAttribute("data-drag-source-layer")).toBe("true");
    expect(sourceFace?.style.visibility).toBe("visible");
    expect(sourceFace?.style.pointerEvents).toBe("none");
    expect(sourceFace?.querySelector('[data-tile-key="shortcut:github"]')).toBe(tileBefore);
    expect(targetFace?.style.pointerEvents).toBe("auto");
    expect(targetFace?.style.transform).not.toBe("none");
    expect(targetFace?.style.transform).not.toBe("translate3d(100%, 0px, 0px)");
  });

  it("cancels an active 1-page preview immediately when dragging starts", async () => {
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
    const state: TabState = {
      ...defaultTabState,
      tiles: { github: githubTile.shortcut },
      pages: [{ id: "page-1", tileIds: ["github"] }]
    };
    const props = {
      activeShortcutPageIndex: 0,
      dragOverlayStyle: {},
      dispatchDropAction: vi.fn(),
      gridRef,
      outgoingDragSource: null,
      onClearOutgoingDrag: vi.fn(),
      onEditShortcut: vi.fn(),
      onSetActiveFolderId: vi.fn(),
      onSetActiveShortcutPage: vi.fn(),
      openInNewTab: true,
      pageAnimation: "slide" as const,
      pageCapacity: 4,
      pageCount: 1,
      showLabels: true,
      showPageDots: true,
      tabState: state,
      topLevelTiles: [githubTile],
      visibleShortcutPageItems: [githubTile] as ShortcutPageItem[]
    };

    const host = mount(<ShortcutGrid {...props} previewAnimationNonce={0} />);

    // Trigger 1-page preview
    act(() => {
      root?.render(<ShortcutGrid {...props} previewAnimationNonce={1} />);
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 40));
    });
    const tile = host.querySelector<HTMLElement>('[data-tile-key="shortcut:github"]');
    expect(tile).not.toBeNull();

    // Starting a drag cancels the preview and snaps the page back cleanly.
    act(() => {
      tile?.dispatchEvent(createDragEvent("dragstart", 60, 60));
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    expect(host.querySelector("[data-scrub-page]")).toBeNull();
  });
});
