// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultWidgetVisualSettings } from "../../../../src/domain/canvas";
import { defaultTabState } from "../../../../src/domain/tabState";
import { SettingsDrawer } from "../../../../src/ui/settings/SettingsDrawer";
import { IconStudio } from "../../../../src/ui/shortcut-editor/IconStudio";
import { ShortcutForm } from "../../../../src/ui/shortcut-editor/ShortcutForm";
import { WidgetFrame } from "../../../../src/ui/widgets/WidgetFrame";
import { DeclarativeWidgetRenderer } from "../../../../src/ui/widgets/declarative/DeclarativeWidgetRenderer";
import { FolderPanel } from "../../../../src/ui/widgets/shortcut-grid/FolderPanel";
import { ShortcutGrid } from "../../../../src/ui/widgets/shortcut-grid/ShortcutGrid";
import { ShortcutGridWidgetContextMenu } from "../../../../src/ui/widgets/shortcut-grid/ShortcutGridWidgetContextMenu";
import { emptyShortcutDraft } from "../../../../src/domain/drafts";
import { useTabStore } from "../../../../src/stores/useTabStore";

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

if (!globalThis.ResizeObserver) {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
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

describe("UI consistency and navigation additions", () => {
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

  it("renders an accessible Options button on WidgetFrame in edit mode", () => {
    const onConfigureWidget = vi.fn();
    const host = mount(
      <WidgetFrame
        editMode={true}
        enabled={true}
        label="Weather Widget"
        metrics={{ columns: 24, rows: 14, cellWidth: 56, cellHeight: 56 }}
        onConfigureWidget={onConfigureWidget}
        onMove={vi.fn()}
        onResize={vi.fn()}
        placement={{ x: 1, y: 1, width: 6, height: 4, zIndex: 2 }}
        widgetId="weather"
      >
        <div>Weather</div>
      </WidgetFrame>
    );

    const configureButton = host.querySelector<HTMLButtonElement>('button[aria-label="Configure Weather Widget"]');
    expect(configureButton).not.toBeNull();
    act(() => configureButton?.click());
    expect(onConfigureWidget).toHaveBeenCalledWith("weather", expect.objectContaining({ x: expect.any(Number), y: expect.any(Number) }));
  });

  it("renders quick section jump navigation inside SettingsDrawer", () => {
    const close = vi.fn();
    const host = mount(
      <SettingsDrawer
        activeCanvasPageId="canvas-page-1"
        activeThemeId="dark"
        changePerformanceMode={vi.fn()}
        performanceMode="balanced"
        backupMessage={null}
        canvas={defaultTabState.canvas}
        changeTheme={vi.fn()}
        changeWallpaperSetting={vi.fn()}
        changeWidgetColor={vi.fn()}
        changeWidgetOpacity={vi.fn()}
        close={close}
        dynamicPalette={null}
        dynamicWidgetColor={false}
        exportBackup={vi.fn()}
        importBackup={vi.fn()}
        removeCanvasPage={vi.fn()}
        resetWallpaper={vi.fn()}
        setActiveCanvasPageId={vi.fn()}
        setCanvasHomePage={vi.fn()}
        setCanvasPageAnimation={vi.fn()}
        setCanvasShowPageDots={vi.fn()}
        setShortcutShowPageDots={vi.fn()}
        setLiveWallpaper={vi.fn()}
        setWallpaperFromUrl={vi.fn()}
        toggleDynamicWidgetColor={vi.fn()}
        updateLiveWallpaperConfig={vi.fn()}
        uploadWallpaper={vi.fn()}
        wallpaper={defaultTabState.wallpaper}
        wallpaperMessage={null}
        widgetColor="#0f172a"
        widgetOpacity={100}
      />
    );

    const navButtons = Array.from(host.querySelectorAll<HTMLButtonElement>(".settings-drawer-nav button")).map((button) => button.textContent);
    expect(navButtons).toEqual(["Wallpaper", "Pages", "Theme", "Widgets", "Performance", "Backup"]);
    expect(host.querySelector("#settings-section-backup")).not.toBeNull();

    const closeButton = host.querySelector<HTMLButtonElement>('button[aria-label="Close settings"]');
    act(() => closeButton?.click());
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("renders a progress track in declarative clock percentageComplete mode", () => {
    const host = mount(
      <DeclarativeWidgetRenderer
        manifest={{
          schemaVersion: 1,
          id: "dateTime",
          name: "Date & Time",
          description: "Clock",
          version: "1.0.0",
          author: "SnapTab",
          category: "time",
          runtime: "declarative",
          placement: { defaultSize: { width: 7, height: 3 }, minSize: { width: 3, height: 2 }, resizeAxis: "both" },
          visualDefaults: defaultWidgetVisualSettings,
          permissions: {},
          settingsSchema: [],
          entry: {
            inlineTemplate: {
              schemaVersion: 1,
              sources: [{ type: "clock", id: "clock" }],
              root: { type: "progress", valuePath: "clock.dayProgress", max: 100, label: "Day complete" }
            }
          }
        }}
        settings={{ clockMode: "percentageComplete", visual: defaultWidgetVisualSettings }}
      />
    );

    expect(host.querySelector(".date-time-progress-track")).not.toBeNull();
    expect(host.querySelector(".date-time-progress-fill")).not.toBeNull();
  });

  it("renders prev/next page buttons alongside page dots in ShortcutGrid when pageCount > 1", () => {
    const setActivePage = vi.fn();
    const gridRef = { current: null };
    const host = mount(
      <ShortcutGrid
        activeShortcutPageIndex={0}
        dispatchDropAction={vi.fn()}
        dragOverlayStyle={{}}
        gridRef={gridRef}
        onClearOutgoingDrag={vi.fn()}
        onEditShortcut={vi.fn()}
        onSetActiveFolderId={vi.fn()}
        onSetActiveShortcutPage={setActivePage}
        openInNewTab={true}
        outgoingDragSource={null}
        pageCapacity={12}
        pageCount={3}
        showLabels={true}
        showPageDots={true}
        tabState={defaultTabState}
        visibleShortcutPageItems={[]}
      />
    );

    const prevButton = host.querySelector<HTMLButtonElement>('button[aria-label="Previous shortcut page"]');
    const nextButton = host.querySelector<HTMLButtonElement>('button[aria-label="Next shortcut page"]');
    const dots = host.querySelectorAll(".shortcut-page-dots button");

    expect(prevButton).not.toBeNull();
    expect(nextButton).not.toBeNull();
    expect(dots).toHaveLength(3);

    act(() => nextButton?.click());
    expect(setActivePage).toHaveBeenCalledTimes(1);
  });

  it("exposes Android launcher pageAnimation options and triggers live preview on the real shortcut grid", () => {
    const changeSetting = vi.fn();
    const previewAnimation = vi.fn();
    const host = mount(
      <ShortcutGridWidgetContextMenu
        changeShortcutGridWidgetSetting={changeSetting}
        onPreviewPageAnimation={previewAnimation}
        setEnabled={vi.fn()}
        shortcutGridWidget={defaultTabState.canvas.widgets.shortcutGrid}
      />
    );

    const select = host.querySelector<HTMLSelectElement>("select");
    expect(select).not.toBeNull();
    const options = Array.from(select?.options ?? []).map((option) => option.value);
    expect(options).toEqual([
      "slide",
      "cube",
      "cylinder",
      "revolvingDoor",
      "flip",
      "flipVertical",
      "tablet",
      "depth",
      "stack",
      "zoom",
      "zoomFade",
      "inAndOut",
      "glass",
      "wipe",
      "throw",
      "accordion",
      "wheel",
      "fade",
      "none"
    ]);

    act(() => {
      if (select) {
        select.value = "cube";
        select.dispatchEvent(new Event("change", { bubbles: true }));
      }
    });
    expect(changeSetting).toHaveBeenCalledWith("pageAnimation", "cube");
    expect(previewAnimation).toHaveBeenCalledTimes(1);

    // Mini colored-dots preview card should be removed in favor of previewing on the real shortcuts.
    expect(host.querySelector(".shortcut-anim-preview-card")).toBeNull();
    const previewButton = Array.from(host.querySelectorAll("button")).find(
      (btn) => btn.textContent?.trim() === "Preview"
    );
    expect(previewButton).not.toBeNull();
    act(() => {
      previewButton?.click();
    });
    expect(previewAnimation).toHaveBeenCalledTimes(2);
  });

  it("renders IconStudio with the active theme tokens and FolderPanel with Shortcut Grid translucency", () => {
    act(() => {
      useTabStore.getState().setTheme("cyberpunk");
    });

    const folder = {
      kind: "folder" as const,
      id: "folder-1",
      title: "Work",
      icon: { type: "fallback" as const, label: "W", background: "#334155" },
      childIds: [],
      shortcuts: []
    };
    const customTabState = {
      ...defaultTabState,
      themeId: "cyberpunk" as const,
      canvas: {
        ...defaultTabState.canvas,
        widgets: {
          ...defaultTabState.canvas.widgets,
          shortcutGrid: {
            ...defaultTabState.canvas.widgets.shortcutGrid,
            settings: {
              ...defaultTabState.canvas.widgets.shortcutGrid.settings,
              visual: {
                ...defaultTabState.canvas.widgets.shortcutGrid.settings.visual,
                backgroundOpacity: 62
              }
            }
          }
        }
      }
    };

    const host = mount(
      <div>
        <IconStudio
          initialBackground="#0f172a"
          initialEditable={false}
          initialSource="https://example.com/icon.png"
          onApply={vi.fn()}
          onClose={vi.fn()}
        />
        <FolderPanel
          activeFolder={folder}
          activeShortcutPageIndex={0}
          dispatchDropAction={vi.fn()}
          onClose={vi.fn()}
          onEditShortcut={vi.fn()}
          onRenameFolder={vi.fn()}
          onStartOutgoingDrag={vi.fn()}
          originRect={{ left: 100, top: 120, width: 80, height: 80 }}
          tabState={customTabState}
        />
      </div>
    );

    const studioBackdrop = document.body.querySelector<HTMLElement>(".icon-studio-backdrop");
    expect(studioBackdrop?.getAttribute("data-theme")).toBe("cyberpunk");
    expect(studioBackdrop?.querySelector(".icon-studio-workspace .icon-studio-stage")).not.toBeNull();
    expect(studioBackdrop?.querySelector(".icon-studio-workspace .icon-studio-previews")).not.toBeNull();

    const folderPanel = host.querySelector<HTMLElement>(".folder-panel");
    expect(folderPanel?.style.getPropertyValue("--widget-bg-opacity")).toBe("0.62");

    act(() => {
      useTabStore.getState().setTheme("dark");
    });
  });

  it("renders perspective stage when ShortcutGrid uses cube animation and icon mode badge in ShortcutForm", () => {
    const gridRef = { current: null };
    const host = mount(
      <div>
        <ShortcutGrid
          activeShortcutPageIndex={0}
          dispatchDropAction={vi.fn()}
          dragOverlayStyle={{}}
          gridRef={gridRef}
          onClearOutgoingDrag={vi.fn()}
          onEditShortcut={vi.fn()}
          onSetActiveFolderId={vi.fn()}
          onSetActiveShortcutPage={vi.fn()}
          openInNewTab={true}
          outgoingDragSource={null}
          pageAnimation="cube"
          pageCapacity={12}
          pageCount={2}
          showLabels={true}
          showPageDots={true}
          tabState={defaultTabState}
          visibleShortcutPageItems={[]}
        />
        <ShortcutForm
          draft={{ ...emptyShortcutDraft, title: "Docs", url: "https://docs.example.com" }}
          onCancel={vi.fn()}
          onChangeDraft={vi.fn()}
          onSave={vi.fn()}
        />
      </div>
    );

    expect(host.querySelector(".shortcut-grid-stage.is-perspective")).not.toBeNull();
    expect(host.querySelector(".icon-mode-pill")?.textContent).toBe("Initials");
    expect(host.querySelector(".recommended-icons")).toBeNull();
  });

  it("renders a true 3D cylinder ring with all pages mounted when pageAnimation is cylinder", () => {
    const gridRef = { current: null };
    const tiles = Object.values(defaultTabState.tiles).slice(0, 6).map((tile) =>
      tile.kind === "shortcut"
        ? { key: `shortcut:${tile.id}`, type: "shortcut" as const, shortcut: tile }
        : { key: `folder:${tile.id}`, type: "folder" as const, folder: { ...tile, shortcuts: [] } }
    );

    const host = mount(
      <ShortcutGrid
        activeShortcutPageIndex={0}
        dispatchDropAction={vi.fn()}
        dragOverlayStyle={{}}
        gridRef={gridRef}
        onClearOutgoingDrag={vi.fn()}
        onEditShortcut={vi.fn()}
        onSetActiveFolderId={vi.fn()}
        onSetActiveShortcutPage={vi.fn()}
        openInNewTab={true}
        outgoingDragSource={null}
        pageAnimation="cylinder"
        pageCapacity={3}
        pageCount={2}
        showLabels={true}
        showPageDots={true}
        tabState={defaultTabState}
        topLevelTiles={tiles}
        visibleShortcutPageItems={tiles.slice(0, 3)}
      />
    );

    expect(host.querySelector(".shortcut-grid-stage.is-cylinder")).not.toBeNull();
    expect(host.querySelectorAll(".quick-link-grid.is-cylinder-face")).toHaveLength(2);
  });
});
