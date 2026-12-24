import { describe, expect, it } from "vitest";
import {
  describeBackupReplacement,
  getBackupImportErrorMessage,
  parseTabStateBackup,
  parseTabStateBackupBundle
} from "../../../src/domain/backup";
import { defaultWidgetVisualSettings } from "../../../src/domain/canvas";
import { defaultTabState } from "../../../src/domain/tabState";

describe("parseTabStateBackup", () => {
  it("migrates v2 backups cleanly to v3 while preserving external widgets", () => {
    const backup = {
      ...defaultTabState,
      schemaVersion: 2,
      canvas: {
        ...defaultTabState.canvas,
        widgets: {
          ...defaultTabState.canvas.widgets,
          weather: {
            type: "weather",
            enabled: true,
            placement: { x: 0, y: 15, width: 7, height: 4, zIndex: 8 },
            settings: { locationName: "Paris", visual: { ...defaultWidgetVisualSettings } }
          }
        }
      },
      wallpaper: {
        type: "dataUrl",
        value: "data:image/png;base64,abc"
      }
    };

    const parsed = parseTabStateBackup(backup);

    expect(parsed.schemaVersion).toBe(3);
    expect(parsed.wallpaper.dim).toBe(defaultTabState.wallpaper.dim);
    expect(parsed.wallpaper.blur).toBe(0);
    expect(parsed.canvas.widgets.weather.settings.locationName).toBe("Paris");
    expect(parsed.installedWidgets.weather.pendingSync).toBe(true);
  });

  it("rejects v1 backups with a legacy schema error", () => {
    expect(() => parseTabStateBackup({ schemaVersion: 1 })).toThrow("Legacy backup schema");
  });

  it("accepts v3 backups and preserves media references, repos, and widgetData", () => {
    const bundle = parseTabStateBackupBundle({
      ...defaultTabState,
      widgetData: {
        weather: { "weather:51.507:-0.128:celsius": { temperature: 18 } },
        "bad id!": { ignored: true }
      }
    });
    expect(bundle.state.schemaVersion).toBe(3);
    expect(bundle.state.widgetRepos.length).toBeGreaterThanOrEqual(1);
    expect(bundle.widgetData).toEqual({
      weather: { "weather:51.507:-0.128:celsius": { temperature: 18 } }
    });
  });

  it("rejects invalid shapes", () => {
    expect(() => parseTabStateBackup(null)).toThrow("Unsupported backup schema");
    expect(() => parseTabStateBackup({ schemaVersion: 3 })).toThrow("Invalid backup shape");
  });

  it("describes shortcuts, folders, widgets, and repos in replacement prompt", () => {
    const description = describeBackupReplacement(defaultTabState);
    expect(description).toContain("shortcuts");
    expect(description).toContain("folder");
    expect(description).toContain("widget");
    expect(description).toContain("repo");
  });

  it("maps backup import errors to user-friendly messages", () => {
    expect(getBackupImportErrorMessage(new SyntaxError("Unexpected token"))).toBe(
      "The selected file is not valid JSON."
    );
    expect(getBackupImportErrorMessage(new Error("Unsupported backup schema"))).toBe(
      "This backup uses an unsupported schema version."
    );
    expect(getBackupImportErrorMessage(new Error("Legacy backup schema"))).toBe(
      "This backup uses the old v1 format. Export a new backup after opening the latest version of SnapTab."
    );
    expect(getBackupImportErrorMessage(new Error("Invalid backup shape"))).toBe(
      "This backup file is missing required fields."
    );
  });
});
