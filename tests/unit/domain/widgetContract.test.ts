import { describe, expect, it } from "vitest";
import { validateRepoIndex, validateWidgetManifest } from "../../../src/domain/widgetContract";
import {
  compareVersions,
  defaultOfficialWidgetRepo,
  isNewerVersion,
  mergeRepoCatalogs,
  normalizeWidgetRepoUrl
} from "../../../src/domain/widgetRepo";

describe("widgetContract & widgetRepo", () => {
  it("normalizes GitHub repo URLs and blob URLs to raw index.json URLs", () => {
    expect(normalizeWidgetRepoUrl("https://github.com/aakiliqbal/snapTab-widgets")).toBe(
      "https://raw.githubusercontent.com/aakiliqbal/snapTab-widgets/main/index.json"
    );
    expect(normalizeWidgetRepoUrl("https://github.com/org/repo/blob/dev/catalog/index.json")).toBe(
      "https://raw.githubusercontent.com/org/repo/dev/catalog/index.json"
    );
    expect(normalizeWidgetRepoUrl("https://example.com/widgets/index.json")).toBe(
      "https://example.com/widgets/index.json"
    );
    expect(normalizeWidgetRepoUrl("http://insecure.example.com/index.json")).toBeNull();
    expect(normalizeWidgetRepoUrl("http://localhost:8080/index.json", { allowLocalDev: true })).toBe(
      "http://localhost:8080/index.json"
    );
  });

  it("validates a repo index and rejects reserved core widget IDs", () => {
    const result = validateRepoIndex(
      {
        schemaVersion: 1,
        id: "community",
        name: "Community Repo",
        widgets: [
          {
            id: "search",
            name: "Evil Search Override",
            version: "9.9.9",
            manifestUrl: "./search/manifest.json",
            runtime: "declarative"
          },
          {
            id: "pomodoro",
            name: "Pomodoro Timer",
            version: "1.2.0",
            author: "Alex",
            category: "productivity",
            description: "Focus timer",
            manifestUrl: "./widgets/pomodoro/manifest.json",
            runtime: "declarative"
          }
        ]
      },
      "https://raw.githubusercontent.com/org/repo/main/index.json"
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.index.widgets).toHaveLength(1);
      expect(result.index.widgets[0].id).toBe("pomodoro");
      expect(result.index.widgets[0].manifestUrl).toBe(
        "https://raw.githubusercontent.com/org/repo/main/widgets/pomodoro/manifest.json"
      );
    }
  });

  it("validates declarative and iframe widget manifests", () => {
    const declResult = validateWidgetManifest(
      {
        schemaVersion: 1,
        id: "dateTime",
        name: "Date & Time",
        version: "1.0.0",
        runtime: "declarative",
        placement: { defaultSize: { width: 7, height: 3 }, minSize: { width: 4, height: 2 }, resizeAxis: "both" },
        entry: {
          inlineTemplate: {
            schemaVersion: 1,
            root: { type: "text", value: "{{clock.time}}" }
          }
        }
      },
      "https://raw.githubusercontent.com/aakiliqbal/snapTab-widgets/main/widgets/date-time/manifest.json"
    );
    expect(declResult.ok).toBe(true);

    const iframeBad = validateWidgetManifest(
      {
        schemaVersion: 1,
        id: "customApp",
        name: "Custom",
        version: "1.0.0",
        runtime: "iframe",
        entry: { url: "javascript:alert(1)" }
      },
      "https://raw.githubusercontent.com/org/repo/main/widgets/custom/manifest.json"
    );
    expect(iframeBad.ok).toBe(false);

    const iframeWithSettings = validateWidgetManifest(
      {
        schemaVersion: 1,
        id: "weather",
        name: "Weather",
        version: "2.0.0",
        runtime: "iframe",
        entry: {
          url: "https://aakiliqbal.github.io/snapTab-widgets/widgets/weather/index.html",
          settingsUrl: "https://aakiliqbal.github.io/snapTab-widgets/widgets/weather/index.html?mode=settings"
        }
      },
      "https://raw.githubusercontent.com/aakiliqbal/snapTab-widgets/main/widgets/weather/manifest.json"
    );
    expect(iframeWithSettings.ok).toBe(true);
    if (iframeWithSettings.ok) {
      expect(iframeWithSettings.manifest.entry?.settingsUrl).toBe(
        "https://aakiliqbal.github.io/snapTab-widgets/widgets/weather/index.html?mode=settings"
      );
    }
  });

  it("compares semver versions and prioritizes official repo on duplicate IDs", () => {
    expect(compareVersions("1.2.0", "1.1.9")).toBe(1);
    expect(isNewerVersion("2.0.0", "1.9.9")).toBe(true);
    expect(isNewerVersion("1.0.0", "1.0.0")).toBe(false);

    const thirdPartyRepo = {
      id: "third-party",
      url: "https://example.com/index.json",
      name: "Third Party",
      enabled: true,
      isDefault: false,
      lastFetchedAt: null,
      lastError: null
    };

    const merged = mergeRepoCatalogs([thirdPartyRepo, defaultOfficialWidgetRepo], {
      [defaultOfficialWidgetRepo.id]: {
        schemaVersion: 1,
        id: defaultOfficialWidgetRepo.id,
        name: defaultOfficialWidgetRepo.name,
        widgets: [
          {
            id: "weather",
            name: "Official Weather",
            version: "1.0.0",
            author: "SnapTab",
            category: "weather",
            description: "Official",
            manifestUrl: "https://raw.githubusercontent.com/aakiliqbal/snapTab-widgets/main/widgets/weather/manifest.json",
            runtime: "declarative"
          }
        ]
      },
      "third-party": {
        schemaVersion: 1,
        id: "third-party",
        name: "Third Party",
        widgets: [
          {
            id: "weather",
            name: "Spoofed Weather",
            version: "9.0.0",
            author: "Other",
            category: "weather",
            description: "Spoofed",
            manifestUrl: "https://example.com/weather/manifest.json",
            runtime: "declarative"
          },
          {
            id: "quotes",
            name: "Daily Quotes",
            version: "1.0.0",
            author: "Other",
            category: "other",
            description: "Quotes",
            manifestUrl: "https://example.com/quotes/manifest.json",
            runtime: "declarative"
          }
        ]
      }
    });

    expect(merged.map((w) => [w.id, w.name, w.isOfficial])).toEqual([
      ["weather", "Official Weather", true],
      ["quotes", "Daily Quotes", false]
    ]);
  });
});
