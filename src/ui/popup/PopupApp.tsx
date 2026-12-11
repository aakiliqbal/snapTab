import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from "react";
import { useShallow } from "zustand/react/shallow";
import { findBrandIconRecommendations, type BrandIcon } from "../../domain/brandIcons";
import { emptyShortcutDraft, type ShortcutDraft } from "../../domain/drafts";
import { applyRecommendedIcon, createShortcutFromDraft, upsertShortcut } from "../../domain/tabOperations";
import { awaitPendingStorageWrite } from "../../infrastructure/extensionStorage";
import { removeImageBackground } from "../../infrastructure/imageProcessing";
import { createImageAssetFromDataUrl } from "../../infrastructure/mediaAssets";
import { deleteMediaAsset } from "../../infrastructure/mediaStore";
import { fetchSiteIcon } from "../../infrastructure/siteIcons";
import { useTabStore } from "../../stores/useTabStore";
import { useHydrationStore } from "../../stores/useHydrationStore";
import { getThemePreset, isThemeId, type ThemeId } from "../../domain/themes";
import type { TabState } from "../../domain/tabState";
import { ShortcutForm } from "../shortcut-editor";

const storageKey = "snapTabState";
const legacyStorageKey = ["in", "fi", "TabState"].join("");

type ActiveTab = {
  title?: string;
  url?: string;
  favIconUrl?: string;
};

export function PopupApp() {
  const tabState = useTabStore(
    useShallow(
      (state): TabState => ({
        canvas: state.canvas,
        layout: state.layout,
        pages: state.pages,
        schemaVersion: state.schemaVersion,
        searchProvider: state.searchProvider,
        themeId: state.themeId,
        tiles: state.tiles,
        wallpaper: state.wallpaper,
        widgetOpacity: state.widgetOpacity
      })
    )
  );
  const hasHydrated = useHydrationStore((state) => state.hasHydrated);
  const hydrationError = useHydrationStore((state) => state.hydrationError);
  const updateState = useTabStore((state) => state.updateState);
  const popupThemeId = usePopupThemeId(tabState.themeId);
  const theme = getThemePreset(popupThemeId);
  const { draft, message, setDraft, setMessage } = useCurrentTabShortcutDraft();
  const iconRecommendations = useMemo(() => findBrandIconRecommendations(draft.title, draft.url), [draft.title, draft.url]);

  usePopupBodyClass();

  function chooseRecommendedIcon(icon: BrandIcon) {
    setDraft((currentDraft) => applyRecommendedIcon(currentDraft, icon));
  }

  async function saveShortcut(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!hasHydrated) {
      setMessage(hydrationError ?? "SnapTab is still loading. Try again in a moment.");
      return;
    }

    let nextDraft = draft;
    let createdMediaId: string | null = null;

    if (draft.iconImageDataUrl?.startsWith("data:")) {
      try {
        const asset = await createImageAssetFromDataUrl(draft.iconImageDataUrl);
        createdMediaId = asset.id;
        nextDraft = { ...draft, iconImageDataUrl: null, iconMediaId: asset.id };
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Could not save that icon.");
        return;
      }
    }

    const shortcut = createShortcutFromDraft(nextDraft);
    if (!shortcut) {
      if (createdMediaId) {
        void deleteMediaAsset(createdMediaId).catch(() => {});
      }
      setMessage("Add a title and URL before saving.");
      return;
    }

    const previousState = useTabStore.getState();
    updateState((state) => upsertShortcut(state, shortcut, nextDraft));
    const writeError = await awaitPendingStorageWrite();
    if (writeError) {
      const currentStore = useTabStore.getState();
      currentStore.replaceState(previousState);
      await awaitPendingStorageWrite();
      if (createdMediaId) {
        void deleteMediaAsset(createdMediaId).catch(() => {});
      }
      setMessage("Could not save to SnapTab. Try again.");
      return;
    }

    setMessage("Saved to SnapTab.");
    window.setTimeout(() => window.close(), 550);
  }

  return (
    <main className="popup-root" data-theme={theme.id} style={theme.tokens as CSSProperties}>
      <section className="quick-link-modal popup-panel" aria-labelledby="popup-title">
        <div className="modal-header">
          <div>
            <h1 id="popup-title">Add current site</h1>
            <p>{hydrationError ?? message}</p>
          </div>
        </div>
        <ShortcutForm
          draft={draft}
          iconRecommendations={iconRecommendations}
          onApplyRecommendedIcon={chooseRecommendedIcon}
          onCancel={() => window.close()}
          onChangeDraft={setDraft}
          onSave={saveShortcut}
          saveLabel={hydrationError ? "Unavailable" : hasHydrated ? "Add" : "Loading..."}
        />
      </section>
    </main>
  );
}

