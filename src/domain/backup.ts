import { migrateV2ToV3State, normalizeTabState, searchProviders, type TabState, type TabStateV2 } from "./tabState";
import { isValidWidgetId } from "./widgetContract";

export type ParsedTabStateBackup = {
  state: TabState;
  widgetData: Record<string, Record<string, unknown>>;
};

export function parseTabStateBackup(value: unknown): TabState {
  return parseTabStateBackupBundle(value).state;
}

export function parseTabStateBackupBundle(value: unknown): ParsedTabStateBackup {
  if (!isRecord(value) || (value.schemaVersion !== 1 && value.schemaVersion !== 2 && value.schemaVersion !== 3)) {
    throw new Error("Unsupported backup schema");
  }

  if (value.schemaVersion === 1) {
    throw new Error("Legacy backup schema");
  }

  if (
    !isRecord(value.layout) ||
    !isRecord(value.wallpaper) ||
    typeof value.searchProvider !== "string" ||
    !(value.searchProvider in searchProviders)
  ) {
    throw new Error("Invalid backup shape");
  }

  if (!isRecord(value.tiles) || !Array.isArray(value.pages)) {
    throw new Error("Invalid backup shape");
  }

  const state =
    value.schemaVersion === 2
      ? migrateV2ToV3State(value as unknown as Partial<TabStateV2>)
      : normalizeTabState(value as Partial<TabState>);

  const widgetData: Record<string, Record<string, unknown>> = {};
  if (isRecord(value.widgetData)) {
    for (const [widgetId, payload] of Object.entries(value.widgetData)) {
      if (isValidWidgetId(widgetId) && isRecord(payload)) {
        widgetData[widgetId] = payload;
      }
    }
  }

  return { state, widgetData };
}

export function describeBackupReplacement(state: TabState, widgetDataCount = 0): string {
  const shortcutCount = Object.values(state.tiles).filter((tile) => tile.kind === "shortcut").length;
  const folderCount = Object.values(state.tiles).filter((tile) => tile.kind === "folder").length;
  const widgetCount = Object.values(state.installedWidgets).filter((widget) => widget.installed).length;
  const repoCount = state.widgetRepos.length;
  const dataNote = widgetDataCount > 0 ? `, ${widgetDataCount} widget data store${widgetDataCount === 1 ? "" : "s"}` : "";

  return `This will replace ${shortcutCount} shortcut${shortcutCount === 1 ? "" : "s"}, ${folderCount} folder${
    folderCount === 1 ? "" : "s"
  }, ${widgetCount} widget${widgetCount === 1 ? "" : "s"}, ${repoCount} widget repo${
    repoCount === 1 ? "" : "s"
  }${dataNote}, settings, and wallpaper.`;
}

export function getBackupImportErrorMessage(error: unknown): string {
  if (error instanceof SyntaxError) {
    return "The selected file is not valid JSON.";
  }

  if (error instanceof Error) {
    if (error.message === "Unsupported backup schema") {
      return "This backup uses an unsupported schema version.";
    }

    if (error.message === "Legacy backup schema") {
      return "This backup uses the old v1 format. Export a new backup after opening the latest version of SnapTab.";
    }

    if (error.message === "Invalid backup shape") {
      return "This backup file is missing required fields.";
    }
  }

  return "Could not import this backup file.";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
