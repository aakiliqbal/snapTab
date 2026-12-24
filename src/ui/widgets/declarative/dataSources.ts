import type {
  DeclarativeClockSource,
  DeclarativeDataSource,
  DeclarativeFeedSource,
  DeclarativeHttpJsonSource
} from "../../../domain/widgetContract";
import type { WidgetFeedConfig, WidgetHostBridge } from "../sdk/hostBridge";

const SEPARATORS: Record<string, string> = {
  dash: "-",
  dots: ".",
  gaps: " ",
  slashes: "/"
};

export function computeClockSnapshot(source: DeclarativeClockSource, settings: Record<string, unknown>, now: Date) {
  const timezone = asString(getSetting(settings, source.timezoneSetting), "auto");
  const timeFormat = asString(getSetting(settings, source.timeFormatSetting), "twentyFourHour");
  const showSeconds = asBoolean(getSetting(settings, source.showSecondsSetting), true);
  const padHour = asBoolean(getSetting(settings, source.padHourSetting), true);
  const dateMode = asString(getSetting(settings, source.dateModeSetting), "long");
  const dateOrder = asString(getSetting(settings, source.dateOrderSetting), "DMY");
  const shortSeparator = asString(getSetting(settings, source.shortSeparatorSetting), "dots");
  const showWeekday = asBoolean(getSetting(settings, source.showWeekdaySetting), true);
  const showOrdinalDay = asBoolean(getSetting(settings, source.showOrdinalDaySetting), true);
  const showWeekNumber = asBoolean(getSetting(settings, source.showWeekNumberSetting), false);
  const padDate = asBoolean(getSetting(settings, source.padDateSetting), true);

  const tzOption = timezone && timezone !== "auto" ? { timeZone: timezone } : {};
  const parts = safeDateParts(now, tzOption);

  const rawHour = parts.hour;
  const isPm = rawHour >= 12;
  const displayHourNumber = timeFormat === "twelveHour" ? (rawHour % 12 || 12) : rawHour;
  const hour = padHour ? String(displayHourNumber).padStart(2, "0") : String(displayHourNumber);
  const minute = String(parts.minute).padStart(2, "0");
  const second = String(parts.second).padStart(2, "0");
  const period = timeFormat === "twelveHour" ? (isPm ? "PM" : "AM") : "";
  const time = showSeconds ? `${hour}:${minute}:${second}` : `${hour}:${minute}`;
  const fullTime = period ? `${time} ${period}` : time;

  const daySeconds = rawHour * 3600 + parts.minute * 60 + parts.second;
  const dayProgress = Math.round((daySeconds / 86_400) * 1000) / 10;
  const dayProgressInt = Math.round(dayProgress);

  const dayText = padDate ? String(parts.day).padStart(2, "0") : String(parts.day);
  const ordinalDay = showOrdinalDay ? `${parts.day}${getOrdinalSuffix(parts.day)}` : String(parts.day);
  const monthNum = padDate ? String(parts.month).padStart(2, "0") : String(parts.month);
  const sep = SEPARATORS[shortSeparator] ?? ".";

  let dateText = "";
  if (dateMode === "short") {
    const ordered =
      dateOrder === "MDY"
        ? [monthNum, dayText, parts.year]
        : dateOrder === "YMD"
          ? [parts.year, monthNum, dayText]
          : [dayText, monthNum, parts.year];
    dateText = ordered.join(sep);
  } else if (dateMode === "long") {
    const core =
      dateOrder === "MDY"
        ? `${parts.monthName} ${ordinalDay}, ${parts.year}`
        : dateOrder === "YMD"
          ? `${parts.year} ${parts.monthName} ${ordinalDay}`
          : `${ordinalDay} ${parts.monthName} ${parts.year}`;
    dateText = core;
  }

  if (showWeekday && dateMode !== "hidden") {
    dateText = dateText ? `${parts.weekday}, ${dateText}` : parts.weekday;
  }

  const weekNumber = getIsoWeekNumber(now);
  return {
    hour,
    minute,
    second,
    period,
    time,
    fullTime,
    dayProgress,
    dayProgressLabel: `${dayProgressInt}%`,
    date: dateText,
    weekday: parts.weekday,
    weekLabel: showWeekNumber ? `Week ${weekNumber}` : "",
    weekNumber,
    hasDate: dateMode !== "hidden",
    hasSeconds: showSeconds,
    hasWeek: showWeekNumber,
    timezone: timezone === "auto" ? Intl.DateTimeFormat().resolvedOptions().timeZone : timezone
  };
}

