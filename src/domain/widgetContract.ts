import type { WidgetVisualSettings } from "./canvas";

export const CORE_WIDGET_IDS = ["search", "shortcutGrid"] as const;
export type CoreWidgetId = (typeof CORE_WIDGET_IDS)[number];

export const WIDGET_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{1,63}$/;
export const WIDGET_CONTRACT_VERSION = 1;

export type WidgetRuntimeType = "builtin" | "declarative" | "iframe";

export type WidgetCategory = "core" | "time" | "weather" | "news" | "productivity" | "utilities" | "other";

export type WidgetDefaultAnchor =
  | "top-left"
  | "top-center"
  | "top-right"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right"
  | "center";

export type WidgetPlacementConstraints = {
  defaultSize: { width: number; height: number };
  minSize: { width: number; height: number };
  maxSize?: { width: number; height: number };
  resizeAxis: "both" | "horizontal";
  fixedHeight?: number;
  defaultAnchor?: WidgetDefaultAnchor;
  defaultZIndex?: number;
};

export type WidgetPermissions = {
  storage?: boolean;
  networkOrigins?: string[];
  userDefinedOrigins?: boolean;
  clipboard?: boolean;
};

export type WidgetSettingOption = {
  label: string;
  value: string | number | boolean;
};

export type WidgetSettingCondition = {
  field: string;
  equals: string | number | boolean;
};

export type WidgetSettingFieldBase = {
  key: string;
  label: string;
  description?: string;
  when?: WidgetSettingCondition;
};

export type WidgetSettingField =
  | (WidgetSettingFieldBase & {
      type: "toggle";
      defaultValue: boolean;
    })
  | (WidgetSettingFieldBase & {
      type: "select";
      defaultValue: string;
      options: WidgetSettingOption[];
    })
  | (WidgetSettingFieldBase & {
      type: "range";
      defaultValue: number;
      min: number;
      max: number;
      step?: number;
      suffix?: string;
    })
  | (WidgetSettingFieldBase & {
      type: "number";
      defaultValue: number;
      min?: number;
      max?: number;
      step?: number;
    })
  | (WidgetSettingFieldBase & {
      type: "text" | "url";
      defaultValue: string;
      placeholder?: string;
      maxLength?: number;
    })
  | (WidgetSettingFieldBase & {
      type: "color";
      defaultValue: string;
      palette?: string[];
    })
  | (WidgetSettingFieldBase & {
      type: "timezone";
      defaultValue: string;
    })
  | (WidgetSettingFieldBase & {
      type: "list";
      defaultValue: Array<Record<string, unknown>>;
      itemLabel?: string;
      maxItems?: number;
      itemFields: Array<{
        key: string;
        label: string;
        type: "text" | "url";
        placeholder?: string;
        required?: boolean;
      }>;
    })
  | (WidgetSettingFieldBase & {
      type: "action";
      actionId: string;
      buttonLabel: string;
      variant?: "default" | "accent" | "danger";
    });

/* ---------- Declarative runtime schema (zero remote JS, store-safe) ---------- */

export type DeclarativeClockSource = {
  type: "clock";
  id: string;
  timezoneSetting?: string;
  timeFormatSetting?: string;
  showSecondsSetting?: string;
  padHourSetting?: string;
  dateModeSetting?: string;
  dateOrderSetting?: string;
  shortSeparatorSetting?: string;
  showWeekdaySetting?: string;
  showOrdinalDaySetting?: string;
  showWeekNumberSetting?: string;
  padDateSetting?: string;
};

export type DeclarativeHttpJsonSource = {
  type: "httpJson";
  id: string;
  url: string;
  queryParams?: Record<string, string>;
  refreshMinutesSetting?: string;
  refreshMinutes?: number;
  transform?: "none" | "openMeteoCurrent";
};

export type DeclarativeFeedSource = {
  type: "feed";
  id: string;
  feedsSetting: string;
  feedModeSetting?: string;
  selectedFeedIdSetting?: string;
  maxItemsSetting?: string;
  maxItemsPerFeedSetting?: string;
  refreshMinutesSetting?: string;
};

