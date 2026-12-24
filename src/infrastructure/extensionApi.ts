/**
 * Cross-browser WebExtension API shim supporting both Chrome (`chrome.*` callbacks/promises)
 * and Firefox (`browser.*` promises) without pulling in a runtime polyfill.
 */

export type StorageArea = {
  get: (keys: string | string[]) => Promise<Record<string, unknown>>;
  set: (items: Record<string, unknown>) => Promise<void>;
  remove: (keys: string | string[]) => Promise<void>;
};

export type PermissionsApi = {
  contains: (opts: { origins: string[] }) => Promise<boolean>;
  request: (opts: { origins: string[] }) => Promise<boolean>;
};

export type RuntimeApi = {
  sendMessage: (message: unknown) => Promise<unknown>;
  getManifest: () => { version?: string; name?: string } | null;
};

type RawCallbackOrPromiseFn<TResult> = (...args: unknown[]) => Promise<TResult> | void;

type RawExtensionGlobal = {
  runtime?: {
    lastError?: { message?: string };
    sendMessage?: RawCallbackOrPromiseFn<unknown>;
    getManifest?: () => { version?: string; name?: string };
  };
  storage?: {
    local?: {
      get?: RawCallbackOrPromiseFn<Record<string, unknown>>;
      set?: RawCallbackOrPromiseFn<void>;
      remove?: RawCallbackOrPromiseFn<void>;
    };
    onChanged?: {
      addListener: (listener: (changes: Record<string, unknown>, areaName: string) => void) => void;
      removeListener: (listener: (changes: Record<string, unknown>, areaName: string) => void) => void;
    };
  };
  permissions?: {
    contains?: RawCallbackOrPromiseFn<boolean>;
    request?: RawCallbackOrPromiseFn<boolean>;
  };
};

function getGlobalApi(): { api: RawExtensionGlobal | null; isPromiseNative: boolean } {
  const g = globalThis as unknown as {
    browser?: RawExtensionGlobal;
    chrome?: RawExtensionGlobal;
  };

  if (g.browser?.runtime || g.browser?.storage) {
    return { api: g.browser, isPromiseNative: true };
  }

  if (g.chrome?.runtime || g.chrome?.storage) {
    return { api: g.chrome, isPromiseNative: false };
  }

  return { api: null, isPromiseNative: false };
}

function getLastErrorMessage(api: RawExtensionGlobal): string | null {
  return api.runtime?.lastError?.message ?? null;
}

function callApi<T>(
  api: RawExtensionGlobal,
  isPromiseNative: boolean,
  fn: RawCallbackOrPromiseFn<T>,
  args: unknown[]
): Promise<T> {
  if (isPromiseNative) {
    return Promise.resolve(fn(...args) as Promise<T>);
  }

  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const callback = (result: T) => {
      if (settled) {
        return;
      }
      settled = true;
      const errorMessage = getLastErrorMessage(api);
      if (errorMessage) {
        reject(new Error(errorMessage));
        return;
      }
      resolve(result);
    };

    try {
      const maybePromise = fn(...args, callback);
      if (maybePromise && typeof (maybePromise as Promise<T>).then === "function") {
        (maybePromise as Promise<T>).then(
          (value) => {
            if (!settled) {
              settled = true;
              resolve(value);
            }
          },
          (error: unknown) => {
            if (!settled) {
              settled = true;
              reject(error instanceof Error ? error : new Error(String(error)));
            }
          }
        );
      }
    } catch (error) {
      if (!settled) {
        settled = true;
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    }
  });
}

export function hasExtensionRuntime(): boolean {
  const { api } = getGlobalApi();
  return Boolean(api?.runtime?.sendMessage);
}

export function getLocalStorageApi(): StorageArea | null {
  const { api, isPromiseNative } = getGlobalApi();
  const local = api?.storage?.local;
  if (!api || !local?.get || !local?.set || !local?.remove) {
    return null;
  }

  return {
    get: (keys) => callApi<Record<string, unknown>>(api, isPromiseNative, local.get!.bind(local), [keys]),
    set: (items) => callApi<void>(api, isPromiseNative, local.set!.bind(local), [items]),
    remove: (keys) => callApi<void>(api, isPromiseNative, local.remove!.bind(local), [keys])
  };
}

export function getPermissionsApi(): PermissionsApi | null {
  const { api, isPromiseNative } = getGlobalApi();
  const perms = api?.permissions;
  if (!api || !perms?.contains || !perms?.request) {
    return null;
  }

  return {
    contains: (opts) => callApi<boolean>(api, isPromiseNative, perms.contains!.bind(perms), [opts]),
    request: (opts) => callApi<boolean>(api, isPromiseNative, perms.request!.bind(perms), [opts])
  };
}

export function getRuntimeApi(): RuntimeApi | null {
  const { api, isPromiseNative } = getGlobalApi();
  const runtime = api?.runtime;
  if (!api || !runtime?.sendMessage) {
    return null;
  }

  return {
    sendMessage: (message) => callApi<unknown>(api, isPromiseNative, runtime.sendMessage!.bind(runtime), [message]),
    getManifest: () => (runtime.getManifest ? runtime.getManifest() : null)
  };
}

export function subscribeStorageChanges(
  handler: (changes: Record<string, unknown>, areaName: string) => void
): () => void {
  const { api } = getGlobalApi();
  const onChanged = api?.storage?.onChanged;
  if (!onChanged) {
    return () => {};
  }

  onChanged.addListener(handler);
  return () => onChanged.removeListener(handler);
}

export type HostFetchRequest = {
  url: string;
  responseType?: "text" | "json";
  accept?: string;
};

export type HostFetchResponse = {
  ok: boolean;
  status: number;
  text?: string;
  data?: unknown;
  code?: string;
  error?: string;
};

export async function hostFetch(request: HostFetchRequest, signal?: AbortSignal): Promise<HostFetchResponse> {
  const runtime = getRuntimeApi();
  if (runtime) {
    if (signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }

    const fetchPromise = runtime.sendMessage({
      type: "SNAPTAB_HOST_FETCH",
      url: request.url,
      responseType: request.responseType ?? "text",
      accept: request.accept
    });

    const response = await raceWithAbort(fetchPromise, signal);
    if (!isHostFetchResponse(response)) {
      return { ok: false, status: 0, code: "INVALID_RESPONSE", error: "Host fetch failed." };
    }

    return response;
  }

  const headers: Record<string, string> = {};
  if (request.accept) {
    headers.Accept = request.accept;
  }

  const response = await fetch(request.url, { signal, headers });
  const status = response.status;
  if (!response.ok) {
    return { ok: false, status, code: "HTTP_ERROR", error: `Request returned ${status}.` };
  }

  if (request.responseType === "json") {
    const data = (await response.json()) as unknown;
    return { ok: true, status, data };
  }

  const text = await response.text();
  return { ok: true, status, text };
}

function raceWithAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) {
    return promise;
  }

  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new DOMException("Aborted", "AbortError"));
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      }
    );
  });
}

function isHostFetchResponse(value: unknown): value is HostFetchResponse {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as HostFetchResponse).ok === "boolean" &&
    typeof (value as HostFetchResponse).status === "number"
  );
}
