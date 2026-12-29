import type { RefObject, ReactNode } from "react";
import type {
  CanvasGrid,
  SearchWidgetSettings,
  ShortcutGridWidgetSettings,
  ShortcutPageAnimation,
  WidgetId,
  WidgetInstance,
  WidgetPlacement
} from "../../domain/canvas";
import { CORE_WIDGET_MANIFESTS } from "../../domain/coreWidgets";
import type { DropAction } from "../../domain/dropActions";
import type { ResolvedTopLevelTile } from "../../domain/tabOperations";
import {
  searchProviders,
  type InstalledWidgetRecord,
  type SearchProviderId,
  type SearchVerticalId,
  type Shortcut,
  type TabState
} from "../../domain/tabState";
import { getThemePreset } from "../../domain/themes";
import type { WidgetManifest, WidgetPlacementConstraints } from "../../domain/widgetContract";
import type { DragSource } from "../drag/dragModel";
import { DeclarativeWidgetRenderer } from "./declarative/DeclarativeWidgetRenderer";
import { SchemaSettingsForm } from "./SchemaSettingsForm";
import { WidgetVisualControls } from "./WidgetContextMenuControls";
import { createWidgetHostBridge } from "./sdk/hostBridge";
import { IFrameWidgetHost } from "./sdk/IFrameWidgetHost";
import { SearchWidget, SearchWidgetContextMenu } from "./search";
import { ShortcutGridWidget, ShortcutGridWidgetContextMenu } from "./shortcut-grid";
import { WidgetErrorBoundary } from "./WidgetErrorBoundary";

export type WidgetCanvasMetrics = CanvasGrid & {
  cellWidth: number;
  cellHeight: number;
};

export type CanvasWidgetController = {
  activeSearchProvider: { label: string };
  activeShortcutPage: number;
  changeSearchProvider: (providerId: SearchProviderId) => void;
  changeSearchWidgetSetting: <K extends keyof SearchWidgetSettings>(key: K, value: SearchWidgetSettings[K]) => void;
  changeShortcutGridWidgetSetting: <K extends keyof ShortcutGridWidgetSettings>(
    key: K,
    value: ShortcutGridWidgetSettings[K],
    grid?: WidgetCanvasMetrics
  ) => void;
  changeWidgetSetting: (widgetId: WidgetId, key: string, value: unknown) => void;
  changeWidgetSettings: (widgetId: WidgetId, patch: Record<string, unknown>) => void;
  dispatchDropAction: (action: DropAction) => void;
  gridRef: RefObject<HTMLElement | null>;
  hasOverlayOpen: boolean;
  openEditShortcutDialog: (shortcut: Shortcut, folderId?: string | null) => void;
  openWidgetStore?: () => void;
  resetWidget?: (widgetId: WidgetId, grid: CanvasGrid) => void;
  setActiveFolderId: (
    folderId: string | null,
    originRect?: { left: number; top: number; width: number; height: number } | null
  ) => void;
  setActiveShortcutPage: (pageIndex: number | ((current: number) => number)) => void;
  setWidgetEnabled: (widgetId: WidgetId, enabled: boolean, grid?: CanvasGrid) => void;
  topLevelTiles: ResolvedTopLevelTile[];
  uninstallWidget?: (widgetId: WidgetId) => void;
  updateWidgetPlacement: (widgetId: WidgetId, placement: WidgetPlacement, grid: CanvasGrid) => void;
  activeCanvasPageId: string;
  setActiveCanvasPageId: (pageId: string) => void;
  canvasAnimPreviewNonce?: number;
  shortcutAnimPreviewNonce?: number;
  previewCanvasPageAnimation?: () => void;
  previewShortcutPageAnimation?: () => void;
  previewFolderAnimation?: () => boolean;
  setCanvasPageAnimation: (animation: ShortcutPageAnimation) => void;
  setCanvasHomePage: (pageId: string) => void;
  setCanvasShowPageDots: (show: boolean) => void;
  addCanvasPage: (label?: string) => string;
  removeCanvasPage: (pageId: string) => void;
  moveWidgetToCanvasPage: (widgetId: WidgetId, targetPageId: string, grid: CanvasGrid, compact?: boolean) => void;
  compactCanvasPages: (preservePageId?: string) => void;
};

