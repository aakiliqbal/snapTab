import { useEffect, useMemo, useRef, useState } from "react";
import type { WidgetVisualSettings } from "../../../domain/canvas";
import type { WidgetManifest } from "../../../domain/widgetContract";
import type { ThemePreset } from "../../../domain/themes";
import { getWidgetSurfaceStyle } from "../widgetSurface";
import { createWidgetHostBridge } from "./hostBridge";
import { isWidgetToHostMessage, WIDGET_SDK_PROTOCOL, type HostToWidgetMessage } from "./protocol";

type IFrameWidgetHostProps = {
  manifest: WidgetManifest;
  mode?: "widget" | "settings";
  srcUrl?: string;
  enabled?: boolean;
  settings: Record<string, unknown> & { visual: WidgetVisualSettings };
  theme: ThemePreset;
  onUpdateSettings: (patch: Record<string, unknown>) => void;
};

const AUDIO_CHANNEL_NAME = "snaptab:widget-audio";
let hostInstanceCounter = 0;

function stripHostVisualSettings(
  settings: Record<string, unknown> & { visual: WidgetVisualSettings }
): Record<string, unknown> {
  const { visual: _visual, ...widgetSettings } = settings;
  return widgetSettings;
}

export function IFrameWidgetHost({
  manifest,
  mode = "widget",
  srcUrl,
  enabled = true,
  settings,
  theme,
  onUpdateSettings
}: IFrameWidgetHostProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reportedHeight, setReportedHeight] = useState<number | null>(mode === "settings" ? 260 : null);
  const entryUrl = srcUrl ?? (mode === "settings" ? manifest.entry?.settingsUrl : manifest.entry?.url);
  const expectedOrigin = useMemo(() => {
    if (!entryUrl) return null;
    try {
      return new URL(entryUrl).origin;
    } catch {
      return null;
    }
  }, [entryUrl]);
  const permissionsKey = useMemo(
    () =>
      JSON.stringify({
        id: manifest.id,
        storage: manifest.permissions.storage,
        networkOrigins: manifest.permissions.networkOrigins ?? [],
        userDefinedOrigins: Boolean(manifest.permissions.userDefinedOrigins)
      }),
    [manifest.id, manifest.permissions.networkOrigins, manifest.permissions.storage, manifest.permissions.userDefinedOrigins]
  );
  const bridge = useMemo(() => createWidgetHostBridge(manifest), [permissionsKey]);
  const bridgeRef = useRef(bridge);
  bridgeRef.current = bridge;

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const updateSettingsRef = useRef(onUpdateSettings);
  updateSettingsRef.current = onUpdateSettings;
  const isReadyRef = useRef(false);
  const audioInstanceIdRef = useRef<string | null>(null);
  if (!audioInstanceIdRef.current) {
    hostInstanceCounter += 1;
    audioInstanceIdRef.current = `host-${Date.now()}-${hostInstanceCounter}-${Math.random().toString(16).slice(2, 8)}`;
  }
  const lastEntryUrlRef = useRef<string | undefined>(undefined);
  const lastSettingsJsonRef = useRef<string | null>(null);
  const lastThemeJsonRef = useRef<string | null>(null);

  const surfaceStyle = getWidgetSurfaceStyle(settings);

  useEffect(() => {
    if (!entryUrl || !expectedOrigin) {
      return;
    }

    // Only reset readiness when the actual iframe src URL changes — never on
    // placement/drag/resize re-renders where the already-loaded iframe won't re-send READY.
    if (lastEntryUrlRef.current !== entryUrl) {
      lastEntryUrlRef.current = entryUrl;
      isReadyRef.current = false;
      lastSettingsJsonRef.current = null;
      lastThemeJsonRef.current = null;
      setIsReady(false);
      setLoadFailed(false);
    }

    const postToWidget = (message: HostToWidgetMessage, targetOrigin = "*") => {
      iframeRef.current?.contentWindow?.postMessage(message, targetOrigin);
    };

    const audioInstanceId = audioInstanceIdRef.current!;
    const audioChannel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(AUDIO_CHANNEL_NAME) : null;
    if (audioChannel) {
      audioChannel.addEventListener("message", (bcEvent: MessageEvent) => {
        const data = bcEvent.data as { type?: string; widgetId?: string; instanceId?: string } | null;
        if (
          data?.type === "AUDIO_CLAIM" &&
          data.widgetId === manifest.id &&
          data.instanceId !== audioInstanceId &&
          isReadyRef.current
        ) {
          postToWidget({ protocol: WIDGET_SDK_PROTOCOL, type: "AUDIO_PAUSE" });
        }
      });
    }

    const handleMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) {
        return;
      }

      // Sandboxed iframes without `allow-same-origin` always have opaque origin "null".
      // Matching `event.source` against this frame's exact contentWindow isolates the sender.
      if (event.origin !== "null" && event.origin !== expectedOrigin) {
        return;
      }

      if (!isWidgetToHostMessage(event.data)) {
        return;
      }

      const replyOrigin = event.origin === "null" ? "*" : expectedOrigin;
      const activeBridge = bridgeRef.current;

      const replyOk = (requestId: string, result?: unknown) => {
        postToWidget({ protocol: WIDGET_SDK_PROTOCOL, type: "RPC_RESPONSE", requestId, ok: true, result }, replyOrigin);
      };

      const replyError = (requestId: string, error: unknown) => {
        postToWidget(
          {
            protocol: WIDGET_SDK_PROTOCOL,
            type: "RPC_RESPONSE",
            requestId,
            ok: false,
            error: error instanceof Error ? error.message : String(error ?? "Host request failed.")
          },
          replyOrigin
        );
      };

      const msg = event.data;
      switch (msg.type) {
        case "READY": {
          const initSettings = stripHostVisualSettings(settingsRef.current);
          const initEnabled = enabledRef.current;
          const initTheme = { id: themeRef.current.id, tokens: { ...themeRef.current.tokens } };
          lastSettingsJsonRef.current = JSON.stringify({ enabled: initEnabled, settings: initSettings });
          lastThemeJsonRef.current = JSON.stringify(initTheme);
          isReadyRef.current = true;
          setIsReady(true);
          void activeBridge.storageSnapshot().then((storageSnapshot) => {
            postToWidget(
              {
                protocol: WIDGET_SDK_PROTOCOL,
                type: "INIT",
                payload: {
                  widgetId: manifest.id,
                  mode,
                  enabled: initEnabled,
                  settings: initSettings,
                  theme: initTheme,
                  locale: typeof navigator !== "undefined" ? navigator.language : "en-US",
                  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
                  storageSnapshot
                }
              },
              replyOrigin
            );
          });
          break;
        }
        case "STORAGE_GET": {
          activeBridge.storageGet(msg.key).then((result) => replyOk(msg.requestId, result), (err) => replyError(msg.requestId, err));
          break;
        }
        case "STORAGE_SET": {
          activeBridge.storageSet(msg.key, msg.value).then(() => replyOk(msg.requestId), (err) => replyError(msg.requestId, err));
          break;
        }
        case "STORAGE_DELETE": {
          activeBridge.storageDelete(msg.key).then(() => replyOk(msg.requestId), (err) => replyError(msg.requestId, err));
          break;
        }
        case "HTTP_FETCH": {
          activeBridge
            .httpFetch(msg.url, { responseType: msg.responseType })
            .then((response) =>
              postToWidget(
                {
                  protocol: WIDGET_SDK_PROTOCOL,
                  type: "RPC_RESPONSE",
                  requestId: msg.requestId,
                  ok: response.ok,
                  result: response.data ?? response.text,
                  ...(response.error ? { error: response.error } : {})
                },
                replyOrigin
              )
            )
            .catch((err) => replyError(msg.requestId, err));
          break;
        }
        case "FEED_FETCH": {
          const feeds = Array.isArray(msg.feeds) ? msg.feeds : [];
          activeBridge
            .fetchFeeds(feeds, msg.options)
            .then((result) => replyOk(msg.requestId, result), (err) => replyError(msg.requestId, err));
          break;
        }
        case "CHECK_FEED": {
          activeBridge
            .checkFeed(msg.feed)
            .then((result) => replyOk(msg.requestId, result), (err) => replyError(msg.requestId, err));
          break;
        }
        case "REQUEST_PERMISSIONS": {
          const urls = Array.isArray(msg.urls) ? msg.urls : [];
          activeBridge
            .requestHostPermissions(urls)
            .then((result) => replyOk(msg.requestId, result), (err) => replyError(msg.requestId, err));
          break;
        }
        case "CHECK_PERMISSIONS": {
          const urls = Array.isArray(msg.urls) ? msg.urls : [];
          activeBridge
            .checkHostPermissions(urls)
            .then((result) => replyOk(msg.requestId, result), (err) => replyError(msg.requestId, err));
          break;
        }
        case "DOWNLOAD_FILE": {
          if (typeof msg.filename === "string" && typeof msg.content === "string") {
            activeBridge.downloadTextFile(msg.filename, msg.content, msg.mimeType);
          }
          break;
        }
        case "UPDATE_SETTINGS": {
          if (msg.patch && typeof msg.patch === "object") {
            updateSettingsRef.current(msg.patch);
          }
          break;
        }
        case "OPEN_URL": {
          activeBridge.openSafeUrl(msg.url);
          break;
        }
        case "AUDIO_CLAIM": {
          audioChannel?.postMessage({
            type: "AUDIO_CLAIM",
            widgetId: manifest.id,
            instanceId: audioInstanceId
          });
          break;
        }
        case "NOTIFY_HEIGHT": {
          if (typeof msg.height === "number" && Number.isFinite(msg.height) && msg.height > 20 && msg.height < 2400) {
            setReportedHeight(Math.round(msg.height));
          }
          break;
        }
      }
    };

    window.addEventListener("message", handleMessage);
    const timeout = window.setTimeout(() => {
      if (!isReadyRef.current) {
        setLoadFailed(true);
      }
    }, 10_000);

    return () => {
      window.removeEventListener("message", handleMessage);
      window.clearTimeout(timeout);
      audioChannel?.close();
    };
  }, [entryUrl, expectedOrigin, manifest.id, mode]);

  useEffect(() => {
    if (!isReady || !expectedOrigin) {
      return;
    }

    const nextSettings = stripHostVisualSettings(settings);
    const nextJson = JSON.stringify({ enabled, settings: nextSettings });
    if (nextJson === lastSettingsJsonRef.current) {
      return;
    }
    lastSettingsJsonRef.current = nextJson;

    iframeRef.current?.contentWindow?.postMessage(
      {
        protocol: WIDGET_SDK_PROTOCOL,
        type: "SETTINGS_CHANGED",
        settings: nextSettings,
        enabled
      } satisfies HostToWidgetMessage,
      "*"
    );
  }, [enabled, expectedOrigin, isReady, settings]);

  useEffect(() => {
    if (!isReady || !expectedOrigin) {
      return;
    }

    const nextTheme = { id: theme.id, tokens: { ...theme.tokens } };
    const nextJson = JSON.stringify(nextTheme);
    if (nextJson === lastThemeJsonRef.current) {
      return;
    }
    lastThemeJsonRef.current = nextJson;

    iframeRef.current?.contentWindow?.postMessage(
      {
        protocol: WIDGET_SDK_PROTOCOL,
        type: "THEME_CHANGED",
        theme: nextTheme
      } satisfies HostToWidgetMessage,
      "*"
    );
  }, [expectedOrigin, isReady, theme]);

  if (!entryUrl) {
    return (
      <section className="widget-surface widget-fallback" style={surfaceStyle}>
        <strong>{manifest.name}</strong>
        <span>Missing widget entry URL.</span>
      </section>
    );
  }

  if (mode === "settings") {
    return (
      <div
        className="iframe-settings-shell"
        style={{ height: reportedHeight ? `${Math.min(540, Math.max(120, reportedHeight))}px` : "280px" }}
      >
        {!isReady && loadFailed ? (
          <div className="widget-fallback-message">
            <span>Settings panel did not respond from {expectedOrigin}.</span>
          </div>
        ) : null}
        <iframe
          className={`iframe-widget-frame${isReady ? " ready" : ""}`}
          referrerPolicy="no-referrer"
          sandbox="allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox"
          src={entryUrl}
          title={`${manifest.name} settings`}
          ref={iframeRef}
        />
      </div>
    );
  }

  return (
    <section
      className="widget-surface iframe-widget-surface"
      aria-label={manifest.name}
      style={surfaceStyle}
    >
      {!isReady && loadFailed ? (
        <div className="widget-fallback-message">
          <strong>{manifest.name}</strong>
          <span>Widget did not respond from {expectedOrigin}.</span>
        </div>
      ) : null}
      <iframe
        className={`iframe-widget-frame${isReady ? " ready" : ""}`}
        loading="lazy"
        referrerPolicy="no-referrer"
        sandbox="allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox"
        src={entryUrl}
        title={manifest.name}
        ref={iframeRef}
      />
    </section>
  );
}
