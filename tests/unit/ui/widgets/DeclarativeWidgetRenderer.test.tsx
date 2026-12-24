// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultWidgetVisualSettings } from "../../../../src/domain/canvas";
import type { WidgetManifest } from "../../../../src/domain/widgetContract";
import { DeclarativeWidgetRenderer } from "../../../../src/ui/widgets/declarative/DeclarativeWidgetRenderer";
import { SchemaSettingsForm } from "../../../../src/ui/widgets/SchemaSettingsForm";
import { createWidgetHostBridge, isOriginAllowedForWidget } from "../../../../src/ui/widgets/sdk/hostBridge";

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const weatherManifest: WidgetManifest = {
  schemaVersion: 1,
  id: "weather",
  name: "Weather",
  description: "Open-Meteo weather",
  version: "1.0.0",
  author: "SnapTab",
  category: "weather",
  runtime: "declarative",
  placement: { defaultSize: { width: 7, height: 4 }, minSize: { width: 4, height: 2 }, resizeAxis: "both" },
  visualDefaults: { ...defaultWidgetVisualSettings, showBackground: true, backgroundOpacity: 30 },
  permissions: {
    storage: true,
    networkOrigins: ["https://api.open-meteo.com"]
  },
  settingsSchema: [
    { key: "locationName", label: "City", type: "text", defaultValue: "London" },
    {
      key: "units",
      label: "Units",
      type: "select",
      defaultValue: "celsius",
      options: [
        { label: "Celsius", value: "celsius" },
        { label: "Fahrenheit", value: "fahrenheit" }
      ]
    },
    { key: "showWind", label: "Show wind", type: "toggle", defaultValue: true }
  ],
  entry: {
    inlineTemplate: {
      schemaVersion: 1,
      sources: [{ type: "static", id: "info", value: { temp: "22°C", safe: "<img src=x onerror=alert(1)>" } }],
      root: {
        type: "stack",
        children: [
          { type: "text", value: "{{info.temp}}" },
          { type: "text", value: "{{info.safe}}" }
        ]
      }
    }
  }
};

describe("Declarative runtime, SchemaSettingsForm, and SDK host bridge", () => {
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

  it("renders declarative text safely without interpreting HTML markup", () => {
    const host = mount(
      <DeclarativeWidgetRenderer
        manifest={weatherManifest}
        settings={{ locationName: "London", visual: defaultWidgetVisualSettings }}
      />
    );

    expect(host.textContent).toContain("22°C");
    expect(host.querySelector("img")).toBeNull();
    expect(host.textContent).toContain("<img src=x onerror=alert(1)>");
  });

  it("generates common settings controls and visual appearance section from manifest schema", () => {
    const onChangeSetting = vi.fn();
    const onToggleEnabled = vi.fn();
    const host = mount(
      <SchemaSettingsForm
        enabled={true}
        manifest={weatherManifest}
        onChangeSetting={onChangeSetting}
        onToggleEnabled={onToggleEnabled}
        settings={{
          locationName: "London",
          units: "celsius",
          showWind: true,
          visual: defaultWidgetVisualSettings
        }}
      />
    );

    const select = host.querySelector<HTMLSelectElement>("select");
    expect(select).not.toBeNull();
    act(() => {
      if (select) {
        select.value = "fahrenheit";
        select.dispatchEvent(new Event("change", { bubbles: true }));
      }
    });
    expect(onChangeSetting).toHaveBeenCalledWith("units", "fahrenheit");
    expect(host.querySelector(".context-appearance-details summary")?.textContent).toBe("Appearance");
  });

  it("blocks undeclared network origins in hostBridge", async () => {
    expect(isOriginAllowedForWidget("https://api.open-meteo.com/v1/forecast", weatherManifest)).toBe(true);
    expect(isOriginAllowedForWidget("https://evil.example.com/steal", weatherManifest)).toBe(false);

    const bridge = createWidgetHostBridge(weatherManifest);
    const blocked = await bridge.httpFetch("https://evil.example.com/steal");
    expect(blocked.ok).toBe(false);
    expect(blocked.error).toContain("Blocked request to undeclared origin");
  });

  it("checks host permissions before fetching RSS feeds in fetchFeeds", async () => {
    const rssManifest: WidgetManifest = {
      schemaVersion: 1,
      id: "rss",
      name: "Snap Feed",
      description: "RSS",
      version: "2.0.0",
      author: "SnapTab",
      category: "news",
      runtime: "iframe",
      placement: { defaultSize: { width: 8, height: 5 }, minSize: { width: 4, height: 3 }, resizeAxis: "both" },
      visualDefaults: defaultWidgetVisualSettings,
      permissions: { storage: true, userDefinedOrigins: true },
      settingsSchema: [],
      entry: { url: "https://aakiliqbal.github.io/snapTab-widgets/widgets/rss/index.html" }
    };

    const originalChrome = (globalThis as Record<string, unknown>).chrome;
    (globalThis as Record<string, unknown>).chrome = {
      runtime: { sendMessage: vi.fn() },
      permissions: {
        contains: vi.fn((_opts, cb) => cb(false)),
        request: vi.fn((_opts, cb) => cb(false))
      }
    };

    try {
      const bridge = createWidgetHostBridge(rssManifest);
      const res = await bridge.fetchFeeds(
        [{ id: "hn", title: "HN", url: "https://news.ycombinator.com/rss" }],
        { maxItems: 5, maxItemsPerFeed: 3, refreshMinutes: 10 }
      );
      expect(res.items).toEqual([]);
      expect(res.failures[0].message).toContain("permission");
    } finally {
      (globalThis as Record<string, unknown>).chrome = originalChrome;
    }
  });
});
