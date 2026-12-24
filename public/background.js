const maxResponseBytes = 1_000_000;
const fetchTimeoutMs = 10_000;

const ext = typeof browser !== "undefined" ? browser : chrome;

ext.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message.url !== "string") {
    return false;
  }

  if (message.type === "SNAPTAB_FETCH_RSS_FEED") {
    fetchRemoteResource(message.url, { responseType: "text" })
      .then((response) => {
        sendResponse({
          ok: true,
          status: response.status,
          text: response.text
        });
      })
      .catch((error) => sendErrorResponse(sendResponse, error));
    return true;
  }

  if (message.type === "SNAPTAB_HOST_FETCH") {
    const responseType = message.responseType === "json" ? "json" : "text";
    fetchRemoteResource(message.url, {
      responseType,
      accept: typeof message.accept === "string" ? message.accept : undefined
    })
      .then((response) => {
        sendResponse({
          ok: true,
          status: response.status,
          ...(responseType === "json" ? { data: response.data } : { text: response.text })
        });
      })
      .catch((error) => sendErrorResponse(sendResponse, error));
    return true;
  }

  return false;
});

function sendErrorResponse(sendResponse, error) {
  sendResponse({
    ok: false,
    status: error instanceof HostFetchError ? error.status : 0,
    code: error instanceof HostFetchError ? error.code : "FETCH_FAILED",
    error: error instanceof Error ? error.message : "Request unavailable."
  });
}

class HostFetchError extends Error {
  constructor(code, message, status = 0) {
    super(message);
    this.name = "HostFetchError";
    this.code = code;
    this.status = status;
  }
}

async function fetchRemoteResource(url, options = {}) {
  const responseType = options.responseType === "json" ? "json" : "text";
  const parsed = parseAllowedUrl(url);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), fetchTimeoutMs);

  try {
    const headers = options.accept ? { Accept: options.accept } : undefined;
    const response = await fetch(parsed.toString(), { signal: controller.signal, headers });
    parseAllowedUrl(response.url);
    if (!response.ok) {
      throw new HostFetchError("HTTP_ERROR", `Request returned ${response.status}.`, response.status);
    }

    assertReadableContent(response.headers.get("content-type"));
    const text = await readLimitedText(response);

    if (responseType === "json") {
      try {
        return { status: response.status, data: JSON.parse(text) };
      } catch {
        throw new HostFetchError("INVALID_JSON", "Response is not valid JSON.", response.status);
      }
    }

    return { status: response.status, text };
  } catch (error) {
    if (error instanceof HostFetchError) {
      throw error;
    }

    if (error instanceof DOMException && error.name === "AbortError") {
      throw new HostFetchError("TIMEOUT", "Request timed out.");
    }

    throw new HostFetchError("FETCH_FAILED", error instanceof Error ? error.message : "Request unavailable.");
  } finally {
    clearTimeout(timeout);
  }
}

function parseAllowedUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new HostFetchError("INVALID_URL", "URL is invalid.");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new HostFetchError("UNSUPPORTED_PROTOCOL", "URL must use HTTP or HTTPS.");
  }

  if (isBlockedHost(url.hostname)) {
    throw new HostFetchError("BLOCKED_HOST", "URL points to a private or local host.");
  }

  return url;
}

function isBlockedHost(hostname) {
  const host = hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host === "::1") {
    return true;
  }

  const parts = host.split(".").map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return false;
  }

  const [first, second] = parts;
  return (
    first === 10 ||
    first === 127 ||
    (first === 169 && second === 254) ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168)
  );
}

function assertReadableContent(contentType) {
  if (!contentType) {
    return;
  }

  const normalized = contentType.toLowerCase();
  if (
    normalized.includes("image/") ||
    normalized.includes("audio/") ||
    normalized.includes("video/") ||
    normalized.includes("application/octet-stream")
  ) {
    throw new HostFetchError("UNSUPPORTED_CONTENT", "Response is not readable text.");
  }
}

async function readLimitedText(response) {
  if (!response.body) {
    const text = await response.text();
    if (new Blob([text]).size > maxResponseBytes) {
      throw new HostFetchError("RESPONSE_TOO_LARGE", "Response is too large.");
    }
    return text;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytesRead = 0;
  let text = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }

    bytesRead += value.byteLength;
    if (bytesRead > maxResponseBytes) {
      await reader.cancel();
      throw new HostFetchError("RESPONSE_TOO_LARGE", "Response is too large.");
    }

    text += decoder.decode(value, { stream: true });
  }

  return text + decoder.decode();
}
