import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import {
  AlertTriangle,
  Calendar,
  Clock,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Droplets,
  ExternalLink,
  Flame,
  Info,
  LoaderCircle,
  MapPin,
  Moon,
  RefreshCw,
  Rss,
  Sparkles,
  Sun,
  Thermometer,
  Umbrella,
  Wind,
  type LucideIcon
} from "lucide-react";
import type { WidgetVisualSettings } from "../../../domain/canvas";
import type {
  DeclarativeCondition,
  DeclarativeNode,
  DeclarativeStyleProps,
  DeclarativeWidgetTemplate,
  WidgetManifest
} from "../../../domain/widgetContract";
import { getWidgetSurfaceStyle } from "../widgetSurface";
import { createWidgetHostBridge, type WidgetHostBridge } from "../sdk/hostBridge";
import {
  computeClockSnapshot,
  fetchFeedSource,
  fetchHttpJsonSource,
  interpolateSimple,
  isClockSource,
  resolvePath
} from "./dataSources";

const ICON_ALLOWLIST: Record<string, LucideIcon> = {
  alert: AlertTriangle,
  calendar: Calendar,
  clock: Clock,
  cloud: Cloud,
  "cloud-fog": CloudFog,
  "cloud-lightning": CloudLightning,
  "cloud-rain": CloudRain,
  "cloud-snow": CloudSnow,
  "cloud-sun": CloudSun,
  droplets: Droplets,
  "external-link": ExternalLink,
  flame: Flame,
  info: Info,
  "map-pin": MapPin,
  moon: Moon,
  refresh: RefreshCw,
  rss: Rss,
  sparkles: Sparkles,
  sun: Sun,
  thermometer: Thermometer,
  umbrella: Umbrella,
  wind: Wind
};

type DeclarativeWidgetRendererProps = {
  manifest: WidgetManifest;
  settings: Record<string, unknown> & { visual: WidgetVisualSettings };
  onOpenSettings?: () => void;
};