export type WidgetRenderContext = {
  canvasMetrics: WidgetCanvasMetrics;
  controller: CanvasWidgetController;
  isCanvasEditMode: boolean;
  onOpenSettings?: (widgetId: WidgetId) => void;
  outgoingDragSource: DragSource | null;
  query: string;
  setOutgoingDragSource: (source: DragSource | null) => void;
  setQuery: (query: string) => void;
  tabState: TabState;
};

export type WidgetContextMenuRenderContext = {
  canvasMetrics: WidgetCanvasMetrics;
  controller: CanvasWidgetController;
  setWidgetEnabled: (widgetId: WidgetId, enabled: boolean) => void;
  tabState: TabState;
};

export type RegisteredWidgetDefinition = {
  type: WidgetId;
  label: string;
  isCore: boolean;
  resizeAxis: "both" | "horizontal";
  fixedHeight?: number;
  constraints: WidgetPlacementConstraints;
  manifest: WidgetManifest;
  pendingSync?: boolean;
  render: (widget: WidgetInstance, context: WidgetRenderContext) => ReactNode;
  renderContextMenu: (widget: WidgetInstance, context: WidgetContextMenuRenderContext) => ReactNode;
};

const builtinDefinitions: Record<string, RegisteredWidgetDefinition> = {
  search: {
    type: "search",
    label: "Search Widget",
    isCore: true,
    resizeAxis: "horizontal",
    fixedHeight: 1,
    constraints: CORE_WIDGET_MANIFESTS.search.placement,
    manifest: CORE_WIDGET_MANIFESTS.search,
    render: (widget, { controller, query, setQuery }) => (
      <SearchWidget
        activeProvider={controller.activeSearchProvider}
        changeSearchVertical={(verticalId: SearchVerticalId) =>
          controller.changeSearchWidgetSetting("searchVertical", verticalId)
        }
        changeSearchWidgetSetting={controller.changeSearchWidgetSetting}
        query={query}
        setQuery={setQuery}
        settings={widget.settings as SearchWidgetSettings}
      />
    ),
    renderContextMenu: (widget, { setWidgetEnabled, controller }) => (
      <SearchWidgetContextMenu
        changeSearchWidgetSetting={controller.changeSearchWidgetSetting}
        searchWidget={widget}
        setEnabled={(enabled) => setWidgetEnabled("search", enabled)}
      />
    )
  },
  shortcutGrid: {
    type: "shortcutGrid",
    label: "Shortcut Grid Widget",
    isCore: true,
    resizeAxis: "both",
    constraints: CORE_WIDGET_MANIFESTS.shortcutGrid.placement,
    manifest: CORE_WIDGET_MANIFESTS.shortcutGrid,
    render: (widget, { canvasMetrics, controller, isCanvasEditMode, outgoingDragSource, setOutgoingDragSource, tabState }) => (
      <ShortcutGridWidget
        activeShortcutPage={controller.activeShortcutPage}
        canvasMetrics={canvasMetrics}
        dispatchDropAction={controller.dispatchDropAction}
        gridRef={controller.gridRef}
        hasOverlayOpen={controller.hasOverlayOpen}
        isCanvasEditMode={isCanvasEditMode}
        onClearOutgoingDrag={() => setOutgoingDragSource(null)}
        onEditShortcut={controller.openEditShortcutDialog}
        onSetActiveFolderId={controller.setActiveFolderId}
        outgoingDragSource={outgoingDragSource}
        previewAnimationNonce={controller.shortcutAnimPreviewNonce}
        setActiveShortcutPage={controller.setActiveShortcutPage}
        settings={widget.settings as ShortcutGridWidgetSettings}
        tabState={tabState}
        topLevelTiles={controller.topLevelTiles}
        widgetPlacement={widget.placement}
      />
    ),
    renderContextMenu: (widget, { canvasMetrics, setWidgetEnabled, controller }) => (
      <ShortcutGridWidgetContextMenu
        changeShortcutGridWidgetSetting={(key, value) =>
          controller.changeShortcutGridWidgetSetting(key, value, canvasMetrics)
        }
        onPreviewFolderAnimation={controller.previewFolderAnimation}
        onPreviewPageAnimation={controller.previewShortcutPageAnimation}
        setEnabled={(enabled) => setWidgetEnabled("shortcutGrid", enabled)}
        shortcutGridWidget={widget}
      />
    )
  }
};

