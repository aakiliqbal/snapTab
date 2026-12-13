import { expect, test } from "@playwright/test";
import { Buffer } from "node:buffer";
import { readFile } from "node:fs/promises";

test("new tab shell renders core surfaces", async ({ page }) => {
  await page.goto("/newtab.html");

  await expect(page.getByRole("button", { name: "Open settings menu" })).toBeVisible();
  await expect(page.getByLabel(/Search .* with/i)).toBeVisible();
  await expect(page.getByLabel("Quick links")).toBeVisible();
});

test("shortcut click launches destination without navigating extension document", async ({ page }) => {
  await page.addInitScript(() => {
    const openedTabs: Array<{ url?: string; active?: boolean }> = [];
    Object.assign(window, { __openedTabs: openedTabs });
    Object.assign(window, {
      chrome: {
        runtime: {},
        tabs: {
          create: (properties: { url?: string; active?: boolean }, callback?: (tab: { id: number }) => void) => {
            openedTabs.push(properties);
            callback?.({ id: 100 });
          },
        }
      }
    });
  });

  await page.goto("/newtab.html");
  await page.locator('[data-tile-key="shortcut:docs"]').click();

  const launch = await page.evaluate(() => ({
    openedTabs: (window as unknown as { __openedTabs: Array<{ url?: string; active?: boolean }> }).__openedTabs,
    location: window.location.href
  }));

  expect(launch.openedTabs).toEqual([{ url: "https://docs.google.com", active: true }]);
  expect(launch.location).toContain("/newtab.html");
});

test("global widget translucency applies to all widgets and allows later individual overrides", async ({ page }) => {
  await page.goto("/newtab.html");
  await page.getByRole("button", { name: "Open settings menu" }).click();
  const slider = page.getByLabel("Widget translucency");
  await slider.evaluate((element: HTMLInputElement) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setter?.call(element, "45");
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await expect.poll(async () => {
    return page.evaluate(() => {
      const storage = JSON.parse(localStorage.getItem("snapTabState") ?? "{}");
      const widgets = storage.state?.canvas?.widgets ?? {};
      return [
        storage.state?.widgetOpacity,
        widgets.search?.settings?.opacity,
        ...Object.values(widgets).map((widget: any) => widget.settings.visual.backgroundOpacity)
      ];
    });
  }).toEqual([45, 45, 45, 45, 45, 45, 45]);

  await page.getByRole("button", { name: "Close settings" }).click();
  await page.getByRole("button", { name: "Turn on canvas edit mode" }).click();
  await page.locator('[data-widget-id="shortcutGrid"]').dispatchEvent("contextmenu", { bubbles: true, cancelable: true });
  await page.getByLabel("Translucence").evaluate((element: HTMLInputElement) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setter?.call(element, "72");
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await expect.poll(async () => page.evaluate(() => {
    const widgets = JSON.parse(localStorage.getItem("snapTabState") ?? "{}").state?.canvas?.widgets ?? {};
    return [
      widgets.shortcutGrid?.settings.visual.backgroundOpacity,
      widgets.weather?.settings.visual.backgroundOpacity,
      widgets.rss?.settings.visual.backgroundOpacity
    ];
  })).toEqual([72, 45, 45]);

  const searchBox = page.locator(".search-box");
  const shortcutGrid = page.locator(".shortcut-grid-widget");
  await expect(searchBox).toHaveCSS("background-color", "rgba(255, 255, 255, 0.45)");
  await page.locator('[data-widget-id="search"]').dispatchEvent("contextmenu", { bubbles: true, cancelable: true });
  const searchTranslucence = page.getByLabel("Translucence");
  await expect(searchTranslucence).toHaveValue("45");
  await searchTranslucence.press("End");
  await expect(searchBox).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(shortcutGrid).toHaveCSS("--widget-bg-opacity", "0.72");

  await page.reload();
  await expect(searchBox).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await page.getByRole("button", { name: "Open settings menu" }).click();
  await expect(slider).toHaveValue("45");
  await slider.press("ArrowRight");
  await expect(searchBox).toHaveCSS("background-color", "rgba(255, 255, 255, 0.46)");
  await expect(shortcutGrid).toHaveCSS("--widget-bg-opacity", "0.46");
});

test("search bar has no shadow", async ({ page }) => {
  await page.goto("/newtab.html");
  await page.getByRole("button", { name: "Open settings menu" }).click();
  const slider = page.getByLabel("Widget translucency");
  await slider.evaluate((element: HTMLInputElement) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setter?.call(element, "0");
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await expect(page.locator(".search-box")).toHaveCSS("box-shadow", "none");
  await expect(page.locator(".search-panel")).toHaveCSS("background-image", "none");
  await expect(page.locator(".search-panel")).toHaveCSS("border-top-width", "0px");
});

test("shortcut widget menu toggles opening shortcuts in the current tab", async ({ page }) => {
  await page.goto("/newtab.html");
  await page.getByRole("button", { name: "Turn on canvas edit mode" }).click();
  await page.locator('[data-widget-id="shortcutGrid"]').click({ button: "right" });
  const toggle = page.getByLabel("Open shortcuts in new tab");
  await expect(toggle).toBeChecked();
  await toggle.uncheck();
  await expect(toggle).not.toBeChecked();
});

test("shortcut edit opens modal without launching shortcut", async ({ page }) => {
  await page.addInitScript(() => {
    const openedTabs: Array<{ url?: string; active?: boolean }> = [];
    Object.assign(window, { __openedTabs: openedTabs });
    Object.assign(window, {
      chrome: {
        runtime: {},
        tabs: {
          create: (properties: { url?: string; active?: boolean }) => {
            openedTabs.push(properties);
          }
        }
      }
    });
  });

  await page.goto("/newtab.html");
  await page.getByRole("button", { name: "Edit Docs" }).click();

  await expect(page.getByRole("dialog", { name: "Edit shortcut" })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __openedTabs: Array<{ url?: string; active?: boolean }> }).__openedTabs)).toEqual([]);
});