export function DeclarativeWidgetRenderer({
  manifest,
  settings,
  onOpenSettings
}: DeclarativeWidgetRendererProps) {
  const template = manifest.entry?.inlineTemplate;
  const bridge = useMemo(() => createWidgetHostBridge(manifest), [manifest]);
  const [now, setNow] = useState(() => new Date());
  const [asyncData, setAsyncData] = useState<Record<string, unknown>>({});
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [loading, setLoading] = useState<boolean>(false);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [forceRefresh, setForceRefresh] = useState(false);

  const surfaceStyle = getWidgetSurfaceStyle(settings);

  const hasClock = Boolean(template?.sources?.some(isClockSource));
  useEffect(() => {
    if (!hasClock) {
      return;
    }

    const showSeconds = settings.showSeconds !== false;
    const intervalMs = showSeconds ? 1000 : 15_000;
    const timer = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(timer);
  }, [hasClock, settings.showSeconds]);

  const asyncSourcesKey = useMemo(() => {
    const sources = (template?.sources ?? []).filter((source) => source.type === "httpJson" || source.type === "feed");
    if (sources.length === 0) return "";
    // Re-fetch when relevant settings change (exclude visual-only changes).
    const { visual: _visual, ...dataSettings } = settings;
    return JSON.stringify({ sources, dataSettings });
  }, [settings, template?.sources]);

  useEffect(() => {
    if (!template?.sources || !asyncSourcesKey) {
      return;
    }

    const controller = new AbortController();
    const sources = template.sources.filter((source) => source.type === "httpJson" || source.type === "feed");
    if (sources.length === 0) {
      return;
    }

    let active = true;
    setLoading(true);
    const shouldForce = forceRefresh;
    if (forceRefresh) {
      setForceRefresh(false);
    }

    void (async () => {
      const nextData: Record<string, unknown> = {};
      const nextErrors: Record<string, string | null> = {};

      await Promise.all(
        sources.map(async (source) => {
          try {
            if (source.type === "httpJson") {
              const result = await fetchHttpJsonSource(source, settings, bridge, {
                forceRefresh: shouldForce,
                signal: controller.signal
              });
              nextData[source.id] = result.data;
              nextErrors[source.id] = result.error;
            } else if (source.type === "feed") {
              const result = await fetchFeedSource(source, settings, bridge, {
                forceRefresh: shouldForce,
                signal: controller.signal
              });
              nextData[source.id] = result.data;
              nextErrors[source.id] = result.error;
            }
          } catch (error) {
            if (!controller.signal.aborted) {
              nextErrors[source.id] = error instanceof Error ? error.message : "Could not load widget data.";
            }
          }
        })
      );

      if (!active || controller.signal.aborted) {
        return;
      }

      setAsyncData(nextData);
      setErrors(nextErrors);
      setLoading(false);
    })();

    return () => {
      active = false;
      controller.abort();
    };
  }, [asyncSourcesKey, bridge, refreshNonce]);

  const scope = useMemo(() => {
    const resolved: Record<string, unknown> = {
      settings,
      ...asyncData
    };

    for (const source of template?.sources ?? []) {
      if (source.type === "clock") {
        resolved[source.id] = computeClockSnapshot(source, settings, now);
      } else if (source.type === "static") {
        resolved[source.id] = source.value;
      }
    }

    return resolved;
  }, [asyncData, now, settings, template?.sources]);

  const handleAction = useCallback(
    (action: "refresh" | "requestPermissions" | "openSettings") => {
      if (action === "refresh") {
        setForceRefresh(true);
        setRefreshNonce((n) => n + 1);
      } else if (action === "openSettings") {
        onOpenSettings?.();
      } else if (action === "requestPermissions") {
        const feedUrls = extractFeedUrls(settings);
        const origins = feedUrls.length > 0 ? feedUrls : manifest.permissions.networkOrigins ?? [];
        void bridge.requestHostPermissions(origins).then(() => {
          setForceRefresh(true);
          setRefreshNonce((n) => n + 1);
        });
      }
    },
    [bridge, manifest.permissions.networkOrigins, onOpenSettings, settings]
  );

  if (!template) {
    return (
      <section className="widget-surface declarative-widget widget-fallback" style={surfaceStyle}>
        <strong>{manifest.name}</strong>
        <span>Template not loaded. Refresh or reinstall from the Widget Store.</span>
      </section>
    );
  }

  const activeError = Object.values(errors).find((err) => typeof err === "string" && err.length > 0) ?? null;
  const hasAnyAsyncData = Object.values(asyncData).some((value) => value !== null && value !== undefined);
  const activeRoot = pickTemplateRoot(template, scope);

  return (
    <section
      aria-label={manifest.name}
      className="widget-surface declarative-widget"
      data-widget-runtime="declarative"
      style={surfaceStyle}
    >
      {loading && !hasAnyAsyncData && template.sources?.some((s) => s.type === "httpJson" || s.type === "feed") ? (
        <div className="declarative-status-row">
          <LoaderCircle className="spin" size={16} aria-hidden="true" />
          <span>{template.loadingMessage ?? `Loading ${manifest.name}...`}</span>
        </div>
      ) : activeError && !hasAnyAsyncData ? (
        <div className="declarative-empty">
          <AlertTriangle size={18} aria-hidden="true" />
          <strong>{template.errorTitle ?? "Unable to load data"}</strong>
          <span>{activeError}</span>
          <button className="declarative-button" onClick={() => handleAction("refresh")} type="button">
            <RefreshCw size={12} aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      ) : (
        renderNode(activeRoot, scope, "root", bridge, handleAction, settings)
      )}
    </section>
  );
}

function pickTemplateRoot(template: DeclarativeWidgetTemplate, scope: Record<string, unknown>): DeclarativeNode {
  if (template.variants) {
    for (const variant of template.variants) {
      if (evaluateCondition(variant.when, scope)) {
        return variant.root;
      }
    }
  }
  return template.root;
}