function usePopupBodyClass() {
  useEffect(() => {
    document.body.classList.add("popup-body");
    return () => document.body.classList.remove("popup-body");
  }, []);
}

function usePopupThemeId(tabStateThemeId: ThemeId) {
  const [popupThemeId, setPopupThemeId] = useState<ThemeId>(tabStateThemeId);

  useEffect(() => {
    let isMounted = true;

    readStoredThemeId().then((themeId) => {
      if (isMounted && themeId) {
        setPopupThemeId(themeId);
      }
    });

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    setPopupThemeId(tabStateThemeId);
  }, [tabStateThemeId]);

  return popupThemeId;
}

function useCurrentTabShortcutDraft() {
  const [draft, setDraft] = useState<ShortcutDraft>({ ...emptyShortcutDraft });
  const [message, setMessage] = useState("Loading current tab...");

  useEffect(() => {
    let isMounted = true;

    getActiveTab().then((tab) => {
      if (!isMounted) {
        return;
      }

      const url = tab?.url ?? "";
      const title = tab?.title?.trim() || getTitleFromUrl(url);
      const favIconUrl = tab?.favIconUrl ?? null;
      setDraft({
        ...emptyShortcutDraft,
        title,
        url,
        iconLabel: title.slice(0, 2).toUpperCase(),
        iconImageDataUrl: favIconUrl
      });
      setMessage(url ? "Review and save this site to SnapTab." : "Could not read the current tab URL.");

      if (url) {
        void fetchHighResolutionIcon(url, favIconUrl);
      }
    });

    /**
     * Replaces the tab's small favicon with a high-resolution icon from
     * icon.horse. The original favicon stays until the bigger picture is
     * ready, and anything the user changes in the meantime wins.
     */
    async function fetchHighResolutionIcon(url: string, favIconUrl: string | null) {
      try {
        setMessage("Finding a high-resolution icon...");
        const fetched = await fetchSiteIcon(url);

        // Google's fallback cannot be read into a canvas, so keep the tab favicon.
        if (!isMounted || !fetched.editable) {
          if (isMounted) {
            setMessage("Review and save this site to SnapTab.");
          }
          return;
        }

        let imageDataUrl = fetched.dataUrl;
        try {
          imageDataUrl = await removeImageBackground(imageDataUrl, 512);
        } catch {
          // Keep the fetched icon as-is when its pixels cannot be read back.
        }
        if (!isMounted) {
          return;
        }

        setDraft((currentDraft) => {
          const untouched = currentDraft.url === url && currentDraft.iconImageDataUrl === favIconUrl && !currentDraft.brandIconId;
          if (!untouched) {
            return currentDraft;
          }

          return { ...currentDraft, iconImageDataUrl: imageDataUrl, iconMediaId: null, brandIconId: null };
        });
        setMessage("Using the website's high-resolution icon.");
      } catch {
        // The tab's own favicon stays in place.
        if (isMounted) {
          setMessage("Review and save this site to SnapTab.");
        }
      }
    }

    return () => {
      isMounted = false;
    };
  }, []);

  return { draft, message, setDraft, setMessage };
}

function readStoredThemeId(): Promise<ThemeId | null> {
  const chromeLocal = typeof chrome !== "undefined" ? chrome.storage?.local : undefined;

  if (chromeLocal) {
    return new Promise((resolve) => {
      chromeLocal.get([storageKey, legacyStorageKey], (items) => {
        const error = typeof chrome !== "undefined" ? chrome.runtime?.lastError : undefined;
        if (error || !items) {
          resolve(null);
          return;
        }

        resolve(extractThemeId(items[storageKey] ?? items[legacyStorageKey]));
      });
    });
  }

  return Promise.resolve(extractThemeId(window.localStorage.getItem(storageKey) ?? window.localStorage.getItem(legacyStorageKey)));
}

function extractThemeId(value: unknown): ThemeId | null {
  const parsed = typeof value === "string" ? parseStoredValue(value) : value;
  if (!isRecord(parsed)) {
    return null;
  }

  const state = isRecord(parsed.state) ? parsed.state : parsed;
  return isThemeId(state.themeId) ? state.themeId : null;
}

function parseStoredValue(value: string): unknown {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function getActiveTab(): Promise<ActiveTab | null> {
  const tabs = typeof chrome !== "undefined" ? chrome.tabs : undefined;
  const runtime = typeof chrome !== "undefined" ? chrome.runtime : undefined;
  if (!tabs?.query) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    tabs.query({ active: true, lastFocusedWindow: true }, (activeTabs) => {
      if (runtime?.lastError) {
        resolve(null);
        return;
      }

      resolve(activeTabs[0] ?? null);
    });
  });
}

function getTitleFromUrl(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "") || "Current site";
  } catch {
    return "Current site";
  }
}