test("shortcut edit can persist a manual fallback icon", async ({ page }) => {
  await page.goto("/newtab.html");
  await page.getByRole("button", { name: "Edit Docs" }).click();
  await page.getByLabel("Icon label").fill("DX");
  await page.getByLabel("Icon color").fill("#123456");
  await page.getByRole("button", { name: "Save" }).click();

  const docsIcon = page.locator('[data-tile-key="shortcut:docs"] .quick-link-icon');
  await expect(docsIcon).toHaveText("DX");
  await expect(docsIcon).toHaveCSS("background-color", "rgb(18, 52, 86)");
});

test("folder name can be edited by double-clicking its opened title", async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem(
      "snapTabState",
      JSON.stringify({ state: { schemaVersion: 2, pages: [{ id: "page-1", tileIds: ["work-folder"] }] }, version: 2 })
    );
  });
  await page.goto("/newtab.html");
  await page.locator('[data-tile-key="folder:work-folder"]').click();

  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("heading", { name: "Work" }).dblclick();
  await page.getByLabel("Folder name").fill("Projects");
  await page.keyboard.press("Enter");

  await expect(page.getByRole("heading", { name: "Projects" })).toBeVisible();
});

test("dragging a shortcut from a folder places it between parent shortcuts without oscillating", async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem(
      "snapTabState",
      JSON.stringify({
        state: {
          schemaVersion: 2,
          pages: [{ id: "page-1", tileIds: ["docs", "mail", "github", "work-folder"] }]
        },
        version: 2
      })
    );
  });
  await page.goto("/newtab.html");

  const docsTile = page.locator('[data-tile-key="shortcut:docs"]');
  const mailTile = page.locator('[data-tile-key="shortcut:mail"]');
  const folderTile = page.locator('[data-tile-key="folder:work-folder"]');
  await expect(docsTile).toBeVisible();
  await expect(mailTile).toBeVisible();
  await expect(folderTile).toBeVisible();

  const docsBox = (await docsTile.boundingBox())!;
  const mailBox = (await mailTile.boundingBox())!;
  // Target the gap / leading edge between Docs and Mail
  const targetX = (docsBox.x + docsBox.width + mailBox.x) / 2;
  const targetY = mailBox.y + mailBox.height / 2;

  await folderTile.click();
  await expect(page.getByRole("dialog")).toBeVisible();

  const notionTile = page.locator('.folder-item[data-tile-key="work-notion"]');
  await expect(notionTile).toBeVisible();
  await page.waitForTimeout(320);
  const notionBox = (await notionTile.boundingBox())!;

  await page.mouse.move(notionBox.x + notionBox.width / 2, notionBox.y + notionBox.height / 2);
  await page.mouse.down();
  // Move out onto the backdrop first so FolderPanel hands off to ShortcutGrid
  await page.mouse.move(20, 20, { steps: 12 });
  await page.waitForTimeout(50);
  await page.mouse.move(22, 22);
  await expect(page.getByRole("dialog")).toBeHidden();

  // Move to Mail's leading edge (between Docs and Mail), wait for the 200ms live-slot
  // reorder + 240ms FLIP animation, and continue firing dragover events to verify Mail
  // stays steadily shifted right without oscillating right and left.
  const leadingX = mailBox.x + 8;
  await page.mouse.move(leadingX, targetY, { steps: 10 });
  await page.waitForTimeout(480);

  await expect(page.locator('[data-tile-key="shortcut:work-notion"].dragging-placeholder')).toBeAttached();

  const shiftedPositions: number[] = [];
  const overlayLefts: number[] = [];
  for (let i = 0; i < 6; i += 1) {
    await page.mouse.move(leadingX + i * 10, targetY);
    await page.waitForTimeout(50);
    const left = await mailTile.evaluate((el) => Math.round(el.getBoundingClientRect().left));
    const overlayLeft = await page.evaluate(() => {
      const overlay = document.querySelector<HTMLElement>(".drag-overlay-tile");
      return overlay ? Math.round(parseFloat(overlay.style.left)) : Number.NaN;
    });
    shiftedPositions.push(left);
    overlayLefts.push(overlayLeft);
  }

  // Mail should remain steadily shifted right (zero right-left oscillation)
  // and the floating drag overlay must continue following the pointer.
  expect(Math.max(...shiftedPositions) - Math.min(...shiftedPositions)).toBeLessThanOrEqual(2);
  expect(shiftedPositions[0]).toBeGreaterThan(mailBox.x + 20);
  expect(overlayLefts[overlayLefts.length - 1]).toBeGreaterThan(overlayLefts[0] + 20);

  // Move slightly left into the gap between Docs and Notion placeholder and drop there
  await page.mouse.move(targetX, targetY);
  await page.waitForTimeout(60);
  await page.mouse.up();

  await expect.poll(async () => {
    return page.evaluate(() => {
      const raw = window.localStorage.getItem("snapTabState");
      const state = raw ? (JSON.parse(raw) as { state?: { pages?: Array<{ tileIds: string[] }> } }).state : null;
      return state?.pages?.[0]?.tileIds.slice(0, 3) ?? [];
    });
  }).toEqual(["docs", "work-notion", "mail"]);
});

