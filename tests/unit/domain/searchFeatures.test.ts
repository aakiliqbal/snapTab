import { describe, expect, it } from "vitest";
import { buildCustomSearchUrl, createCustomEngineId, defaultTabState, normalizeTabState } from "../../../src/domain/tabState";
import { findPrefixCompletion } from "../../../src/infrastructure/searchSuggestions";

describe("findPrefixCompletion", () => {
  it("returns suffix preserving the user's exact typed casing", () => {
    expect(findPrefixCompletion("Wea", ["weather today", "Weather radar"])).toBe("ther today");
  });

  it("skips suggestions that do not prefix-match or match identically", () => {
    expect(findPrefixCompletion("react", ["react", "best react hooks", "react router"])).toBe(" router");
    expect(findPrefixCompletion("xyz", ["abc", "def"])).toBeNull();
  });

  it("returns null for empty or whitespace queries", () => {
    expect(findPrefixCompletion("", ["weather"])).toBeNull();
    expect(findPrefixCompletion("   ", ["weather"])).toBeNull();
  });
});

describe("custom search engines", () => {
  it("builds safe URLs using {q} or suffix append and falls back on unsafe schemes", () => {
    expect(
      buildCustomSearchUrl({ id: "brave", label: "Brave", urlTemplate: "https://search.brave.com/search?q={q}" }, "cat pics")
    ).toBe("https://search.brave.com/search?q=cat%20pics");
    expect(
      buildCustomSearchUrl({ id: "kagi", label: "Kagi", urlTemplate: "https://kagi.com/search?q=" }, "a&b")
    ).toBe("https://kagi.com/search?q=a%26b");
    expect(
      buildCustomSearchUrl({ id: "bad", label: "Bad", urlTemplate: "javascript:alert({q})" }, "1")
    ).toBe("https://www.google.com/search?q=1");
  });

  it("generates unique slug IDs", () => {
    expect(createCustomEngineId("Brave Search", [])).toBe("brave-search");
    expect(createCustomEngineId("Brave Search", ["brave-search"])).toBe("brave-search-2");
  });

  it("normalizes custom engines, activeCustomEngineId, and enableAutocomplete", () => {
    const normalized = normalizeTabState({
      ...defaultTabState,
      canvas: {
        ...defaultTabState.canvas,
        widgets: {
          ...defaultTabState.canvas.widgets,
          search: {
            ...defaultTabState.canvas.widgets.search,
            settings: {
              ...defaultTabState.canvas.widgets.search.settings,
              customSearchEngines: [
                { id: "brave", label: "Brave", urlTemplate: "https://search.brave.com/search?q={q}" },
                { id: "bad", label: "Bad", urlTemplate: "javascript:alert(1)" }
              ],
              activeCustomEngineId: "brave",
              enableAutocomplete: true
            }
          }
        }
      }
    });

    expect(normalized.canvas.widgets.search.settings.customSearchEngines).toEqual([
      { id: "brave", label: "Brave", urlTemplate: "https://search.brave.com/search?q={q}" }
    ]);
    expect(normalized.canvas.widgets.search.settings.activeCustomEngineId).toBe("brave");
    expect(normalized.canvas.widgets.search.settings.enableAutocomplete).toBe(true);
  });

  it("clears activeCustomEngineId if the referenced custom engine does not exist", () => {
    const normalized = normalizeTabState({
      ...defaultTabState,
      canvas: {
        ...defaultTabState.canvas,
        widgets: {
          ...defaultTabState.canvas.widgets,
          search: {
            ...defaultTabState.canvas.widgets.search,
            settings: {
              ...defaultTabState.canvas.widgets.search.settings,
              customSearchEngines: [],
              activeCustomEngineId: "missing"
            }
          }
        }
      }
    });

    expect(normalized.canvas.widgets.search.settings.activeCustomEngineId).toBeNull();
  });
});