export type DeclarativeStaticSource = {
  type: "static";
  id: string;
  value: Record<string, unknown>;
};

export type DeclarativeDataSource =
  | DeclarativeClockSource
  | DeclarativeHttpJsonSource
  | DeclarativeFeedSource
  | DeclarativeStaticSource;

export type DeclarativeCondition = {
  path: string;
  equals?: unknown;
  notEquals?: unknown;
  truthy?: boolean;
  falsy?: boolean;
};

export type DeclarativeStyleProps = {
  gap?: number;
  padding?: number;
  align?: "start" | "center" | "end" | "stretch";
  justify?: "start" | "center" | "end" | "between";
  columns?: number;
  fontSize?: "xs" | "sm" | "md" | "lg" | "xl" | "2xl" | "display";
  fontWeight?: "normal" | "medium" | "semibold" | "bold" | "black";
  tone?: "default" | "muted" | "accent" | "success" | "warning" | "danger";
  colorPath?: string;
  wrap?: boolean;
  grow?: boolean;
  maxLines?: number;
  textAlign?: "left" | "center" | "right";
  mono?: boolean;
};

export type DeclarativeNode =
  | {
      type: "stack" | "row" | "grid" | "card";
      when?: DeclarativeCondition;
      style?: DeclarativeStyleProps;
      className?: string;
      children: DeclarativeNode[];
    }
  | {
      type: "text" | "badge";
      when?: DeclarativeCondition;
      style?: DeclarativeStyleProps;
      className?: string;
      value: string;
    }
  | {
      type: "metric";
      when?: DeclarativeCondition;
      style?: DeclarativeStyleProps;
      label: string;
      value: string;
      icon?: string;
    }
  | {
      type: "progress";
      when?: DeclarativeCondition;
      style?: DeclarativeStyleProps;
      valuePath: string;
      max?: number;
      label?: string;
    }
  | {
      type: "icon";
      when?: DeclarativeCondition;
      name: string;
      size?: number;
      style?: DeclarativeStyleProps;
    }
  | {
      type: "link";
      when?: DeclarativeCondition;
      href: string;
      label: string;
      subtitle?: string;
      meta?: string;
      style?: DeclarativeStyleProps;
    }
  | {
      type: "list";
      when?: DeclarativeCondition;
      sourcePath: string;
      limitSetting?: string;
      emptyText?: string;
      style?: DeclarativeStyleProps;
      itemTemplate: DeclarativeNode;
    }
  | {
      type: "button";
      when?: DeclarativeCondition;
      label: string;
      action: "refresh" | "requestPermissions" | "openSettings";
      icon?: string;
      style?: DeclarativeStyleProps;
    }
  | {
      type: "divider";
      when?: DeclarativeCondition;
    }
  | {
      type: "emptyState";
      when?: DeclarativeCondition;
      icon?: string;
      title: string;
      description?: string;
    };

export type DeclarativeWidgetTemplate = {
  schemaVersion: 1;
  sources?: DeclarativeDataSource[];
  loadingMessage?: string;
  errorTitle?: string;
  root: DeclarativeNode;
  variants?: Array<{
    when: DeclarativeCondition;
    root: DeclarativeNode;
  }>;
};

/* ---------- Widget manifest & repository catalog ---------- */

export type WidgetManifestEntry = {
  url?: string;
  settingsUrl?: string;
  templateUrl?: string;
  inlineTemplate?: DeclarativeWidgetTemplate;
};

export type WidgetManifest = {
  schemaVersion: 1;
  id: string;
  name: string;
  description: string;
  version: string;
  minHostVersion?: string;
  author: string;
  category: WidgetCategory;
  runtime: WidgetRuntimeType;
  iconUrl?: string;
  previewUrl?: string;
  tags?: string[];
  placement: WidgetPlacementConstraints;
  visualDefaults: WidgetVisualSettings;
  permissions: WidgetPermissions;
  settingsSchema: WidgetSettingField[];
  defaultSettings?: Record<string, unknown>;
  entry?: WidgetManifestEntry;
};