test("dragging a shortcut on the main page keeps following the pointer after space opens", async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem(
      "snapTabState",
      JSON.stringify({
        state: {
          schemaVersion: 2,
          pages: [{ id: "page-1", tileIds: ["docs", "mail", "github", "work-folder"] }]
        },
        version: 2
      })
    );
  });
  await page.goto("/newtab.html");

  const docsTile = page.locator('[data-tile-key="shortcut:docs"]');
  const mailTile = page.locator('[data-tile-key="shortcut:mail"]');
  const githubTile = page.locator('[data-tile-key="shortcut:github"]');
  await expect(docsTile).toBeVisible();
  await expect(mailTile).toBeVisible();
  await expect(githubTile).toBeVisible();

  const docsBox = (await docsTile.boundingBox())!;
  const mailBox = (await mailTile.boundingBox())!;
  const githubBox = (await githubTile.boundingBox())!;
  const startX = docsBox.x + docsBox.width / 2;
  const startY = docsBox.y + docsBox.height / 2;
  const targetY = githubBox.y + githubBox.height / 2;

  await page.mouse.move(startX, startY);
  await page.mouse.down();

  // Drag onto GitHub's leading edge (between Mail and GitHub) and wait for space creation
  const leadingX = githubBox.x + 8;
  await page.mouse.move(leadingX, targetY, { steps: 12 });
  await page.waitForTimeout(480);

  await expect(page.locator('[data-tile-key="shortcut:docs"].dragging-placeholder')).toBeAttached();

  // Move across the newly opened placeholder slot (which sits at Mail's previous column)
  // and verify the floating drag overlay keeps following the pointer.
  const overlayLefts: number[] = [];
  for (let i = 0; i < 6; i += 1) {
    await page.mouse.move(mailBox.x + 10 + i * 10, targetY);
    await page.waitForTimeout(50);
    const overlayLeft = await page.evaluate(() => {
      const overlay = document.querySelector<HTMLElement>(".drag-overlay-tile");
      return overlay ? Math.round(parseFloat(overlay.style.left)) : Number.NaN;
    });
    overlayLefts.push(overlayLeft);
  }

  expect(Math.abs(overlayLefts[overlayLefts.length - 1] - (mailBox.x + 60))).toBeLessThanOrEqual(20);

  await page.mouse.up();

  await expect.poll(async () => {
    return page.evaluate(() => {
      const raw = window.localStorage.getItem("snapTabState");
      const state = raw ? (JSON.parse(raw) as { state?: { pages?: Array<{ tileIds: string[] }> } }).state : null;
      return state?.pages?.[0]?.tileIds.slice(0, 4) ?? [];
    });
  }).toEqual(["mail", "docs", "github", "work-folder"]);
});