export async function fetchHttpJsonSource(
  source: DeclarativeHttpJsonSource,
  settings: Record<string, unknown>,
  bridge: WidgetHostBridge,
  options: { forceRefresh?: boolean; signal?: AbortSignal } = {}
): Promise<{ data: unknown; error: string | null }> {
  const url = buildInterpolatedUrl(source.url, source.queryParams, settings);
  if (!url) {
    return { data: null, error: "Invalid request URL." };
  }

  const refreshMinutes = asNumber(getSetting(settings, source.refreshMinutesSetting), source.refreshMinutes ?? 15);
  const ttlMs = Math.max(1, refreshMinutes) * 60_000;
  const cacheKey = `httpCache:${source.id}:${url}`;
  const cached = await bridge.storageGet<{ fetchedAt: number; data: unknown }>(cacheKey).catch(() => undefined);

  if (!options.forceRefresh && cached && Date.now() - cached.fetchedAt < ttlMs) {
    return { data: applyTransform(source.transform, cached.data, settings), error: null };
  }

  const response = await bridge.httpFetch(url, { responseType: "json", signal: options.signal });
  if (!response.ok || response.data === undefined) {
    if (cached) {
      return { data: applyTransform(source.transform, cached.data, settings), error: response.error ?? "Refresh failed." };
    }
    return { data: null, error: response.error ?? `Request returned ${response.status}.` };
  }

  await bridge.storageSet(cacheKey, { fetchedAt: Date.now(), data: response.data }).catch(() => {});
  return { data: applyTransform(source.transform, response.data, settings), error: null };
}

export async function fetchFeedSource(
  source: DeclarativeFeedSource,
  settings: Record<string, unknown>,
  bridge: WidgetHostBridge,
  options: { forceRefresh?: boolean; signal?: AbortSignal } = {}
): Promise<{ data: Record<string, unknown>; error: string | null }> {
  const rawFeeds = settings[source.feedsSetting];
  const allFeeds: WidgetFeedConfig[] = Array.isArray(rawFeeds)
    ? rawFeeds
        .filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null)
        .filter((item) => typeof item.url === "string" && item.url.trim().length > 0)
        .map((item, idx) => ({
          id: typeof item.id === "string" && item.id ? item.id : `feed-${idx}`,
          title: typeof item.title === "string" && item.title.trim() ? item.title.trim() : safeHostname(String(item.url)),
          url: String(item.url).trim()
        }))
    : [];

  const feedMode = asString(getSetting(settings, source.feedModeSetting), "all");
  const selectedFeedId = asString(getSetting(settings, source.selectedFeedIdSetting), "");
  const activeFeeds =
    feedMode === "selected" && selectedFeedId ? allFeeds.filter((feed) => feed.id === selectedFeedId) : allFeeds;

  if (activeFeeds.length === 0) {
    return {
      data: {
        items: [],
        failures: [],
        hasFeeds: false,
        hasItems: false,
        hasFailures: false,
        feedCount: 0,
        errorMessage: ""
      },
      error: null
    };
  }

  const maxItems = asNumber(getSetting(settings, source.maxItemsSetting), 8);
  const maxItemsPerFeed =
    feedMode === "selected" ? maxItems : asNumber(getSetting(settings, source.maxItemsPerFeedSetting), 3);
  const refreshMinutes = asNumber(getSetting(settings, source.refreshMinutesSetting), 30);

  const result = await bridge.fetchFeeds(activeFeeds, {
    maxItems,
    maxItemsPerFeed,
    refreshMinutes,
    forceRefresh: options.forceRefresh,
    signal: options.signal
  });

  const formattedItems = result.items.map((item) => ({
    ...item,
    publishedLabel: item.publishedAt ? formatRelativeTime(item.publishedAt) : ""
  }));

  const errorMessage = result.failures.length > 0 ? result.failures.map((f) => `${f.title}: ${f.message}`).join(" · ") : "";

  return {
    data: {
      items: formattedItems,
      failures: result.failures,
      hasFeeds: true,
      hasItems: formattedItems.length > 0,
      hasFailures: result.failures.length > 0,
      feedCount: activeFeeds.length,
      errorMessage
    },
    error: formattedItems.length === 0 && result.failures.length > 0 ? errorMessage : null
  };
}

export function isClockSource(source: DeclarativeDataSource): source is DeclarativeClockSource {
  return source.type === "clock";
}

