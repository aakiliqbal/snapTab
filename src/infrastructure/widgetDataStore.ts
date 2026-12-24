import { getLocalStorageApi } from "./extensionApi";

const WIDGET_DATA_PREFIX = "snapTabWidgetData:";
const MAX_WIDGET_DATA_BYTES = 512_000;

function keyForWidget(widgetId: string): string {
  return `${WIDGET_DATA_PREFIX}${widgetId}`;
}

export async function readWidgetDataStore(widgetId: string): Promise<Record<string, unknown>> {
  const storageKey = keyForWidget(widgetId);
  const storage = getLocalStorageApi();

  if (storage) {
    try {
      const items = await storage.get([storageKey]);
      const raw = items[storageKey];
      return isRecord(raw) ? { ...raw } : {};
    } catch {
      return {};
    }
  }

  try {
    const raw = window.localStorage.getItem(storageKey);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    return isRecord(parsed) ? { ...parsed } : {};
  } catch {
    return {};
  }
}

export async function getWidgetDataValue<T = unknown>(widgetId: string, key: string): Promise<T | undefined> {
  const data = await readWidgetDataStore(widgetId);
  return data[key] as T | undefined;
}

export async function setWidgetDataValue(widgetId: string, key: string, value: unknown): Promise<void> {
  const current = await readWidgetDataStore(widgetId);
  const next = { ...current, [key]: value };
  const serialized = JSON.stringify(next);
  if (new Blob([serialized]).size > MAX_WIDGET_DATA_BYTES) {
    throw new Error(`Widget storage limit (${Math.round(MAX_WIDGET_DATA_BYTES / 1024)} KB) exceeded.`);
  }

  const storageKey = keyForWidget(widgetId);
  const storage = getLocalStorageApi();
  if (storage) {
    await storage.set({ [storageKey]: next });
    return;
  }

  window.localStorage.setItem(storageKey, serialized);
}

export async function deleteWidgetDataValue(widgetId: string, key: string): Promise<void> {
  const current = await readWidgetDataStore(widgetId);
  if (!(key in current)) {
    return;
  }

  delete current[key];
  const storageKey = keyForWidget(widgetId);
  const storage = getLocalStorageApi();
  if (storage) {
    await storage.set({ [storageKey]: current });
    return;
  }

  window.localStorage.setItem(storageKey, JSON.stringify(current));
}

export async function clearWidgetDataStore(widgetId: string): Promise<void> {
  const storageKey = keyForWidget(widgetId);
  const storage = getLocalStorageApi();
  if (storage) {
    await storage.remove([storageKey]);
    return;
  }

  window.localStorage.removeItem(storageKey);
}

export async function exportWidgetDataMap(widgetIds: string[]): Promise<Record<string, Record<string, unknown>>> {
  const result: Record<string, Record<string, unknown>> = {};
  for (const widgetId of [...new Set(widgetIds)]) {
    const data = await readWidgetDataStore(widgetId);
    if (Object.keys(data).length > 0) {
      result[widgetId] = data;
    }
  }
  return result;
}

export async function importWidgetDataMap(widgetData: Record<string, Record<string, unknown>>): Promise<void> {
  const storage = getLocalStorageApi();
  for (const [widgetId, data] of Object.entries(widgetData)) {
    if (!isRecord(data)) {
      continue;
    }
    const serialized = JSON.stringify(data);
    if (new Blob([serialized]).size > MAX_WIDGET_DATA_BYTES) {
      continue;
    }
    const storageKey = keyForWidget(widgetId);
    if (storage) {
      await storage.set({ [storageKey]: data });
    } else {
      window.localStorage.setItem(storageKey, serialized);
    }
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