export type WidgetCatalogEntry = {
  id: string;
  name: string;
  version: string;
  author: string;
  category: WidgetCategory;
  description: string;
  iconUrl?: string;
  previewUrl?: string;
  manifestUrl: string;
  runtime: WidgetRuntimeType;
  tags?: string[];
  permissions?: WidgetPermissions;
};

export type WidgetRepoIndex = {
  schemaVersion: 1;
  id: string;
  name: string;
  description?: string;
  homepage?: string;
  updatedAt?: string;
  widgets: WidgetCatalogEntry[];
};

const VALID_CATEGORIES = new Set<WidgetCategory>([
  "core",
  "time",
  "weather",
  "news",
  "productivity",
  "utilities",
  "other"
]);

const VALID_RUNTIMES = new Set<WidgetRuntimeType>(["builtin", "declarative", "iframe"]);

const VALID_ANCHORS = new Set<WidgetDefaultAnchor>([
  "top-left",
  "top-center",
  "top-right",
  "bottom-left",
  "bottom-center",
  "bottom-right",
  "center"
]);

export function isCoreWidgetId(widgetId: string): widgetId is CoreWidgetId {
  return (CORE_WIDGET_IDS as readonly string[]).includes(widgetId);
}

export function isValidWidgetId(widgetId: unknown): widgetId is string {
  return typeof widgetId === "string" && WIDGET_ID_PATTERN.test(widgetId);
}

export function isSafeHttpUrl(value: unknown, allowLocalDev = false): value is string {
  if (typeof value !== "string" || !value.trim()) {
    return false;
  }

  try {
    const parsed = new URL(value);
    if (parsed.protocol === "https:") {
      return true;
    }
    if (allowLocalDev && parsed.protocol === "http:") {
      return parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
    }
    return false;
  } catch {
    return false;
  }
}

export function resolveRelativeUrl(baseUrl: string, candidate: string, allowLocalDev = false): string | null {
  try {
    const resolved = new URL(candidate, baseUrl).toString();
    return isSafeHttpUrl(resolved, allowLocalDev) ? resolved : null;
  } catch {
    return null;
  }
}

export function validateRepoIndex(
  value: unknown,
  sourceUrl: string,
  options: { allowLocalDev?: boolean } = {}
): { ok: true; index: WidgetRepoIndex } | { ok: false; error: string } {
  const allowLocalDev = options.allowLocalDev ?? false;
  if (!isRecord(value)) {
    return { ok: false, error: "Repository index must be a JSON object." };
  }

  if (value.schemaVersion !== 1) {
    return { ok: false, error: "Unsupported repository schema version." };
  }

  if (!isValidWidgetId(value.id)) {
    return { ok: false, error: "Repository id is invalid." };
  }

  if (typeof value.name !== "string" || !value.name.trim()) {
    return { ok: false, error: "Repository name is required." };
  }

  if (!Array.isArray(value.widgets)) {
    return { ok: false, error: "Repository widgets list must be an array." };
  }

  const widgets: WidgetCatalogEntry[] = [];
  const seenIds = new Set<string>();

  for (const item of value.widgets) {
    if (!isRecord(item)) {
      continue;
    }

    if (!isValidWidgetId(item.id) || isCoreWidgetId(item.id) || seenIds.has(item.id)) {
      continue;
    }

    if (typeof item.name !== "string" || !item.name.trim()) {
      continue;
    }

    if (typeof item.version !== "string" || !item.version.trim()) {
      continue;
    }

    if (typeof item.manifestUrl !== "string" || !item.manifestUrl.trim()) {
      continue;
    }

    const resolvedManifestUrl = resolveRelativeUrl(sourceUrl, item.manifestUrl, allowLocalDev);
    if (!resolvedManifestUrl) {
      continue;
    }

    const runtime = VALID_RUNTIMES.has(item.runtime as WidgetRuntimeType)
      ? (item.runtime as WidgetRuntimeType)
      : "declarative";

    if (runtime === "builtin") {
      continue;
    }

    const category = VALID_CATEGORIES.has(item.category as WidgetCategory)
      ? (item.category as WidgetCategory)
      : "other";

    const iconUrl =
      typeof item.iconUrl === "string" ? resolveRelativeUrl(sourceUrl, item.iconUrl, allowLocalDev) ?? undefined : undefined;
    const previewUrl =
      typeof item.previewUrl === "string"
        ? resolveRelativeUrl(sourceUrl, item.previewUrl, allowLocalDev) ?? undefined
        : undefined;

    seenIds.add(item.id);
    widgets.push({
      id: item.id,
      name: item.name.trim().slice(0, 80),
      version: item.version.trim().slice(0, 32),
      author: typeof item.author === "string" && item.author.trim() ? item.author.trim().slice(0, 80) : "Unknown",
      category,
      description: typeof item.description === "string" ? item.description.trim().slice(0, 280) : "",
      ...(iconUrl ? { iconUrl } : {}),
      ...(previewUrl ? { previewUrl } : {}),
      manifestUrl: resolvedManifestUrl,
      runtime,
      ...(Array.isArray(item.tags)
        ? { tags: item.tags.filter((tag): tag is string => typeof tag === "string").slice(0, 10) }
        : {}),
      ...(isRecord(item.permissions) ? { permissions: normalizePermissions(item.permissions, allowLocalDev) } : {})
    });
  }

  return {
    ok: true,
    index: {
      schemaVersion: 1,
      id: value.id,
      name: value.name.trim().slice(0, 80),
      ...(typeof value.description === "string" ? { description: value.description.trim().slice(0, 280) } : {}),
      ...(typeof value.homepage === "string" && isSafeHttpUrl(value.homepage, allowLocalDev)
        ? { homepage: value.homepage }
        : {}),
      ...(typeof value.updatedAt === "string" ? { updatedAt: value.updatedAt } : {}),
      widgets
    }
  };
}

