/**
 * Drop-in zero-dependency SDK for third-party SnapTab iframe widgets.
 * Copy this file into any external widget repo (React, Vue, Svelte, or vanilla TS/JS).
 */

export const WIDGET_SDK_PROTOCOL = "snaptab:widget:v1" as const;

export type SnapTabTheme = {
  id: string;
  tokens: Record<string, string>;
};

export type SnapTabFeedConfig = {
  id: string;
  title: string;
  url: string;
};

export type SnapTabFeedItem = {
  id: string;
  feedId: string;
  feedTitle: string;
  title: string;
  link: string;
  snippet?: string;
  publishedAt?: string;
  author?: string;
  imageUrl?: string;
};

export type SnapTabFeedResult = {
  items: SnapTabFeedItem[];
  failures: Array<{ feedId: string; title: string; message: string }>;
};

export type SnapTabInitContext = {
  widgetId: string;
  mode: "widget" | "settings";
  enabled: boolean;
  settings: Record<string, unknown>;
  theme: SnapTabTheme;
  locale: string;
  timezone: string;
  storageSnapshot: Record<string, unknown>;
};

type PendingRequest = {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
};

export function createSnapTabWidgetClient() {
  const pending = new Map<string, PendingRequest>();
  const settingsListeners = new Set<(settings: Record<string, unknown>, enabled?: boolean) => void>();
  const themeListeners = new Set<(theme: SnapTabTheme) => void>();
  const audioPauseListeners = new Set<() => void>();
  let initResolver: ((context: SnapTabInitContext) => void) | null = null;
  let counter = 0;

  const readyPromise = new Promise<SnapTabInitContext>((resolve) => {
    initResolver = resolve;
  });

  function applyThemeTokens(theme: SnapTabTheme) {
    const root = document.documentElement;
    root.dataset.theme = theme.id;
    for (const [key, value] of Object.entries(theme.tokens)) {
      root.style.setProperty(key, value);
    }
  }

  window.addEventListener("message", (event: MessageEvent) => {
    if (event.source !== window.parent) {
      return;
    }

    const data = event.data;
    if (!data || typeof data !== "object" || data.protocol !== WIDGET_SDK_PROTOCOL) {
      return;
    }

    if (data.type === "INIT") {
      applyThemeTokens(data.payload.theme);
      initResolver?.(data.payload);
      initResolver = null;
      return;
    }

    if (data.type === "SETTINGS_CHANGED") {
      settingsListeners.forEach((listener) => listener(data.settings, data.enabled));
      return;
    }

    if (data.type === "THEME_CHANGED") {
      applyThemeTokens(data.theme);
      themeListeners.forEach((listener) => listener(data.theme));
      return;
    }

    if (data.type === "AUDIO_PAUSE") {
      audioPauseListeners.forEach((listener) => listener());
      return;
    }

    if (data.type === "RPC_RESPONSE" && typeof data.requestId === "string") {
      const request = pending.get(data.requestId);
      if (!request) return;
      pending.delete(data.requestId);
      if (data.ok) {
        request.resolve(data.result);
      } else {
        request.reject(new Error(typeof data.error === "string" ? data.error : "Host request failed."));
      }
    }
  });

  function rpc<T = unknown>(payload: Record<string, unknown>): Promise<T> {
    const requestId = `req-${Date.now()}-${(counter += 1)}`;
    return new Promise<T>((resolve, reject) => {
      pending.set(requestId, {
        resolve: (value) => resolve(value as T),
        reject
      });
      window.parent.postMessage({ protocol: WIDGET_SDK_PROTOCOL, requestId, ...payload }, "*");
    });
  }

  window.parent.postMessage({ protocol: WIDGET_SDK_PROTOCOL, type: "READY" }, "*");

  return {
    ready: readyPromise,
    storage: {
      get: <T = unknown>(key: string) => rpc<T | undefined>({ type: "STORAGE_GET", key }),
      set: (key: string, value: unknown) => rpc<void>({ type: "STORAGE_SET", key, value }),
      delete: (key: string) => rpc<void>({ type: "STORAGE_DELETE", key })
    },
    http: {
      fetchText: (url: string) => rpc<string>({ type: "HTTP_FETCH", url, responseType: "text" }),
      fetchJson: <T = unknown>(url: string) => rpc<T>({ type: "HTTP_FETCH", url, responseType: "json" })
    },
    feeds: {
      fetch: (
        feeds: SnapTabFeedConfig[],
        options: { maxItems: number; maxItemsPerFeed: number; refreshMinutes: number; forceRefresh?: boolean }
      ) => rpc<SnapTabFeedResult>({ type: "FEED_FETCH", feeds, options }),
      check: (feed: SnapTabFeedConfig) =>
        rpc<{ ok: true; title?: string } | { ok: false; message: string }>({ type: "CHECK_FEED", feed })
    },
    permissions: {
      request: (urls: string[]) => rpc<{ granted: number; denied: number }>({ type: "REQUEST_PERMISSIONS", urls }),
      check: (urls: string[]) => rpc<{ granted: number; denied: number }>({ type: "CHECK_PERMISSIONS", urls })
    },
    downloadFile: (filename: string, content: string, mimeType = "text/plain") => {
      window.parent.postMessage({ protocol: WIDGET_SDK_PROTOCOL, type: "DOWNLOAD_FILE", filename, content, mimeType }, "*");
    },
    updateSettings: (patch: Record<string, unknown>) => {
      window.parent.postMessage({ protocol: WIDGET_SDK_PROTOCOL, type: "UPDATE_SETTINGS", patch }, "*");
    },
    openUrl: (url: string) => {
      window.parent.postMessage({ protocol: WIDGET_SDK_PROTOCOL, type: "OPEN_URL", url }, "*");
    },
    claimAudio: () => {
      window.parent.postMessage({ protocol: WIDGET_SDK_PROTOCOL, type: "AUDIO_CLAIM" }, "*");
    },
    notifyHeight: (height: number) => {
      window.parent.postMessage({ protocol: WIDGET_SDK_PROTOCOL, type: "NOTIFY_HEIGHT", height }, "*");
    },
    onSettingsChange: (listener: (settings: Record<string, unknown>, enabled?: boolean) => void) => {
      settingsListeners.add(listener);
      return () => settingsListeners.delete(listener);
    },
    onThemeChange: (listener: (theme: SnapTabTheme) => void) => {
      themeListeners.add(listener);
      return () => themeListeners.delete(listener);
    },
    onAudioPause: (listener: () => void) => {
      audioPauseListeners.add(listener);
      return () => audioPauseListeners.delete(listener);
    }
  };
}
