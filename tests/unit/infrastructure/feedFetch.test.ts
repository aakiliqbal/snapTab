import { afterEach, describe, expect, it, vi } from "vitest";
import {
  collectOriginPatterns,
  FeedPermissionError,
  fetchFeedText,
  getFeedOriginPattern,
  requestPermissionsForUrls
} from "../../../src/infrastructure/feedFetch";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("feed permissions", () => {
  it("requests the exact feed host instead of wildcarding a public suffix", () => {
    expect(getFeedOriginPattern("https://feeds.bbc.co.uk/news/rss.xml")).toBe("https://feeds.bbc.co.uk/*");
    expect(collectOriginPatterns(["https://feeds.bbc.co.uk/news/rss.xml"])).toEqual(["https://feeds.bbc.co.uk/*"]);
  });

  it("deduplicates origins and ignores ports for Chrome match patterns", () => {
    expect(
      collectOriginPatterns([
        "https://example.com/feed.xml",
        "https://example.com:8443/other.xml",
        "http://example.com/feed.xml"
      ])
    ).toEqual(["https://example.com/*", "http://example.com/*"]);
  });

  it("handles local development hosts", () => {
    expect(getFeedOriginPattern("http://localhost:3000/feed.xml")).toBe("http://localhost/*");
  });

  it("rejects non-HTTP feed URLs", () => {
    expect(() => getFeedOriginPattern("ftp://example.com/feed.xml")).toThrow("HTTP or HTTPS");
  });

  it("requests exact origins from a user gesture and counts partial grants", async () => {
    const request = vi.fn().mockResolvedValue(false);
    const contains = vi.fn(async ({ origins }: { origins: string[] }) => origins[0] === "https://example.com/*");
    vi.stubGlobal("chrome", { permissions: { contains, request } });

    const result = await requestPermissionsForUrls([
      "https://example.com/feed.xml",
      "https://other.example.net/feed.xml"
    ]);

    expect(request).toHaveBeenCalledWith({
      origins: ["https://example.com/*", "https://other.example.net/*"]
    });
    expect(result).toEqual({ granted: 1, denied: 1 });
  });

  it("does not request permission when a widget fetches a feed", async () => {
    const request = vi.fn();
    vi.stubGlobal("chrome", {
      runtime: { sendMessage: vi.fn() },
      permissions: {
        contains: vi.fn().mockResolvedValue(false),
        request
      }
    });

    await expect(fetchFeedText("https://example.com/feed.xml")).rejects.toBeInstanceOf(FeedPermissionError);
    expect(request).not.toHaveBeenCalled();
  });
});