export function validateWidgetManifest(
  value: unknown,
  sourceUrl: string,
  options: { allowLocalDev?: boolean; allowBuiltin?: boolean } = {}
): { ok: true; manifest: WidgetManifest } | { ok: false; error: string } {
  const allowLocalDev = options.allowLocalDev ?? false;
  const allowBuiltin = options.allowBuiltin ?? false;

  if (!isRecord(value)) {
    return { ok: false, error: "Widget manifest must be a JSON object." };
  }

  if (value.schemaVersion !== 1) {
    return { ok: false, error: "Unsupported widget manifest schema version." };
  }

  if (!isValidWidgetId(value.id)) {
    return { ok: false, error: "Widget id is invalid." };
  }

  if (!allowBuiltin && isCoreWidgetId(value.id)) {
    return { ok: false, error: "External widget cannot use a reserved core widget id." };
  }

  if (typeof value.name !== "string" || !value.name.trim()) {
    return { ok: false, error: "Widget name is required." };
  }

  if (typeof value.version !== "string" || !value.version.trim()) {
    return { ok: false, error: "Widget version is required." };
  }

  const runtime = value.runtime as WidgetRuntimeType;
  if (!VALID_RUNTIMES.has(runtime) || (!allowBuiltin && runtime === "builtin")) {
    return { ok: false, error: "Unsupported widget runtime." };
  }

  const placement = normalizePlacementConstraints(value.placement);
  const permissions = normalizePermissions(value.permissions, allowLocalDev);
  const entry = normalizeManifestEntry(value.entry, sourceUrl, runtime, allowLocalDev);
  if (!entry.ok) {
    return { ok: false, error: entry.error };
  }

  const iconUrl =
    typeof value.iconUrl === "string" ? resolveRelativeUrl(sourceUrl, value.iconUrl, allowLocalDev) ?? undefined : undefined;
  const previewUrl =
    typeof value.previewUrl === "string"
      ? resolveRelativeUrl(sourceUrl, value.previewUrl, allowLocalDev) ?? undefined
      : undefined;

  const settingsSchema = Array.isArray(value.settingsSchema)
    ? value.settingsSchema.filter(isValidSettingField)
    : [];

  return {
    ok: true,
    manifest: {
      schemaVersion: 1,
      id: value.id,
      name: value.name.trim().slice(0, 80),
      description: typeof value.description === "string" ? value.description.trim().slice(0, 280) : "",
      version: value.version.trim().slice(0, 32),
      ...(typeof value.minHostVersion === "string" ? { minHostVersion: value.minHostVersion } : {}),
      author: typeof value.author === "string" && value.author.trim() ? value.author.trim().slice(0, 80) : "Unknown",
      category: VALID_CATEGORIES.has(value.category as WidgetCategory) ? (value.category as WidgetCategory) : "other",
      runtime,
      ...(iconUrl ? { iconUrl } : {}),
      ...(previewUrl ? { previewUrl } : {}),
      ...(Array.isArray(value.tags)
        ? { tags: value.tags.filter((tag): tag is string => typeof tag === "string").slice(0, 10) }
        : {}),
      placement,
      visualDefaults: normalizeManifestVisualDefaults(value.visualDefaults),
      permissions,
      settingsSchema,
      ...(isRecord(value.defaultSettings) ? { defaultSettings: value.defaultSettings } : {}),
      ...(entry.entry ? { entry: entry.entry } : {})
    }
  };
}