function renderNode(
  node: DeclarativeNode,
  scope: Record<string, unknown>,
  key: string,
  bridge: WidgetHostBridge,
  onAction: (action: "refresh" | "requestPermissions" | "openSettings") => void,
  settings: Record<string, unknown>
): ReactNode {
  if (node.when && !evaluateCondition(node.when, scope)) {
    return null;
  }

  if (node.type === "divider") {
    return <hr className="decl-divider" key={key} />;
  }

  if (node.type === "emptyState") {
    const Icon = node.icon ? ICON_ALLOWLIST[node.icon] : Info;
    return (
      <div className="declarative-empty" key={key}>
        <Icon size={20} aria-hidden="true" />
        <strong>{interpolateSimple(node.title, scope)}</strong>
        {node.description ? <span>{interpolateSimple(node.description, scope)}</span> : null}
      </div>
    );
  }

  const style = toInlineStyle(node.style, scope);
  const toneClass = node.style?.tone ? ` tone-${node.style.tone}` : "";
  const sizeClass = node.style?.fontSize ? ` size-${node.style.fontSize}` : "";
  const weightClass = node.style?.fontWeight ? ` weight-${node.style.fontWeight}` : "";

  switch (node.type) {
    case "stack":
      return (
        <div className={`decl-stack${node.className ? ` ${node.className}` : ""}`} key={key} style={style}>
          {node.children.map((child, idx) => renderNode(child, scope, `${key}-${idx}`, bridge, onAction, settings))}
        </div>
      );
    case "row":
      return (
        <div className={`decl-row${node.className ? ` ${node.className}` : ""}`} key={key} style={style}>
          {node.children.map((child, idx) => renderNode(child, scope, `${key}-${idx}`, bridge, onAction, settings))}
        </div>
      );
    case "grid":
      return (
        <div
          className={`decl-grid${node.className ? ` ${node.className}` : ""}`}
          key={key}
          style={{
            ...style,
            gridTemplateColumns: `repeat(${node.style?.columns ?? 2}, minmax(0, 1fr))`
          }}
        >
          {node.children.map((child, idx) => renderNode(child, scope, `${key}-${idx}`, bridge, onAction, settings))}
        </div>
      );
    case "card":
      return (
        <div className={`decl-card${node.className ? ` ${node.className}` : ""}`} key={key} style={style}>
          {node.children.map((child, idx) => renderNode(child, scope, `${key}-${idx}`, bridge, onAction, settings))}
        </div>
      );
    case "text": {
      const text = interpolateSimple(node.value, scope);
      if (!text) return null;
      return (
        <span
          className={`decl-text${toneClass}${sizeClass}${weightClass}${node.style?.mono ? " is-mono" : ""}${node.className ? ` ${node.className}` : ""}`}
          key={key}
          style={style}
        >
          {text}
        </span>
      );
    }
    case "badge": {
      const text = interpolateSimple(node.value, scope);
      if (!text) return null;
      return (
        <span className={`decl-badge${toneClass}`} key={key} style={style}>
          {text}
        </span>
      );
    }
    case "metric": {
      const Icon = node.icon ? ICON_ALLOWLIST[node.icon] : undefined;
      return (
        <div className="decl-metric" key={key} style={style}>
          <span className="decl-metric-label">
            {Icon ? <Icon size={12} aria-hidden="true" /> : null}
            {interpolateSimple(node.label, scope)}
          </span>
          <strong className="decl-metric-value">{interpolateSimple(node.value, scope)}</strong>
        </div>
      );
    }
    case "progress": {
      const raw = Number(resolvePath(scope, node.valuePath) ?? 0);
      const max = node.max ?? 100;
      const pct = Math.min(100, Math.max(0, max > 0 ? (raw / max) * 100 : 0));
      return (
        <div className="decl-progress-wrap" key={key} style={style}>
          {node.label ? <span className="decl-progress-label">{interpolateSimple(node.label, scope)}</span> : null}
          <div className="date-time-progress-track" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
            <div className="date-time-progress-fill" style={{ width: `${pct}%` }} />
          </div>
        </div>
      );
    }
    case "icon": {
      const resolvedName = interpolateSimple(node.name, scope);
      const Icon = ICON_ALLOWLIST[resolvedName] ?? Sparkles;
      return <Icon aria-hidden="true" className={`decl-icon${toneClass}`} key={key} size={node.size ?? 18} style={style} />;
    }
    case "link": {
      const href = interpolateSimple(node.href, scope);
      const safeHref = isSafeLink(href) ? href : undefined;
      return (
        <a
          className="decl-link"
          href={safeHref}
          key={key}
          onClick={(event) => {
            if (!safeHref) {
              event.preventDefault();
            }
          }}
          rel="noopener noreferrer"
          style={style}
          target="_blank"
        >
          <span className="decl-link-title">{interpolateSimple(node.label, scope)}</span>
          {node.subtitle ? <span className="decl-link-subtitle">{interpolateSimple(node.subtitle, scope)}</span> : null}
          {node.meta ? <span className="decl-link-meta">{interpolateSimple(node.meta, scope)}</span> : null}
        </a>
      );
    }
    case "list": {
      const rawList = resolvePath(scope, node.sourcePath);
      const items = Array.isArray(rawList) ? rawList : [];
      const limit = node.limitSetting && typeof settings[node.limitSetting] === "number" ? (settings[node.limitSetting] as number) : items.length;
      const visible = items.slice(0, Math.max(0, limit));
      if (visible.length === 0) {
        return node.emptyText ? (
          <div className="decl-text tone-muted size-xs" key={key}>
            {node.emptyText}
          </div>
        ) : null;
      }
      return (
        <div className="decl-list" key={key} style={style}>
          {visible.map((item, idx) =>
            renderNode(node.itemTemplate, { ...scope, item }, `${key}-item-${idx}`, bridge, onAction, settings)
          )}
        </div>
      );
    }
    case "button": {
      const Icon = node.icon ? ICON_ALLOWLIST[node.icon] : undefined;
      return (
        <button className="declarative-button" key={key} onClick={() => onAction(node.action)} style={style} type="button">
          {Icon ? <Icon size={12} aria-hidden="true" /> : null}
          <span>{interpolateSimple(node.label, scope)}</span>
        </button>
      );
    }
    default:
      return null;
  }
}