test("dragging fallback and custom image icons from folder preserves icon size and follows pointer", async ({ page }) => {
  const iconPngBase64 = (await readFile("tests/fixtures/icon.png")).toString("base64");
  const customImageDataUrl = `data:image/png;base64,${iconPngBase64}`;

  await page.addInitScript((imgUrl: string) => {
    window.localStorage.setItem(
      "snapTabState",
      JSON.stringify({
        state: {
          schemaVersion: 2,
          tiles: {
            docs: {
              kind: "shortcut",
              id: "docs",
              title: "Docs",
              url: "https://docs.google.com",
              icon: { type: "fallback", label: "DC", background: "#4285f4" }
            },
            mail: {
              kind: "shortcut",
              id: "mail",
              title: "Gmail",
              url: "https://mail.google.com",
              icon: { type: "fallback", label: "GM", background: "#ea4335" }
            },
            "folder-init": {
              kind: "shortcut",
              id: "folder-init",
              title: "5A App",
              url: "https://5a.example.com",
              icon: { type: "fallback", label: "5A", background: "#334155" }
            },
            "folder-custom": {
              kind: "shortcut",
              id: "folder-custom",
              title: "Custom",
              url: "https://custom.example.com",
              icon: {
                type: "image",
                label: "CU",
                background: "#111827",
                imageDataUrl: imgUrl,
                imageMediaId: null,
                brandIconId: null
              }
            },
            "work-folder": {
              kind: "folder",
              id: "work-folder",
              title: "Work",
              icon: { type: "fallback", label: "W", background: "#64748b" },
              childIds: ["folder-init", "folder-custom"]
            }
          },
          pages: [{ id: "page-1", tileIds: ["docs", "mail", "work-folder"] }]
        },
        version: 2
      })
    );
  }, customImageDataUrl);

  await page.goto("/newtab.html");
  await page.locator('[data-tile-key="folder:work-folder"]').click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.waitForTimeout(320);

  // 1. Drag initial/fallback icon "5A" inside the folder and verify its overlay isn't shrunk
  const initTile = page.locator('.folder-item[data-tile-key="folder-init"]');
  const initIconBox = (await initTile.locator(".quick-link-icon").boundingBox())!;
  await page.mouse.move(initIconBox.x + initIconBox.width / 2, initIconBox.y + initIconBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(initIconBox.x + initIconBox.width / 2 + 40, initIconBox.y + initIconBox.height / 2 + 15, {
    steps: 6
  });
  await page.waitForTimeout(50);

  const initOverlayBox = await page.locator(".drag-overlay-tile .quick-link-icon").boundingBox();
  expect(initOverlayBox).not.toBeNull();
  expect(Math.abs(initOverlayBox!.width - initIconBox.width)).toBeLessThanOrEqual(4);
  expect(Math.abs(initOverlayBox!.height - initIconBox.height)).toBeLessThanOrEqual(4);
  await page.mouse.up();

  // 2. Drag custom image icon inside the folder and out onto the main grid, verifying
  // its overlay matches the circular icon size (not bloated) and follows the pointer.
  const customTile = page.locator('.folder-item[data-tile-key="folder-custom"]');
  const customIconBox = (await customTile.locator(".quick-link-icon").boundingBox())!;
  await page.mouse.move(customIconBox.x + customIconBox.width / 2, customIconBox.y + customIconBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(customIconBox.x + customIconBox.width / 2 + 30, customIconBox.y + customIconBox.height / 2 + 10, {
    steps: 6
  });
  await page.waitForTimeout(50);

  const customFolderOverlayBox = await page.locator(".drag-overlay-tile .quick-link-icon").boundingBox();
  expect(customFolderOverlayBox).not.toBeNull();
  expect(Math.abs(customFolderOverlayBox!.width - customIconBox.width)).toBeLessThanOrEqual(4);
  expect(Math.abs(customFolderOverlayBox!.height - customIconBox.height)).toBeLessThanOrEqual(4);

  // Drag out to backdrop and across the main grid
  await page.mouse.move(20, 20, { steps: 10 });
  await page.waitForTimeout(50);
  await page.mouse.move(24, 24);
  await expect(page.getByRole("dialog")).toBeHidden();

  const mailBox = (await page.locator('[data-tile-key="shortcut:mail"]').boundingBox())!;
  await page.mouse.move(mailBox.x + 8, mailBox.y + mailBox.height / 2, { steps: 10 });
  await page.waitForTimeout(100);
  const gridOverlayBefore = await page.evaluate(() => {
    const el = document.querySelector<HTMLElement>(".drag-overlay-tile");
    const icon = el?.querySelector<HTMLElement>(".quick-link-icon")?.getBoundingClientRect();
    return {
      left: el ? parseFloat(el.style.left) : NaN,
      iconWidth: icon?.width ?? 0,
      iconHeight: icon?.height ?? 0
    };
  });
  expect(gridOverlayBefore.iconWidth).toBeGreaterThanOrEqual(30);
  expect(gridOverlayBefore.iconWidth).toBeLessThanOrEqual(90);
  expect(Math.abs(gridOverlayBefore.iconWidth - gridOverlayBefore.iconHeight)).toBeLessThanOrEqual(2);

  await page.mouse.move(mailBox.x + 48, mailBox.y + mailBox.height / 2, { steps: 6 });
  await page.waitForTimeout(60);
  const gridOverlayAfterLeft = await page.evaluate(() => {
    const el = document.querySelector<HTMLElement>(".drag-overlay-tile");
    return el ? parseFloat(el.style.left) : NaN;
  });
  expect(gridOverlayAfterLeft).toBeGreaterThan(gridOverlayBefore.left + 20);
  await page.mouse.up();
});

test("dev root renders the New Tab Surface", async ({ page }) => {
  const pageErrors: Error[] = [];
  page.on("pageerror", (error) => pageErrors.push(error));

  await page.goto("/");

  await expect(page.getByRole("button", { name: "Open settings menu" })).toBeVisible();
  await expect(page.getByLabel(/Search .* with/i)).toBeVisible();
  await expect(page.getByLabel("Quick links")).toBeVisible();
  expect(pageErrors.map((error) => error.message)).toEqual([]);
});

test("root normalizes an invalid persisted search vertical", async ({ page }) => {
  const pageErrors: Error[] = [];
  page.on("pageerror", (error) => pageErrors.push(error));
  await page.addInitScript(() => {
    window.localStorage.setItem(
      "snapTabState",
      JSON.stringify({
        state: {
          schemaVersion: 2,
          canvas: {
            targetCellSize: 56,
            widgets: {
              search: {
                enabled: true,
                placement: { x: 10, y: 2, width: 11, height: 1, zIndex: 10 },
                settings: {
                  searchProvider: "google",
                  searchVertical: "all",
                  showProviderTabs: true,
                  showSearchMark: true,
                  opacity: 96,
                  radius: 100,
                  visual: {
                    showBackground: false,
                    backgroundColor: "#0f172a",
                    backgroundOpacity: 34,
                    showBorder: false,
                    borderColor: "#ffffff",
                    borderOpacity: 18,
                    radius: 18,
                    shadow: 18,
                    padding: 0
                  }
                }
              },
              shortcutGrid: {
                enabled: true,
                placement: { x: 10, y: 5, width: 13, height: 7, zIndex: 5 },
                settings: {
                  iconSize: 100,
                  columnSpacing: 100,
                  lineSpacing: 100,
                  showLabels: true,
                  showPageDots: true,
                  visual: {
                    showBackground: false,
                    backgroundColor: "#0f172a",
                    backgroundOpacity: 34,
                    showBorder: false,
                    borderColor: "#ffffff",
                    borderOpacity: 18,
                    radius: 18,
                    shadow: 18,
                    padding: 0
                  }
                }
              }
            }
          }
        },
        version: 2
      })
    );
  });

  await page.goto("/");

  await expect(page.getByLabel("Search Web with Google")).toBeVisible();
  expect(pageErrors.map((error) => error.message)).toEqual([]);
});

test("toolbar popup shell renders add shortcut form", async ({ page }) => {
  const pageErrors: Error[] = [];
  page.on("pageerror", (error) => pageErrors.push(error));
  await page.route("https://icon.horse/**", async (route) => {
    await route.fulfill({
      status: 200,
      headers: { "access-control-allow-origin": "*", "content-type": "image/png" },
      body: await readFile("tests/fixtures/icon.png")
    });
  });
  await page.addInitScript(() => {
    window.localStorage.setItem("snapTabState", JSON.stringify({ state: { schemaVersion: 2, themeId: "neon" }, version: 2 }));
    Object.assign(window, {
      chrome: {
        runtime: {},
        tabs: {
          query: (_queryInfo: { active: boolean; lastFocusedWindow: boolean }, callback: (tabs: Array<{ title: string; url: string; favIconUrl: string }>) => void) =>
            callback([{ title: "Example site", url: "https://example.com", favIconUrl: "https://example.com/favicon.ico" }])
        }
      }
    });
  });

  await page.goto("/popup.html");
  await page.waitForLoadState("networkidle");

  expect(pageErrors.map((error) => error.message)).toEqual([]);

  await expect(page.locator(".popup-root")).toHaveAttribute("data-theme", "neon");
  await expect(page.getByRole("heading", { name: "Add current site" })).toBeVisible();
  await expect(page.getByLabel("Title")).toHaveValue("Example site");
  await expect(page.getByLabel("URL")).toHaveValue("https://example.com");
  await expect(page.getByLabel("Icon color")).toHaveValue("#ffffff");
  await expect(page.locator(".icon-preview-card .quick-link-icon")).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(page.locator(".icon-preview-card .quick-link-icon")).toHaveCSS("color", "rgb(15, 23, 42)");
  await expect(page.getByRole("button", { name: "Add" })).toBeVisible();
});

test("toolbar popup fetches a high-resolution website icon automatically", async ({ page }) => {
  const iconBytes = await readFile("tests/fixtures/icon.png");
  let requestedIcon = "";

  await page.route("https://icon.horse/**", async (route) => {
    requestedIcon = route.request().url();
    await route.fulfill({
      status: 200,
      headers: { "access-control-allow-origin": "*", "content-type": "image/png" },
      body: iconBytes
    });
  });

  await page.addInitScript(() => {
    window.localStorage.setItem("snapTabState", JSON.stringify({ state: { schemaVersion: 2 }, version: 2 }));
    Object.assign(window, {
      chrome: {
        runtime: {},
        tabs: {
          query: (_queryInfo: unknown, callback: (tabs: Array<{ title: string; url: string }>) => void) =>
            callback([{ title: "Example site", url: "https://example.com/docs" }])
        }
      }
    });
  });

  await page.goto("/popup.html");

  // The tab's own favicon is replaced by the fetched, background-cleaned icon.
  await expect(page.locator(".icon-preview-card .quick-link-icon img")).toHaveAttribute("src", /^data:image\/png/);
  expect(requestedIcon).toBe("https://icon.horse/icon/example.com");
});

test("toolbar popup dark and light themes use distinct surfaces", async ({ page }) => {
  async function getPopupSurfaceColor(themeId: "dark" | "light") {
    await page.goto("/popup.html");
    await page.evaluate((nextThemeId) => {
      window.localStorage.setItem("snapTabState", JSON.stringify({ state: { schemaVersion: 2, themeId: nextThemeId }, version: 2 }));
    }, themeId);

    await page.reload();
    await expect(page.locator(".popup-root")).toHaveAttribute("data-theme", themeId);
    return page.locator(".popup-panel").evaluate((element) => window.getComputedStyle(element).backgroundColor);
  }

  const darkSurface = await getPopupSurfaceColor("dark");
  const lightSurface = await getPopupSurfaceColor("light");

  expect(darkSurface).not.toBe(lightSurface);
  expect(darkSurface).not.toContain("255, 255, 255");
  expect(lightSurface).toContain("255, 255, 255");
});

test("Search Widget edit frame wraps tabs and search bar", async ({ page }) => {
  await page.goto("/newtab.html");
  await page.getByRole("button", { name: "Turn on canvas edit mode" }).click();

  const frame = page.locator('[data-widget-id="search"]');
  const tabs = page.locator(".search-tabs");
  const searchBox = page.locator(".search-box");

  await expect(frame).toBeVisible();
  await expect(tabs).toBeVisible();
  await expect(searchBox).toBeVisible();

  const frameBox = await frame.boundingBox();
  const tabsBox = await tabs.boundingBox();
  const searchBoxBox = await searchBox.boundingBox();

  expect(frameBox).not.toBeNull();
  expect(tabsBox).not.toBeNull();
  expect(searchBoxBox).not.toBeNull();
  expect(frameBox!.y).toBeLessThanOrEqual(tabsBox!.y + 1);
  expect(frameBox!.y + frameBox!.height).toBeGreaterThanOrEqual(searchBoxBox!.y + searchBoxBox!.height - 1);
});

test("Weather and Date & Time typography scale with widget size", async ({ page }) => {
  await page.route("https://api.open-meteo.com/**", (route) =>
    route.fulfill({
      json: {
        current: {
          apparent_temperature: 22,
          is_day: 1,
          precipitation: 0,
          relative_humidity_2m: 50,
          temperature_2m: 21,
          weather_code: 0,
          wind_direction_10m: 90,
          wind_speed_10m: 5
        },
        current_units: {
          precipitation: "mm",
          temperature_2m: "°C",
          wind_speed_10m: "km/h"
        }
      }
    })
  );
  await page.goto("/newtab.html");

  async function measureWidgets(size: { weatherWidth: number; weatherHeight: number; clockWidth: number; clockHeight: number }) {
    await page.evaluate((nextState) => {
      window.localStorage.setItem("snapTabState", JSON.stringify({ state: nextState, version: 2 }));
    }, buildResponsiveWidgetState(size));
    await page.goto("/newtab.html");
    await page.waitForSelector(".weather-temp-group strong");
    await page.waitForSelector(".date-time-vertical strong");

    return page.evaluate(() => {
      const weatherTemperature = document.querySelector(".weather-temp-group strong");
      const weatherIcon = document.querySelector(".weather-icon");
      const clockDigit = document.querySelector(".date-time-vertical strong");
      if (!weatherTemperature || !weatherIcon || !clockDigit) {
        throw new Error("Responsive widgets did not render.");
      }

      return {
        clockFont: parseFloat(window.getComputedStyle(clockDigit).fontSize),
        clockDigitHeadroom: clockDigit.clientWidth - clockDigit.scrollWidth,
        weatherFont: parseFloat(window.getComputedStyle(weatherTemperature).fontSize),
        weatherIconWidth: weatherIcon.getBoundingClientRect().width
      };
    });
  }

  const small = await measureWidgets({ weatherWidth: 4, weatherHeight: 3, clockWidth: 4, clockHeight: 2 });
  const large = await measureWidgets({ weatherWidth: 10, weatherHeight: 7, clockWidth: 12, clockHeight: 5 });

  expect(small.weatherIconWidth).toBeGreaterThanOrEqual(40);
  expect(large.weatherIconWidth).toBeGreaterThan(small.weatherIconWidth + 30);
  expect(large.weatherFont).toBeGreaterThan(small.weatherFont + 20);
  expect(large.clockFont).toBeGreaterThan(small.clockFont + 20);
  expect(large.clockDigitHeadroom).toBeGreaterThanOrEqual(0);
});

test("Shortcut Page transitions keep icon size stable", async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem(
      "snapTabState",
      JSON.stringify({
        state: {
          schemaVersion: 2,
          canvas: {
            targetCellSize: 56,
            widgets: {
              shortcutGrid: {
                enabled: true,
                placement: { x: 9, y: 4, width: 10, height: 5, zIndex: 5 },
                settings: {
                  columnSpacing: 70,
                  iconSize: 150,
                  lineSpacing: 70,
                  showLabels: true,
                  showPageDots: true
                }
              }
            }
          },
          layout: {
            gridLayout: {
              columnSpacing: 100,
              columns: 6,
              iconSize: 100,
              lineSpacing: 100,
              mode: "custom",
              presetId: "2x6",
              rows: 2
            }
          }
        },
        version: 2
      })
    );
  });

  await page.goto("/newtab.html");
  await page.waitForSelector(".quick-link-icon");
  await page.waitForTimeout(350);

  const before = await page.locator(".quick-link-icon").first().boundingBox();
  expect(before).not.toBeNull();

  await page.locator(".shortcut-page-dots button").nth(1).click();
  const widths: number[] = [];
  for (let index = 0; index < 8; index += 1) {
    await page.waitForTimeout(30);
    const box = await page.locator(".quick-link-icon").first().boundingBox();
    if (box) {
      widths.push(box.width);
    }
  }

  expect(widths.length).toBeGreaterThan(0);
  expect(Math.max(...widths.map((width) => Math.abs(width - before!.width)))).toBeLessThanOrEqual(1);
});

