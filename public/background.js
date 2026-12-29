const maxResponseBytes = 1_000_000;
const fetchTimeoutMs = 10_000;

const ext = typeof browser !== "undefined" ? browser : chrome;

ext.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message.url !== "string") {
    return false;
  }

  if (message.type === "SNAPTAB_AI_AUTO_SUBMIT") {
    const prompt = typeof message.prompt === "string" ? message.prompt : "";
    const targetTabId = sender?.tab?.id;
    handleAiAutoSubmit(message.url, prompt, targetTabId)
      .then((ok) => sendResponse({ ok }))
      .catch((error) => sendErrorResponse(sendResponse, error));
    return true;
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

async function handleAiAutoSubmit(rawUrl, prompt, existingTabId) {
  const parsed = parseAllowedUrl(rawUrl);
  const url = parsed.toString();

  if (!ext.tabs || !ext.scripting) {
    console.warn("[SnapTab AI] tabs or scripting API unavailable");
    throw new HostFetchError("UNSUPPORTED", "Tab scripting is unavailable.");
  }

  let tabId = typeof existingTabId === "number" ? existingTabId : null;
  let injected = false;
  let timeoutId = null;

  const cleanup = () => {
    if (timeoutId) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
    ext.tabs.onUpdated.removeListener(onUpdated);
    ext.tabs.onRemoved.removeListener(onRemoved);
  };

  const runInject = () => {
    if (injected || typeof tabId !== "number" || !prompt.trim()) return;
    injected = true;
    cleanup();
    setTimeout(() => {
      try {
        console.log("[SnapTab AI] Injecting prompt into tab", tabId, url);
        const result = ext.scripting.executeScript({
          target: { tabId },
          func: injectAndSubmitAiPrompt,
          args: [prompt]
        });
        if (result && typeof result.then === "function") {
          result.then(
            () => console.log("[SnapTab AI] Injection executed on tab", tabId),
            (err) => console.error("[SnapTab AI] executeScript failed:", err)
          );
        }
      } catch (err) {
        console.error("[SnapTab AI] executeScript threw:", err);
      }
    }, 350);
  };

  const onUpdated = (updatedTabId, info) => {
    if (tabId !== null && updatedTabId === tabId && info.status === "complete") {
      runInject();
    }
  };
  const onRemoved = (removedTabId) => {
    if (tabId !== null && removedTabId === tabId) {
      cleanup();
    }
  };

  // Register listeners BEFORE navigating so fast cached loads are never missed.
  if (tabId !== null && prompt.trim()) {
    ext.tabs.onUpdated.addListener(onUpdated);
    ext.tabs.onRemoved.addListener(onRemoved);
    timeoutId = setTimeout(() => {
      console.warn("[SnapTab AI] Timed out waiting for tab load:", tabId, url);
      cleanup();
    }, 25_000);
  }

  try {
    if (tabId !== null) {
      await ext.tabs.update(tabId, { url });
    } else {
      const created = await ext.tabs.create({ url, active: true });
      tabId = typeof created?.id === "number" ? created.id : null;
      if (tabId !== null && prompt.trim()) {
        ext.tabs.onUpdated.addListener(onUpdated);
        ext.tabs.onRemoved.addListener(onRemoved);
        timeoutId = setTimeout(() => {
          console.warn("[SnapTab AI] Timed out waiting for tab load:", tabId, url);
          cleanup();
        }, 25_000);
      }
    }
  } catch (err) {
    cleanup();
    throw err;
  }

  return true;
}

function injectAndSubmitAiPrompt(promptText) {
  const INPUT_SELECTORS = [
    'rich-textarea .ql-editor[contenteditable="true"]',
    'rich-textarea [contenteditable="true"]',
    '#prompt-textarea',
    'div.ProseMirror[contenteditable="true"]',
    'div[aria-label*="Ask Gemini" i][contenteditable="true"]',
    'div[aria-label*="prompt" i][contenteditable="true"]',
    'div[contenteditable="true"][role="textbox"]',
    'textarea[placeholder]',
    'textarea',
    '[contenteditable="true"]'
  ];

  const SEND_SELECTORS = [
    'button[data-testid="send-button"]',
    'button[aria-label="Send message" i]',
    'button[aria-label="Send prompt" i]',
    'button.send-button',
    'button[aria-label*="send message" i]',
    'button[aria-label*="send prompt" i]',
    'button[data-testid*="send" i]',
    'button[aria-label*="send" i]',
    'button[aria-label*="submit" i]',
    'button[type="submit"]'
  ];

  const isVisible = (el) => {
    if (!el || !(el instanceof HTMLElement)) return false;
    const rect = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    return rect.width > 12 && rect.height > 12 && style.visibility !== "hidden" && style.display !== "none" && Number(style.opacity || "1") > 0;
  };

  const findInput = () => {
    for (const sel of INPUT_SELECTORS) {
      const nodes = document.querySelectorAll(sel);
      for (const node of nodes) {
        if (
          node instanceof HTMLElement &&
          isVisible(node) &&
          !node.hasAttribute("disabled") &&
          node.getAttribute("aria-disabled") !== "true" &&
          !node.hasAttribute("readonly")
        ) {
          return node;
        }
      }
    }
    return null;
  };

  const readInputText = (input) => {
    if (input instanceof HTMLTextAreaElement || input instanceof HTMLInputElement) {
      return (input.value || "").trim();
    }
    return (input.innerText || input.textContent || "").trim();
  };

  const isButtonReady = (btn) =>
    btn instanceof HTMLButtonElement &&
    !btn.disabled &&
    btn.getAttribute("aria-disabled") !== "true" &&
    isVisible(btn);

  const findSendButton = (input) => {
    // Search both nearest container and full document (Gemini/Claude render send buttons outside inner form).
    const scopes = [];
    const form = input.closest("form");
    if (form) scopes.push(form);
    const richRoot = input.closest("input-area-v2, .input-area-container, [data-testid='composer']");
    if (richRoot && richRoot !== form) scopes.push(richRoot);
    scopes.push(document);

    for (const scope of scopes) {
      for (const sel of SEND_SELECTORS) {
        const candidates = scope.querySelectorAll(sel);
        for (const btn of candidates) {
          if (isButtonReady(btn)) return btn;
        }
      }
      // Gemini fallback: mat-icon or fonticon send button without text aria-label match
      const sendIcons = scope.querySelectorAll('mat-icon[fonticon="send"], mat-icon[data-mat-icon-name="send"], [data-icon="send"]');
      for (const icon of sendIcons) {
        const btn = icon.closest("button");
        if (btn && isButtonReady(btn)) return btn;
      }
    }
    return null;
  };

  const fillInput = (input) => {
    input.click();
    input.focus();

    if (input instanceof HTMLTextAreaElement || input instanceof HTMLInputElement) {
      const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
      if (setter) setter.call(input, promptText);
      else input.value = promptText;
      input.dispatchEvent(new InputEvent("input", { bubbles: true, data: promptText, inputType: "insertText" }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      return;
    }

    // Contenteditable editors (Gemini Quill, ChatGPT/Claude ProseMirror)
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(input);
    selection?.removeAllRanges();
    selection?.addRange(range);

    let inserted = false;
    try {
      inserted = document.execCommand("insertText", false, promptText);
    } catch {
      inserted = false;
    }

    // If execCommand did not populate the editor (e.g. Gemini Quill), try synthetic paste event.
    if (!inserted || !readInputText(input)) {
      try {
        const dt = new DataTransfer();
        dt.setData("text/plain", promptText);
        input.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: dt }));
      } catch {
        // Ignore if DataTransfer is restricted.
      }
    }

    // Final fallback: direct DOM paragraph fill + input event
    if (!readInputText(input)) {
      const p = document.createElement("p");
      p.textContent = promptText;
      input.replaceChildren(p);
      input.dispatchEvent(new InputEvent("input", { bubbles: true, data: promptText, inputType: "insertText" }));
    }
  };

  let submitted = false;
  const startSubmitLoop = (input) => {
    let tries = 0;
    const maxTries = 22; // ~4.4s polling window for React/Angular to enable the Send button
    const sendTimer = setInterval(() => {
      if (submitted) {
        clearInterval(sendTimer);
        return;
      }
      tries += 1;
      const active = document.contains(input) ? input : findInput();
      if (!active) {
        if (tries >= maxTries) clearInterval(sendTimer);
        return;
      }

      // If prompt was wiped by late hydration, refill it once/twice before giving up.
      if (!readInputText(active)) {
        if (tries <= 4) {
          fillInput(active);
          return;
        }
        // Prompt disappeared after we clicked or site submitted via ?q=
        clearInterval(sendTimer);
        return;
      }

      const sendBtn = findSendButton(active);
      if (sendBtn) {
        submitted = true;
        clearInterval(sendTimer);
        sendBtn.click();
        return;
      }

      if (tries >= maxTries) {
        clearInterval(sendTimer);
        submitted = true;
        active.focus();
        active.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true })
        );
        active.dispatchEvent(
          new KeyboardEvent("keyup", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true })
        );
      }
    }, 200);
  };

  const tryStart = () => {
    const input = findInput();
    if (!input) return false;
    // Only fill if empty (e.g. if ?q= already pre-filled ChatGPT, keep it and jump straight to submit!).
    if (!readInputText(input)) {
      fillInput(input);
    }
    startSubmitLoop(input);
    return true;
  };

  // Give late-hydrating SPAs (especially Gemini) a short beat if input isn't mounted yet.
  if (tryStart()) return;

  let attempts = 0;
  const maxAttempts = 48; // ~12s
  const poll = setInterval(() => {
    attempts += 1;
    if (tryStart() || attempts >= maxAttempts) {
      clearInterval(poll);
    }
  }, 250);
}