export const widgetDefinitions: readonly RegisteredWidgetDefinition[] = Object.values(builtinDefinitions);
export const widgetDefinitionByType: Record<string, RegisteredWidgetDefinition> = builtinDefinitions;

export function resolveInstalledWidgetDefinitions(
  installedWidgets: Record<string, InstalledWidgetRecord>
): RegisteredWidgetDefinition[] {
  const definitions: RegisteredWidgetDefinition[] = [
    builtinDefinitions.search,
    builtinDefinitions.shortcutGrid
  ];

  for (const record of Object.values(installedWidgets)) {
    if (!record.installed || record.id === "search" || record.id === "shortcutGrid") {
      continue;
    }

    definitions.push(createExternalWidgetDefinition(record));
  }

  return definitions;
}

export function createExternalWidgetDefinition(record: InstalledWidgetRecord): RegisteredWidgetDefinition {
  const manifest = record.manifest;
  if (!manifest || record.pendingSync) {
    const fallbackManifest: WidgetManifest = manifest ?? {
      schemaVersion: 1,
      id: record.id,
      name: formatFallbackName(record.id),
      description: "Install or sync this widget from the Widget Store.",
      version: "0.0.0",
      author: "SnapTab",
      category: "other",
      runtime: "declarative",
      placement: {
        defaultSize: { width: 6, height: 4 },
        minSize: { width: 2, height: 2 },
        resizeAxis: "both",
        defaultZIndex: 8
      },
      visualDefaults: {
        showBackground: true,
        backgroundColor: "#0f172a",
        backgroundOpacity: 26,
        showBorder: false,
        borderColor: "#ffffff",
        borderOpacity: 18,
        radius: 22,
        shadow: 18,
        padding: 12
      },
      permissions: {},
      settingsSchema: []
    };

    return {
      type: record.id,
      label: fallbackManifest.name,
      isCore: false,
      resizeAxis: fallbackManifest.placement.resizeAxis,
      fixedHeight: fallbackManifest.placement.fixedHeight,
      constraints: fallbackManifest.placement,
      manifest: fallbackManifest,
      pendingSync: true,
      render: (_widget, { controller }) => (
        <section className="widget-surface widget-fallback">
          <strong>{fallbackManifest.name}</strong>
          <span>Open the Widget Store to sync and restore this widget.</span>
          {controller.openWidgetStore ? (
            <button className="declarative-button" onClick={controller.openWidgetStore} type="button">
              Open Widget Store
            </button>
          ) : null}
        </section>
      ),
      renderContextMenu: (widget, { setWidgetEnabled }) => (
        <>
          <header className="widget-context-header">
            <span>Widget</span>
            <strong>{fallbackManifest.name}</strong>
          </header>
          <label className="context-toggle-row">
            <span>Enabled</span>
            <input
              checked={widget.enabled}
              onChange={(event) => setWidgetEnabled(record.id, event.target.checked)}
              type="checkbox"
            />
          </label>
          <p className="launcher-message">
            Saved settings are preserved. Sync from the Widget Store to load this widget.
          </p>
        </>
      )
    };
  }

  return {
    type: manifest.id,
    label: manifest.name,
    isCore: false,
    resizeAxis: manifest.placement.resizeAxis,
    fixedHeight: manifest.placement.fixedHeight,
    constraints: manifest.placement,
    manifest,
    render: (widget, { controller, onOpenSettings, tabState }) => {
      const theme = getThemePreset(tabState.themeId);
      const handleUninstall = controller.uninstallWidget ? () => controller.uninstallWidget?.(manifest.id) : undefined;

      return (
        <WidgetErrorBoundary onUninstall={handleUninstall} widgetName={manifest.name}>
          {manifest.runtime === "iframe" ? (
            <IFrameWidgetHost
              manifest={manifest}
              onUpdateSettings={(patch) => controller.changeWidgetSettings(manifest.id, patch)}
              settings={widget.settings}
              theme={theme}
            />
          ) : (
            <DeclarativeWidgetRenderer
              manifest={manifest}
              onOpenSettings={onOpenSettings ? () => onOpenSettings(manifest.id) : undefined}
              settings={widget.settings}
            />
          )}
        </WidgetErrorBoundary>
      );
    },
    renderContextMenu: (widget, { setWidgetEnabled, controller, tabState }) => {
      if (manifest.runtime === "iframe" && manifest.entry?.settingsUrl) {
        const theme = getThemePreset(tabState.themeId);
        return (
          <>
            <header className="widget-context-header">
              <span>Widget</span>
              <strong>{manifest.name}</strong>
            </header>
            <label className="context-toggle-row">
              <span>Enabled</span>
              <input
                checked={widget.enabled}
                onChange={(event) => setWidgetEnabled(manifest.id, event.target.checked)}
                type="checkbox"
              />
            </label>
            <IFrameWidgetHost
              enabled={widget.enabled}
              manifest={manifest}
              mode="settings"
              onUpdateSettings={(patch) => controller.changeWidgetSettings(manifest.id, patch)}
              settings={widget.settings}
              srcUrl={manifest.entry.settingsUrl}
              theme={theme}
            />
            <WidgetVisualControls
              onChange={(visual) => controller.changeWidgetSetting(manifest.id, "visual", visual)}
              visual={widget.settings.visual}
            />
          </>
        );
      }

      return (
        <SchemaSettingsForm
          enabled={widget.enabled}
          manifest={manifest}
          onAction={(actionId) => {
            if (actionId === "requestPermissions") {
              const bridge = createWidgetHostBridge(manifest);
              const rawFeeds = widget.settings.feeds;
              const feedUrls = Array.isArray(rawFeeds)
                ? rawFeeds
                    .map((item) =>
                      typeof item === "object" && item !== null && typeof (item as Record<string, unknown>).url === "string"
                        ? String((item as Record<string, unknown>).url)
                        : ""
                    )
                    .filter(Boolean)
                : [];
              const origins = feedUrls.length > 0 ? feedUrls : manifest.permissions.networkOrigins ?? [];
              void bridge.requestHostPermissions(origins);
            }
          }}
          onChangeSetting={(key, value) => controller.changeWidgetSetting(manifest.id, key, value)}
          onToggleEnabled={(enabled) => setWidgetEnabled(manifest.id, enabled)}
          settings={widget.settings}
        />
      );
    }
  };
}

export function renderWidget(definition: RegisteredWidgetDefinition, widget: WidgetInstance, context: WidgetRenderContext) {
  return definition.render(widget, context);
}

export function renderWidgetContextMenu(
  definition: RegisteredWidgetDefinition,
  widget: WidgetInstance,
  context: WidgetContextMenuRenderContext
) {
  return definition.renderContextMenu(widget, context);
}

function formatFallbackName(id: string): string {
  const known: Record<string, string> = {
    weather: "Weather Widget",
    dateTime: "Date & Time Widget",
    rss: "Snap Feed Widget"
  };
  return known[id] ?? id.replace(/[-_]/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase());
}