test("shortcut grid wheel paging prevents default without passive-listener warnings", async ({ page }) => {
  const passiveWarnings: string[] = [];
  page.on("console", (message) => {
    if (message.text().includes("Unable to preventDefault inside passive event listener")) {
      passiveWarnings.push(message.text());
    }
  });

  await page.goto("/newtab.html");
  const widget = page.locator(".shortcut-grid-widget");
  await widget.dispatchEvent("wheel", { deltaY: 120, bubbles: true, cancelable: true });
  await expect(page.locator(".shortcut-page-dots button[aria-current='page']")).toHaveCount(1);
  expect(passiveWarnings).toEqual([]);
});

test("settings drawer renders backup controls", async ({ page }) => {
  await page.goto("/newtab.html");
  await page.getByRole("button", { name: "Open settings menu" }).click();

  await expect(page.getByRole("heading", { name: "Theme" })).toBeVisible();
  await expect(page.getByRole("radio", { name: /Neon/i })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Backup" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Export JSON backup" })).toBeVisible();
  await expect(page.getByLabel("Import JSON backup")).toBeVisible();
});

test("wallpaper upload accepts a GIF and renders it", async ({ page }) => {
  await page.goto("/newtab.html");
  await page.getByRole("button", { name: "Open settings menu" }).click();

  const gifBase64 = "R0lGODlhAQABAPAAAAAAAAAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==";
  await page.locator('label[aria-label="Upload wallpaper"] input[type="file"]').setInputFiles({
    name: "wallpaper.gif",
    mimeType: "image/gif",
    buffer: Buffer.from(gifBase64, "base64")
  });

  await expect(page.getByText("Wallpaper saved.")).toBeVisible();
  await expect(page.locator(".wallpaper-media")).toBeVisible();
});