export function buildDefaultWidgetSettings(manifest: WidgetManifest): Record<string, unknown> & {
  visual: WidgetVisualSettings;
} {
  const settings: Record<string, unknown> = { ...(manifest.defaultSettings ?? {}) };
  for (const field of manifest.settingsSchema) {
    if (field.type === "action") {
      continue;
    }
    if (!(field.key in settings)) {
      settings[field.key] = field.defaultValue;
    }
  }

  return {
    ...settings,
    visual: { ...manifest.visualDefaults }
  };
}

function normalizePlacementConstraints(value: unknown): WidgetPlacementConstraints {
  const record = isRecord(value) ? value : {};
  const defaultSize = isRecord(record.defaultSize) ? record.defaultSize : {};
  const minSize = isRecord(record.minSize) ? record.minSize : {};
  const maxSize = isRecord(record.maxSize) ? record.maxSize : null;
  const fixedHeight =
    typeof record.fixedHeight === "number" && Number.isFinite(record.fixedHeight) && record.fixedHeight > 0
      ? record.fixedHeight
      : undefined;

  return {
    defaultSize: {
      width: clampSpan(defaultSize.width, 6),
      height: fixedHeight ?? clampSpan(defaultSize.height, 4)
    },
    minSize: {
      width: clampSpan(minSize.width, 2),
      height: fixedHeight ?? clampSpan(minSize.height, 1)
    },
    ...(maxSize
      ? {
          maxSize: {
            width: clampSpan(maxSize.width, 34),
            height: clampSpan(maxSize.height, 19)
          }
        }
      : {}),
    resizeAxis: record.resizeAxis === "horizontal" ? "horizontal" : "both",
    ...(fixedHeight !== undefined ? { fixedHeight } : {}),
    ...(VALID_ANCHORS.has(record.defaultAnchor as WidgetDefaultAnchor)
      ? { defaultAnchor: record.defaultAnchor as WidgetDefaultAnchor }
      : {}),
    ...(typeof record.defaultZIndex === "number" && Number.isFinite(record.defaultZIndex)
      ? { defaultZIndex: Math.round(record.defaultZIndex) }
      : {})
  };
}

function normalizePermissions(value: unknown, allowLocalDev: boolean): WidgetPermissions {
  const record = isRecord(value) ? value : {};
  const networkOrigins = Array.isArray(record.networkOrigins)
    ? [...new Set(record.networkOrigins.filter((origin): origin is string => isSafeOriginPattern(origin, allowLocalDev)))]
    : undefined;

  return {
    ...(typeof record.storage === "boolean" ? { storage: record.storage } : {}),
    ...(networkOrigins && networkOrigins.length > 0 ? { networkOrigins } : {}),
    ...(typeof record.userDefinedOrigins === "boolean" ? { userDefinedOrigins: record.userDefinedOrigins } : {}),
    ...(typeof record.clipboard === "boolean" ? { clipboard: record.clipboard } : {})
  };
}

