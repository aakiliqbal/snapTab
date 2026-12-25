import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { defaultTabState } from "../../../../src/domain/tabState";
import { mergeRepoCatalogs } from "../../../../src/domain/widgetRepo";
import { WidgetStoreDrawer } from "../../../../src/ui/store/WidgetStoreDrawer";

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

let mounted: Array<{ host: HTMLElement; root: Root }> = [];

afterEach(() => {
  for (const { host, root } of mounted) {
    act(() => root.unmount());
    host.remove();
  }
  mounted = [];
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe("WidgetStoreDrawer fresh-user resilience", () => {
  it("renders cleanly on a fresh default state even when repo refresh fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Offline")));
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    mounted.push({ host, root });

    await act(async () => {
      root.render(
        <WidgetStoreDrawer
          canvasMetrics={{ columns: 32, rows: 16, cellWidth: 40, cellHeight: 40, gap: 10 }}
          close={vi.fn()}
          onInstallWidget={vi.fn()}
          onResetWidget={vi.fn()}
          onSetWidgetEnabled={vi.fn()}
          onUninstallWidget={vi.fn()}
          tabState={defaultTabState}
        />
      );
      await Promise.resolve();
    });

    expect(host.querySelector("#widget-store-title")?.textContent).toBe("Widget Store");
    expect(host.textContent).toContain("Discover");
  });

  it("ignores corrupt cached repo entries without crashing mergeRepoCatalogs", async () => {
    window.localStorage.setItem(
      "snapTabWidgetRepoCache",
      JSON.stringify({ "snaptab-official": { schemaVersion: 1, name: "Broken" } })
    );
    const result = mergeRepoCatalogs(defaultTabState.widgetRepos, {
      "snaptab-official": { schemaVersion: 1, id: "snaptab-official", name: "Broken" } as never
    });
    expect(result).toEqual([]);
  });
});