function buildInterpolatedUrl(
  rawUrl: string,
  queryParams: Record<string, string> | undefined,
  settings: Record<string, unknown>
): string | null {
  try {
    const interpolatedUrl = interpolateSimple(rawUrl, { settings });
    const parsed = new URL(interpolatedUrl);
    if (queryParams) {
      for (const [key, template] of Object.entries(queryParams)) {
        const value = interpolateSimple(template, { settings });
        if (value !== "") {
          parsed.searchParams.set(key, value);
        }
      }
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function applyTransform(
  transform: DeclarativeHttpJsonSource["transform"],
  rawData: unknown,
  settings: Record<string, unknown>
): unknown {
  if (transform !== "openMeteoCurrent") {
    return rawData;
  }

  const data = (rawData ?? {}) as {
    current?: {
      temperature_2m?: number;
      apparent_temperature?: number;
      relative_humidity_2m?: number;
      precipitation?: number;
      weather_code?: number;
      wind_speed_10m?: number;
      is_day?: number;
    };
    current_units?: {
      temperature_2m?: string;
      precipitation?: string;
      wind_speed_10m?: string;
    };
  };

  const current = data.current ?? {};
  const units = data.current_units ?? {};
  const isF = settings.units === "fahrenheit";
  const tempUnit = units.temperature_2m ?? (isF ? "°F" : "°C");
  const precipUnit = units.precipitation ?? "mm";
  const windUnit = units.wind_speed_10m ?? "km/h";
  const code = typeof current.weather_code === "number" ? current.weather_code : 0;
  const condition = describeWeatherCode(code);
  const rawTemp = round(current.temperature_2m);
  const rawFeels = round(current.apparent_temperature);
  const temp = isF && units.temperature_2m === "°C" ? Math.round((rawTemp * 9) / 5 + 32) : rawTemp;
  const feels = isF && units.temperature_2m === "°C" ? Math.round((rawFeels * 9) / 5 + 32) : rawFeels;
  const displayTempUnit = isF && units.temperature_2m === "°C" ? "°F" : tempUnit;

  return {
    locationName: asString(settings.locationName, "London"),
    temperature: `${temp}${displayTempUnit}`,
    temperatureValue: temp,
    feelsLike: `${feels}${displayTempUnit}`,
    humidity: `${round(current.relative_humidity_2m)}%`,
    wind: `${round(current.wind_speed_10m)} ${windUnit}`,
    precipitation: `${round(current.precipitation, 1)} ${precipUnit}`,
    conditionLabel: condition.label,
    conditionIcon: condition.icon,
    isDay: current.is_day !== 0
  };
}

function describeWeatherCode(code: number): { label: string; icon: string } {
  if (code === 0) return { label: "Clear sky", icon: "sun" };
  if (code === 1 || code === 2) return { label: "Partly cloudy", icon: "cloud-sun" };
  if (code === 3) return { label: "Overcast", icon: "cloud" };
  if (code === 45 || code === 48) return { label: "Fog", icon: "cloud-fog" };
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return { label: "Rain", icon: "cloud-rain" };
  if ([71, 73, 75, 77, 85, 86].includes(code)) return { label: "Snow", icon: "cloud-snow" };
  if ([95, 96, 99].includes(code)) return { label: "Thunderstorm", icon: "cloud-lightning" };
  return { label: "Cloudy", icon: "cloud" };
}

export function resolvePath(scope: Record<string, unknown>, path: string): unknown {
  const segments = path.split(".").filter(Boolean);
  let current: unknown = scope;
  for (const segment of segments) {
    if (current === null || current === undefined || typeof current !== "object") {
      return undefined;
    }
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
}

export function interpolateSimple(template: string, scope: Record<string, unknown>): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_match, path: string) => {
    const value = resolvePath(scope, path);
    if (value === null || value === undefined) {
      return "";
    }
    return String(value);
  });
}

function safeDateParts(date: Date, options: { timeZone?: string }) {
  try {
    const numFmt = new Intl.DateTimeFormat("en-US", {
      ...options,
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
      day: "numeric",
      month: "numeric",
      year: "numeric",
      hour12: false
    });
    const map: Record<string, string> = {};
    for (const part of numFmt.formatToParts(date)) {
      map[part.type] = part.value;
    }
    const weekday = new Intl.DateTimeFormat("en-US", { ...options, weekday: "long" }).format(date);
    const monthName = new Intl.DateTimeFormat("en-US", { ...options, month: "long" }).format(date);
    const hourNum = Number(map.hour);
    return {
      hour: hourNum === 24 ? 0 : hourNum,
      minute: Number(map.minute),
      second: Number(map.second),
      day: Number(map.day),
      month: Number(map.month),
      year: Number(map.year),
      weekday,
      monthName
    };
  } catch {
    return {
      hour: date.getHours(),
      minute: date.getMinutes(),
      second: date.getSeconds(),
      day: date.getDate(),
      month: date.getMonth() + 1,
      year: date.getFullYear(),
      weekday: date.toLocaleDateString("en-US", { weekday: "long" }),
      monthName: date.toLocaleDateString("en-US", { month: "long" })
    };
  }
}

function getOrdinalSuffix(day: number): string {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) return "th";
  switch (day % 10) {
    case 1: return "st";
    case 2: return "nd";
    case 3: return "rd";
    default: return "th";
  }
}

function getIsoWeekNumber(date: Date): number {
  const target = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  return Math.ceil(((target.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
}

function formatRelativeTime(iso: string): string {
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return "";
  const diffMin = Math.round((Date.now() - parsed) / 60_000);
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.round(diffHr / 24)}d ago`;
}

function round(value: number | undefined, digits = 0): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  const m = 10 ** digits;
  return Math.round(value * m) / m;
}

function getSetting(settings: Record<string, unknown>, key?: string): unknown {
  return key ? settings[key] : undefined;
}

function asString(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value : fallback;
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function safeHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Feed";
  }
}
