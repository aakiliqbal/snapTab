export const WIDGET_SDK_PROTOCOL = "snaptab:widget:v1" as const;

export type WidgetInitPayload = {
  widgetId: string;
  mode: "widget" | "settings";
  enabled: boolean;
  settings: Record<string, unknown>;
  theme: {
    id: string;
    tokens: Record<string, string>;
  };
  locale: string;
  timezone: string;
  storageSnapshot: Record<string, unknown>;
};

export type HostToWidgetMessage =
  | { protocol: typeof WIDGET_SDK_PROTOCOL; type: "INIT"; payload: WidgetInitPayload }
  | { protocol: typeof WIDGET_SDK_PROTOCOL; type: "SETTINGS_CHANGED"; settings: Record<string, unknown>; enabled?: boolean }
  | { protocol: typeof WIDGET_SDK_PROTOCOL; type: "THEME_CHANGED"; theme: { id: string; tokens: Record<string, string> } }
  | { protocol: typeof WIDGET_SDK_PROTOCOL; type: "VISIBILITY_CHANGED"; visible: boolean }
  | { protocol: typeof WIDGET_SDK_PROTOCOL; type: "AUDIO_PAUSE" }
  | { protocol: typeof WIDGET_SDK_PROTOCOL; type: "RPC_RESPONSE"; requestId: string; ok: boolean; result?: unknown; error?: string };

export type FeedRequestItem = {
  id: string;
  title: string;
  url: string;
};

export type WidgetToHostMessage =
  | { protocol: typeof WIDGET_SDK_PROTOCOL; type: "READY" }
  | { protocol: typeof WIDGET_SDK_PROTOCOL; type: "STORAGE_GET"; requestId: string; key: string }
  | { protocol: typeof WIDGET_SDK_PROTOCOL; type: "STORAGE_SET"; requestId: string; key: string; value: unknown }
  | { protocol: typeof WIDGET_SDK_PROTOCOL; type: "STORAGE_DELETE"; requestId: string; key: string }
  | { protocol: typeof WIDGET_SDK_PROTOCOL; type: "HTTP_FETCH"; requestId: string; url: string; responseType?: "text" | "json" }
  | {
      protocol: typeof WIDGET_SDK_PROTOCOL;
      type: "FEED_FETCH";
      requestId: string;
      feeds: FeedRequestItem[];
      options: { maxItems: number; maxItemsPerFeed: number; refreshMinutes: number; forceRefresh?: boolean };
    }
  | { protocol: typeof WIDGET_SDK_PROTOCOL; type: "CHECK_FEED"; requestId: string; feed: FeedRequestItem }
  | { protocol: typeof WIDGET_SDK_PROTOCOL; type: "REQUEST_PERMISSIONS"; requestId: string; urls: string[] }
  | { protocol: typeof WIDGET_SDK_PROTOCOL; type: "CHECK_PERMISSIONS"; requestId: string; urls: string[] }
  | { protocol: typeof WIDGET_SDK_PROTOCOL; type: "DOWNLOAD_FILE"; filename: string; content: string; mimeType?: string }
  | { protocol: typeof WIDGET_SDK_PROTOCOL; type: "UPDATE_SETTINGS"; patch: Record<string, unknown> }
  | { protocol: typeof WIDGET_SDK_PROTOCOL; type: "OPEN_URL"; url: string }
  | { protocol: typeof WIDGET_SDK_PROTOCOL; type: "AUDIO_CLAIM" }
  | { protocol: typeof WIDGET_SDK_PROTOCOL; type: "NOTIFY_HEIGHT"; height: number };

export function isWidgetToHostMessage(value: unknown): value is WidgetToHostMessage {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as Record<string, unknown>).protocol === WIDGET_SDK_PROTOCOL &&
    typeof (value as Record<string, unknown>).type === "string"
  );
}
