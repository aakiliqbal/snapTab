import { afterEach, describe, expect, it, vi } from "vitest";
import {
  SITE_ICON_OUTPUT_SIZE,
  fetchSiteIcon,
  googleFaviconUrl,
  iconHorseUrl,
  siteDomainFromInput
} from "../../../src/infrastructure/siteIcons";
import { ICON_CROP_OUTPUT_SIZE } from "../../../src/domain/iconCrop";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("siteDomainFromInput", () => {
  it("accepts full URLs, bare domains, and ports", () => {
    expect(siteDomainFromInput("https://github.com/features")).toBe("github.com");
    expect(siteDomainFromInput("github.com")).toBe("github.com");
    expect(siteDomainFromInput("  HTTPS://Sub.Example.co.uk/path?q=1  ")).toBe("sub.example.co.uk");
    expect(siteDomainFromInput("http://localhost:3000")).toBe("localhost");
    expect(siteDomainFromInput("example.com:8080")).toBe("example.com");
  });

  it("rejects values that cannot point at a website", () => {
    expect(siteDomainFromInput("")).toBeNull();
    expect(siteDomainFromInput("   ")).toBeNull();
    expect(siteDomainFromInput("mailto:hello@example.com")).toBeNull();
    expect(siteDomainFromInput("javascript:alert(1)")).toBeNull();
    expect(siteDomainFromInput("ftp://example.com")).toBeNull();
    expect(siteDomainFromInput("not a url")).toBeNull();
    expect(siteDomainFromInput("https://example")).toBeNull();
  });
});

describe("icon service URLs", () => {
  it("builds the icon.horse URL", () => {
    expect(iconHorseUrl("github.com")).toBe("https://icon.horse/icon/github.com");
    expect(iconHorseUrl("sub.example.co.uk")).toBe("https://icon.horse/icon/sub.example.co.uk");
  });

  it("builds a 256px Google favicon URL", () => {
    const url = googleFaviconUrl("github.com");

    expect(url).toContain("https://t0.gstatic.com/faviconV2?");
    expect(url).toContain("size=256");
    expect(url).toContain(encodeURIComponent("https://github.com"));
  });
});

describe("fetchSiteIcon", () => {
  it("rejects input without a hostname", async () => {
    await expect(fetchSiteIcon("")).rejects.toThrow("Add a website URL");
  });

  it("falls back to a display-only Google icon when fetching fails", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error("offline"));
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchSiteIcon("https://github.com");

    expect(fetchMock).toHaveBeenCalledWith(
      "https://icon.horse/icon/github.com",
      expect.objectContaining({ mode: "cors" })
    );
    expect(result).toEqual({
      dataUrl: googleFaviconUrl("github.com"),
      editable: false,
      provider: "google"
    });
  });

  it("does not treat a non-image response as an icon", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      blob: async () => new Blob(["<html></html>"], { type: "text/html" })
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchSiteIcon("github.com");

    expect(result.provider).toBe("google");
    expect(result.editable).toBe(false);
  });

  it("targets 512px HD output for fetched and cropped icons", () => {
    expect(SITE_ICON_OUTPUT_SIZE).toBe(512);
    expect(ICON_CROP_OUTPUT_SIZE).toBe(512);
  });
});