test("legacy inline media migrates into asset storage", async ({ page }) => {
  const gifBase64 = "R0lGODlhAQABAPAAAAAAAAAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==";
  const dataUrl = `data:image/gif;base64,${gifBase64}`;

  await page.addInitScript((wallpaperValue: string) => {
    window.localStorage.setItem(
      "snapTabState",
      JSON.stringify({
        state: {
          schemaVersion: 2,
          wallpaper: { type: "dataUrl", value: wallpaperValue, mediaId: null, dim: 40, blur: 0 }
        },
        version: 2
      })
    );
  }, dataUrl);

  await page.goto("/newtab.html");
  await expect(page.locator(".wallpaper-media")).toBeVisible();

  await expect
    .poll(() =>
      page.evaluate(() => {
        const raw = window.localStorage.getItem("snapTabState");
        if (!raw) {
          return null;
        }

        const state = (JSON.parse(raw) as { state?: { wallpaper?: { value?: string | null; mediaId?: string | null } } })
          .state;
        return state?.wallpaper ?? null;
      })
    )
    .toMatchObject({ type: "image", value: null, mediaId: expect.any(String) });

  const storedAssetBytes = await page.evaluate(async () => {
    const raw = window.localStorage.getItem("snapTabState");
    const mediaId = raw
      ? ((JSON.parse(raw) as { state?: { wallpaper?: { mediaId?: string | null } } }).state?.wallpaper?.mediaId ?? null)
      : null;
    if (!mediaId) {
      return 0;
    }

    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("snapTabMedia", 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

    const asset = await new Promise<{ blob?: Blob } | undefined>((resolve, reject) => {
      const request = database.transaction("assets", "readonly").objectStore("assets").get(mediaId);
      request.onsuccess = () => resolve(request.result as { blob?: Blob } | undefined);
      request.onerror = () => reject(request.error);
    });

    return asset?.blob?.size ?? 0;
  });

  expect(storedAssetBytes).toBeGreaterThan(0);

  // Reloading proves the wallpaper now renders from IndexedDB alone, with no
  // inline data URL left in persisted state.
  await page.reload();
  await expect(page.locator(".wallpaper-media")).toBeVisible();
});

test("shortcut icon upload stores an asset and delete removes it", async ({ page }) => {
  const pngBase64 =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

  await page.goto("/newtab.html");
  await page.getByRole("button", { name: "Edit Docs" }).click();
  await page.locator('.icon-image-actions input[type="file"]').setInputFiles({
    name: "icon.png",
    mimeType: "image/png",
    buffer: Buffer.from(pngBase64, "base64")
  });

  // Uploading opens the crop studio; the icon is only used once the crop is applied.
  const studio = page.getByRole("dialog", { name: "Customize icon" });
  await expect(studio).toBeVisible();

  // Escape dismisses only the studio, not the shortcut dialog underneath it.
  await page.keyboard.press("Escape");
  await expect(studio).toBeHidden();
  await expect(page.getByRole("dialog", { name: "Edit shortcut" })).toBeVisible();

  await page.locator('.icon-image-actions input[type="file"]').setInputFiles({
    name: "icon.png",
    mimeType: "image/png",
    buffer: Buffer.from(pngBase64, "base64")
  });
  await expect(studio).toBeVisible();
  await studio.getByRole("button", { name: "Use icon" }).click();
  await expect(studio).toBeHidden();

  await page.getByRole("button", { name: "Save", exact: true }).click();

  await expect(page.locator('[data-tile-key="shortcut:docs"] .quick-link-icon img')).toBeVisible();

  const storedIcon = await page.evaluate(() => {
    const raw = window.localStorage.getItem("snapTabState");
    if (!raw) {
      return null;
    }

    const state = (JSON.parse(raw) as {
      state?: { tiles?: Record<string, { icon?: { imageMediaId?: string | null; imageDataUrl?: string | null } }> };
    }).state;
    return state?.tiles?.docs?.icon ?? null;
  });

  expect(storedIcon).toMatchObject({ imageDataUrl: null, imageMediaId: expect.any(String) });
  const mediaId = storedIcon?.imageMediaId ?? "";
  expect(mediaId).not.toBe("");

  // Changing the color keeps the image and recolors the tile behind it.
  await page.getByRole("button", { name: "Edit Docs" }).click();
  await page.getByLabel("Icon color").fill("#123456");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator('[data-tile-key="shortcut:docs"] .quick-link-icon img')).toBeVisible();
  await expect(page.locator('[data-tile-key="shortcut:docs"] .quick-link-icon')).toHaveCSS(
    "background-color",
    "rgb(18, 52, 86)"
  );

  await page.getByRole("button", { name: "Edit Docs" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.locator('[data-tile-key="shortcut:docs"]')).toHaveCount(0);

  await expect
    .poll(() =>
      page.evaluate(async (assetId) => {
        const database = await new Promise<IDBDatabase>((resolve, reject) => {
          const request = indexedDB.open("snapTabMedia", 1);
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        const asset = await new Promise<unknown>((resolve, reject) => {
          const request = database.transaction("assets", "readonly").objectStore("assets").get(assetId);
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
        return asset !== undefined;
      }, mediaId)
    )
    .toBe(false);
});

test("website icon fetch opens the studio and stores the cropped icon", async ({ page }) => {
  const iconBytes = await readFile("tests/fixtures/icon.png");
  let requestedIcon = "";

  await page.route("https://icon.horse/**", async (route) => {
    requestedIcon = route.request().url();
    await route.fulfill({
      status: 200,
      headers: { "access-control-allow-origin": "*", "content-type": "image/png" },
      body: iconBytes
    });
  });

  await page.goto("/newtab.html");
  await page.getByRole("button", { name: "Edit Docs" }).click();
  await page.getByRole("button", { name: "Use website icon" }).click();

  const studio = page.getByRole("dialog", { name: "Customize icon" });
  await expect(studio).toBeVisible();
  expect(requestedIcon).toBe("https://icon.horse/icon/docs.google.com");

  // Fetched icons start with background removal enabled; wait for the studio to settle, then
  // pick a palette background and apply the crop.
  await studio.getByRole("button", { name: "Background #f5a623" }).click();
  await expect(studio.getByRole("button", { name: "Use icon" })).toBeEnabled();
  await studio.getByRole("button", { name: "Use icon" }).click();
  await expect(studio).toBeHidden();

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator('[data-tile-key="shortcut:docs"] .quick-link-icon img')).toBeVisible();
  await expect(page.locator('[data-tile-key="shortcut:docs"] .quick-link-icon')).toHaveCSS(
    "background-color",
    "rgb(245, 166, 35)"
  );

  const storedIcon = await page.evaluate(() => {
    const raw = window.localStorage.getItem("snapTabState");
    if (!raw) {
      return null;
    }

    const state = (JSON.parse(raw) as {
      state?: { tiles?: Record<string, { icon?: { imageMediaId?: string | null; imageDataUrl?: string | null } }> };
    }).state;
    return state?.tiles?.docs?.icon ?? null;
  });

  expect(storedIcon).toMatchObject({ imageDataUrl: null, imageMediaId: expect.any(String) });
});

test("backup export embeds the stored wallpaper image", async ({ page }) => {
  const gifBase64 = "R0lGODlhAQABAPAAAAAAAAAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==";

  await page.goto("/newtab.html");
  await page.getByRole("button", { name: "Open settings menu" }).click();
  await page.locator('label[aria-label="Upload wallpaper"] input[type="file"]').setInputFiles({
    name: "wallpaper.gif",
    mimeType: "image/gif",
    buffer: Buffer.from(gifBase64, "base64")
  });
  await expect(page.getByText("Wallpaper saved.")).toBeVisible();

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export JSON backup" }).click();
  const download = await downloadPromise;
  const downloadPath = await download.path();
  expect(downloadPath).not.toBeNull();

  const backup = JSON.parse(await readFile(downloadPath!, "utf8")) as {
    wallpaper: { type: string; value: string | null; mediaId: string | null };
  };

  expect(backup.wallpaper.type).toBe("dataUrl");
  expect(backup.wallpaper.value).toMatch(/^data:image\/gif;base64,/);
  expect(backup.wallpaper.mediaId).toBeNull();
});

test("video wallpaper uploads, plays after reload, and is skipped in JSON backups", async ({ page }) => {
  const videoBytes = await readFile("tests/fixtures/wallpaper.webm");

  await page.goto("/newtab.html");
  await page.getByRole("button", { name: "Open settings menu" }).click();
  await page.locator('label[aria-label="Upload wallpaper"] input[type="file"]').setInputFiles({
    name: "wallpaper.webm",
    mimeType: "video/webm",
    buffer: videoBytes
  });

  await expect(page.getByText("Video wallpaper saved.")).toBeVisible();
  await expect(page.locator("video.wallpaper-media")).toBeVisible();

  await page.reload();
  await expect(page.locator("video.wallpaper-media")).toBeVisible();

  await page.getByRole("button", { name: "Open settings menu" }).click();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export JSON backup" }).click();
  const download = await downloadPromise;
  const downloadPath = await download.path();
  expect(downloadPath).not.toBeNull();

  const backup = JSON.parse(await readFile(downloadPath!, "utf8")) as { wallpaper: { type: string } };
  expect(backup.wallpaper.type).toBe("none");
  await expect(page.getByText("Video wallpapers are not included in JSON backups.")).toBeVisible();
});

function buildResponsiveWidgetState(size: { weatherWidth: number; weatherHeight: number; clockWidth: number; clockHeight: number }) {
  return {
    schemaVersion: 2,
    canvas: {
      targetCellSize: 56,
      widgets: {
        search: {
          enabled: false,
          placement: { x: 0, y: 0, width: 1, height: 1, zIndex: 1 }
        },
        shortcutGrid: {
          enabled: false,
          placement: { x: 0, y: 0, width: 1, height: 1, zIndex: 1 }
        },
        weather: {
          enabled: true,
          placement: { x: 1, y: 1, width: size.weatherWidth, height: size.weatherHeight, zIndex: 5 },
          settings: {
            displayMode: "expanded",
            latitude: 51.5072,
            locationName: "London",
            longitude: -0.1276,
            refreshMinutes: 10,
            showFeelsLike: true,
            showHumidity: true,
            showPrecipitation: true,
            showWind: true,
            units: "celsius"
          }
        },
        dateTime: {
          enabled: true,
          placement: { x: 14, y: 1, width: size.clockWidth, height: size.clockHeight, zIndex: 6 },
          settings: {
            clockMode: "verticalClock",
            dateMode: "long",
            dateOrder: "DMY",
            hourColor: "#f8fafc",
            minuteColor: "#7dd3fc",
            padDate: true,
            padHour: true,
            secondColor: "#fde68a",
            shortSeparator: "dots",
            showOrdinalDay: true,
            showSeconds: true,
            showWeekNumber: false,
            showWeekday: true,
            timeFormat: "twentyFourHour",
            timezone: "auto"
          }
        }
      }
    },
    layout: {
      gridLayout: {
        columnSpacing: 100,
        columns: 6,
        iconSize: 100,
        lineSpacing: 100,
        mode: "preset",
        presetId: "2x6",
        rows: 2
      }
    },
    pages: [{ id: "page-1", tileIds: [] }],
    tiles: {},
    wallpaper: { type: "none", value: null, mediaId: null, dim: 40, blur: 0 }
  };
}