function evaluateCondition(condition: DeclarativeCondition, scope: Record<string, unknown>): boolean {
  const value = resolvePath(scope, condition.path);
  if (condition.equals !== undefined) {
    return value === condition.equals;
  }
  if (condition.notEquals !== undefined) {
    return value !== condition.notEquals;
  }
  if (condition.truthy) {
    return Boolean(value);
  }
  if (condition.falsy) {
    return !value;
  }
  return Boolean(value);
}

function toInlineStyle(style: DeclarativeStyleProps | undefined, scope: Record<string, unknown>): CSSProperties {
  if (!style) return {};
  const css: CSSProperties = {};
  if (style.gap !== undefined) css.gap = `${style.gap}px`;
  if (style.padding !== undefined) css.padding = `${style.padding}px`;
  if (style.align) css.alignItems = style.align === "start" ? "flex-start" : style.align === "end" ? "flex-end" : style.align;
  if (style.justify) {
    css.justifyContent =
      style.justify === "start"
        ? "flex-start"
        : style.justify === "end"
          ? "flex-end"
          : style.justify === "between"
            ? "space-between"
            : style.justify;
  }
  if (style.wrap) css.flexWrap = "wrap";
  if (style.grow) css.flex = "1 1 auto";
  if (style.textAlign) css.textAlign = style.textAlign;
  if (style.maxLines) {
    css.display = "-webkit-box";
    css.WebkitLineClamp = style.maxLines;
    css.WebkitBoxOrient = "vertical";
    css.overflow = "hidden";
  }
  if (style.colorPath) {
    const resolved = resolvePath(scope, style.colorPath);
    if (typeof resolved === "string" && /^#[0-9a-fA-F]{3,8}$/.test(resolved)) {
      css.color = resolved;
    }
  }
  return css;
}

function extractFeedUrls(settings: Record<string, unknown>): string[] {
  const feeds = settings.feeds;
  if (!Array.isArray(feeds)) return [];
  return feeds
    .filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null)
    .map((item) => (typeof item.url === "string" ? item.url.trim() : ""))
    .filter(Boolean);
}

function isSafeLink(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}