function normalizeManifestEntry(
  value: unknown,
  sourceUrl: string,
  runtime: WidgetRuntimeType,
  allowLocalDev: boolean
): { ok: true; entry?: WidgetManifestEntry } | { ok: false; error: string } {
  if (runtime === "builtin") {
    return { ok: true };
  }

  const record = isRecord(value) ? value : {};
  if (runtime === "iframe") {
    if (typeof record.url !== "string") {
      return { ok: false, error: "Iframe widget requires entry.url." };
    }
    const resolvedUrl = resolveRelativeUrl(sourceUrl, record.url, allowLocalDev);
    if (!resolvedUrl) {
      return { ok: false, error: "Iframe widget entry.url must be a valid HTTPS URL." };
    }
    const resolvedSettingsUrl =
      typeof record.settingsUrl === "string"
        ? resolveRelativeUrl(sourceUrl, record.settingsUrl, allowLocalDev) ?? undefined
        : undefined;
    return {
      ok: true,
      entry: {
        url: resolvedUrl,
        ...(resolvedSettingsUrl ? { settingsUrl: resolvedSettingsUrl } : {})
      }
    };
  }

  if (runtime === "declarative") {
    if (isRecord(record.inlineTemplate) && isValidDeclarativeTemplate(record.inlineTemplate)) {
      return { ok: true, entry: { inlineTemplate: record.inlineTemplate } };
    }
    if (typeof record.templateUrl === "string") {
      const resolvedTemplateUrl = resolveRelativeUrl(sourceUrl, record.templateUrl, allowLocalDev);
      if (!resolvedTemplateUrl) {
        return { ok: false, error: "Declarative widget entry.templateUrl must be a valid HTTPS URL." };
      }
      return { ok: true, entry: { templateUrl: resolvedTemplateUrl } };
    }
    return { ok: false, error: "Declarative widget requires entry.inlineTemplate or entry.templateUrl." };
  }

  return { ok: true };
}

function isValidDeclarativeTemplate(value: Record<string, unknown>): value is DeclarativeWidgetTemplate {
  return value.schemaVersion === 1 && isRecord(value.root) && typeof value.root.type === "string";
}

function normalizeManifestVisualDefaults(value: unknown): WidgetVisualSettings {
  const record = isRecord(value) ? value : {};
  return {
    showBackground: typeof record.showBackground === "boolean" ? record.showBackground : true,
    backgroundColor: typeof record.backgroundColor === "string" ? record.backgroundColor : "#0f172a",
    backgroundOpacity: clampInt(record.backgroundOpacity, 0, 100, 26),
    showBorder: typeof record.showBorder === "boolean" ? record.showBorder : false,
    borderColor: typeof record.borderColor === "string" ? record.borderColor : "#ffffff",
    borderOpacity: clampInt(record.borderOpacity, 0, 100, 18),
    radius: clampInt(record.radius, 0, 40, 22),
    shadow: clampInt(record.shadow, 0, 60, 18),
    padding: clampInt(record.padding, 0, 40, 12)
  };
}

function isValidSettingField(value: unknown): value is WidgetSettingField {
  if (!isRecord(value) || typeof value.key !== "string" || typeof value.label !== "string") {
    return false;
  }

  const validTypes = new Set([
    "toggle",
    "select",
    "range",
    "number",
    "text",
    "url",
    "color",
    "timezone",
    "list",
    "action"
  ]);
  return typeof value.type === "string" && validTypes.has(value.type);
}

function isSafeOriginPattern(value: unknown, allowLocalDev: boolean): value is string {
  if (typeof value !== "string" || !value.trim()) {
    return false;
  }

  try {
    const parsed = new URL(value);
    if (parsed.protocol === "https:") {
      return true;
    }
    return allowLocalDev && parsed.protocol === "http:" && (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");
  } catch {
    return false;
  }
}

function clampSpan(value: unknown, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(80, Math.max(0.25, value));
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(value)));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
