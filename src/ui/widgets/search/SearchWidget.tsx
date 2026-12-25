import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, ChevronDown, Globe, Sparkles } from "lucide-react";
import { brandIcons, type BrandIcon } from "../../../domain/brandIcons";
import {
  DEFAULT_AI_AGENTS,
  buildAiAgentUrl,
  buildSearchUrl,
  searchProviders,
  searchVerticals,
  type AiAgentConfig,
  type SearchMode,
  type SearchProviderId,
  type SearchVerticalId
} from "../../../domain/tabState";
import type { SearchWidgetSettings } from "../../../domain/canvas";

type SearchWidgetProps = {
  activeProvider: { label: string };
  query: string;
  settings: SearchWidgetSettings;
  setQuery: (query: string) => void;
  changeSearchVertical: (verticalId: SearchVerticalId) => void;
  changeSearchWidgetSetting: <K extends keyof SearchWidgetSettings>(key: K, value: SearchWidgetSettings[K]) => void;
};

type ProviderMark =
  | { type: "icon"; icon: Pick<BrandIcon, "hex" | "path"> }
  | { type: "image"; src: string };

const providerMarks: Record<SearchProviderId, ProviderMark> = {
  google: { type: "icon", icon: brandIcons.google },
  bing: { type: "image", src: "https://www.bing.com/favicon.ico" },
  yahoo: { type: "image", src: "https://www.yahoo.com/favicon.ico" },
  yandex: { type: "image", src: "https://yandex.com/favicon.ico" },
  duckduckgo: { type: "icon", icon: brandIcons.duckduckgo }
};

export function SearchWidget({
  activeProvider,
  changeSearchVertical,
  changeSearchWidgetSetting,
  query,
  setQuery,
  settings
}: SearchWidgetProps) {
  const reducedMotion = Boolean(useReducedMotion());
  const formRef = useRef<HTMLFormElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ left: number; top: number }>({ left: 0, top: 0 });
  const [flipDirection, setFlipDirection] = useState<1 | -1>(1);
  const [copyToast, setCopyToast] = useState<string | null>(null);
  const navTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (navTimerRef.current !== null) {
        window.clearTimeout(navTimerRef.current);
      }
    };
  }, []);

  const searchMode: SearchMode = settings.searchMode === "ai" ? "ai" : "web";
  const aiAgents = settings.aiAgents?.length ? settings.aiAgents : [...DEFAULT_AI_AGENTS];
  const activeAgent = aiAgents.find((agent) => agent.id === settings.activeAiAgentId) ?? aiAgents[0];
  const searchModeRef = useRef(searchMode);
  searchModeRef.current = searchMode;
  const setModeRef = useRef<(nextMode: SearchMode, direction: 1 | -1) => void>(() => {});

  const updateMenuPosition = () => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const menuWidth = 228;
    const maxLeft = Math.max(12, window.innerWidth - menuWidth - 12);
    const left = Math.min(maxLeft, Math.max(12, rect.left));
    const top = Math.min(window.innerHeight - 24, rect.bottom + 10);
    setMenuPos({ left, top });
  };

  useLayoutEffect(() => {
    if (!menuOpen) return;
    updateMenuPosition();
  }, [menuOpen, searchMode]);

  useEffect(() => {
    if (!menuOpen) return;

    function handlePointerDown(event: globalThis.MouseEvent) {
      const target = event.target as Node | null;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setMenuOpen(false);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        triggerRef.current?.focus();
      }
    }

    function handleViewportChange() {
      updateMenuPosition();
    }

    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleViewportChange);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleViewportChange);
    };
  }, [menuOpen]);

  function setMode(nextMode: SearchMode, direction: 1 | -1) {
    if (nextMode === searchMode) return;
    setFlipDirection(direction);
    changeSearchWidgetSetting("searchMode", nextMode);
  }
  setModeRef.current = setMode;

  useEffect(() => {
    const form = formRef.current;
    if (!form) return;

    let lastEventTime = 0;
    let lastAbsDelta = 0;
    let tailMinAbsDelta = 0;
    let lastSign = 0;
    let committed = false;

    function handleWheel(event: globalThis.WheelEvent) {
      const absDelta = Math.abs(event.deltaY);
      if (absDelta < 1 || absDelta <= Math.abs(event.deltaX)) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();

      const now = performance.now();
      const gap = now - lastEventTime;
      const sign = event.deltaY > 0 ? 1 : -1;

      const isPause = lastEventTime === 0 || gap > 140;
      const isStrongReversal = committed && sign !== lastSign && absDelta >= 10;
      const isNewFlickSpike =
        committed &&
        sign === lastSign &&
        absDelta >= 22 &&
        absDelta > tailMinAbsDelta * 2.6 &&
        absDelta > lastAbsDelta + 8;

      const isNewGesture = isPause || isStrongReversal || isNewFlickSpike;

      lastEventTime = now;
      lastAbsDelta = absDelta;

      if (!isNewGesture && committed) {
        if (sign === lastSign && absDelta < tailMinAbsDelta) {
          tailMinAbsDelta = absDelta;
        }
        return;
      }

      lastSign = sign;

      if (absDelta < 14) {
        return;
      }

      committed = true;
      tailMinAbsDelta = absDelta;
      const direction: 1 | -1 = sign > 0 ? 1 : -1;
      setModeRef.current(searchModeRef.current === "web" ? "ai" : "web", direction);
    }

    form.addEventListener("wheel", handleWheel, { passive: false });
    return () => form.removeEventListener("wheel", handleWheel);
  }, []);

  async function copyPromptText(text: string): Promise<boolean> {
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // Fall back to execCommand below for restricted contexts.
      }
    }

    try {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.left = "-9999px";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand("copy");
      textarea.remove();
      return copied;
    } catch {
      return false;
    }
  }

  async function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmedQuery = query.trim();
    if (!trimmedQuery) {
      return;
    }

    if (searchMode === "ai" && activeAgent) {
      const targetUrl = buildAiAgentUrl(activeAgent, trimmedQuery);
      if (activeAgent.copyToClipboard) {
        const copied = await copyPromptText(trimmedQuery);
        if (copied) {
          setCopyToast(`Copied for ${activeAgent.label} — press Paste (⌘V / Ctrl+V)`);
        }
        if (navTimerRef.current !== null) {
          window.clearTimeout(navTimerRef.current);
        }
        navTimerRef.current = window.setTimeout(() => {
          window.location.href = targetUrl;
        }, copied ? 420 : 0);
        return;
      }
      window.location.href = targetUrl;
      return;
    }

    window.location.href = buildSearchUrl(settings.searchProvider, settings.searchVertical, trimmedQuery);
  }

  function selectVertical(event: MouseEvent<HTMLButtonElement>) {
    const verticalId = event.currentTarget.dataset.verticalId as SearchVerticalId;
    changeSearchVertical(verticalId);
  }

  const placeholderText =
    searchMode === "ai" && activeAgent ? `Ask ${activeAgent.label}...` : `Search ${activeProvider.label}...`;

  const transition = reducedMotion ? { duration: 0 } : { duration: 0.2, ease: [0.22, 1, 0.36, 1] as const };

  return (
    <section className={`search-panel${searchMode === "ai" ? " is-ai-mode" : ""}`}>
      {settings.showProviderTabs ? (
        <AnimatePresence initial={false} mode="wait">
          {searchMode === "ai" ? (
            <motion.div
              animate={{ opacity: 1, y: 0 }}
              aria-label="AI agents"
              className="search-tabs search-ai-tabs"
              exit={{ opacity: 0, y: flipDirection * -6 }}
              initial={{ opacity: 0, y: flipDirection * 6 }}
              key="ai-tabs"
              role="tablist"
              transition={transition}
            >
              {aiAgents.map((agent) => (
                <button
                  aria-selected={agent.id === activeAgent?.id}
                  className={agent.id === activeAgent?.id ? "active" : ""}
                  key={agent.id}
                  onClick={() => changeSearchWidgetSetting("activeAiAgentId", agent.id)}
                  role="tab"
                  type="button"
                >
                  {agent.label}
                </button>
              ))}
            </motion.div>
          ) : (
            <motion.div
              animate={{ opacity: 1, y: 0 }}
              aria-label={`${activeProvider.label} search category`}
              className="search-tabs"
              exit={{ opacity: 0, y: flipDirection * -6 }}
              initial={{ opacity: 0, y: flipDirection * 6 }}
              key="web-tabs"
              role="tablist"
              transition={transition}
            >
              {Object.entries(searchVerticals).map(([id, vertical]) => (
                <button
                  aria-selected={id === settings.searchVertical}
                  className={id === settings.searchVertical ? "active" : ""}
                  data-vertical-id={id}
                  key={id}
                  onClick={selectVertical}
                  role="tab"
                  type="button"
                >
                  {vertical.label}
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      ) : null}

      <form
        className={`search-box${searchMode === "ai" ? " is-ai-mode" : ""}`}
        onSubmit={submitSearch}
        ref={formRef}
        title="Scroll up/down to switch between Web Search and AI"
      >
        {settings.showSearchMark ? (
          <button
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            aria-label={
              searchMode === "ai" && activeAgent
                ? `Switch AI agent or search engine (current: ${activeAgent.label})`
                : `Switch search engine or AI agent (current: ${activeProvider.label})`
            }
            className={`search-mark search-mark-trigger${menuOpen ? " is-open" : ""}`}
            onClick={() => setMenuOpen((open) => !open)}
            ref={triggerRef}
            type="button"
          >
            <AnimatePresence initial={false} mode="wait">
              <motion.span
                animate={{ opacity: 1, y: 0, scale: 1 }}
                className="search-mark-inner"
                exit={{ opacity: 0, y: flipDirection * -10, scale: 0.78 }}
                initial={{ opacity: 0, y: flipDirection * 10, scale: 0.78 }}
                key={searchMode === "ai" ? `ai-${activeAgent?.id}` : `web-${settings.searchProvider}`}
                transition={transition}
              >
                {searchMode === "ai" && activeAgent ? (
                  <AiAgentGlyph agent={activeAgent} />
                ) : (
                  <ProviderBrandGlyph providerId={settings.searchProvider} />
                )}
              </motion.span>
            </AnimatePresence>
            <span className="search-mark-chevron" aria-hidden="true">
              <ChevronDown size={9} strokeWidth={3} />
            </span>
          </button>
        ) : null}

        <div className="search-input-wrap">
          {!query ? (
            <div className="search-placeholder-slot" aria-hidden="true">
              <AnimatePresence initial={false} mode="wait">
                <motion.span
                  animate={{ opacity: 1, y: 0 }}
                  className="search-placeholder-text"
                  exit={{ opacity: 0, y: flipDirection * -14 }}
                  initial={{ opacity: 0, y: flipDirection * 14 }}
                  key={placeholderText}
                  transition={transition}
                >
                  {placeholderText}
                </motion.span>
              </AnimatePresence>
            </div>
          ) : null}
          <input
            aria-label={
              searchMode === "ai" && activeAgent
                ? `Ask ${activeAgent.label}`
                : `Search ${searchVerticals[settings.searchVertical].label} with ${activeProvider.label}`
            }
            onChange={(event) => setQuery(event.target.value)}
            value={query}
          />
        </div>
      </form>

      {copyToast
        ? createPortal(
            <div className="search-copy-toast" role="status" aria-live="polite">
              {copyToast}
            </div>,
            document.body
          )
        : null}

      {menuOpen
        ? createPortal(
            <div
              className="search-provider-popover"
              ref={menuRef}
              role="menu"
              aria-label="Choose search engine or AI agent"
              style={{ left: `${menuPos.left}px`, top: `${menuPos.top}px` }}
            >
              <div className="search-mode-segmented" role="group" aria-label="Search mode">
                <button
                  aria-pressed={searchMode === "web"}
                  className={searchMode === "web" ? "active" : ""}
                  onClick={() => setMode("web", -1)}
                  type="button"
                >
                  <Globe size={13} aria-hidden="true" />
                  <span>Search</span>
                </button>
                <button
                  aria-pressed={searchMode === "ai"}
                  className={searchMode === "ai" ? "active" : ""}
                  onClick={() => setMode("ai", 1)}
                  type="button"
                >
                  <Sparkles size={13} aria-hidden="true" />
                  <span>AI</span>
                </button>
              </div>

              <div className="search-provider-list">
                {searchMode === "web"
                  ? (Object.entries(searchProviders) as Array<[SearchProviderId, { label: string }]>).map(([id, provider]) => {
                      const active = id === settings.searchProvider;
                      return (
                        <button
                          aria-checked={active}
                          className={`search-provider-option${active ? " active" : ""}`}
                          key={id}
                          onClick={() => {
                            changeSearchWidgetSetting("searchProvider", id);
                            setMenuOpen(false);
                          }}
                          role="menuitemradio"
                          type="button"
                        >
                          <span className="search-provider-option-icon">
                            <ProviderBrandGlyph providerId={id} />
                          </span>
                          <span className="search-provider-option-label">{provider.label}</span>
                          {active ? <Check size={14} className="search-provider-check" aria-hidden="true" /> : null}
                        </button>
                      );
                    })
                  : aiAgents.map((agent) => {
                      const active = agent.id === activeAgent?.id;
                      return (
                        <button
                          aria-checked={active}
                          className={`search-provider-option${active ? " active" : ""}`}
                          key={agent.id}
                          onClick={() => {
                            changeSearchWidgetSetting("activeAiAgentId", agent.id);
                            setMenuOpen(false);
                          }}
                          role="menuitemradio"
                          type="button"
                        >
                          <span className="search-provider-option-icon">
                            <AiAgentGlyph agent={agent} />
                          </span>
                          <span className="search-provider-option-label">{agent.label}</span>
                          {active ? <Check size={14} className="search-provider-check" aria-hidden="true" /> : null}
                        </button>
                      );
                    })}
              </div>

              <div className="search-provider-hint">Scroll on search bar to flip Search ⇄ AI</div>
            </div>,
            document.body
          )
        : null}
    </section>
  );
}

function ProviderBrandGlyph({ providerId }: { providerId: SearchProviderId }) {
  const mark = providerMarks[providerId];

  if (mark.type === "icon") {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24">
        <path d={mark.icon.path} fill={`#${mark.icon.hex}`} />
      </svg>
    );
  }

  return <img alt="" src={mark.src} />;
}

function getAgentFaviconUrl(urlTemplate: string): string | null {
  try {
    const sample = urlTemplate.includes("{q}") ? urlTemplate.replaceAll("{q}", "hi") : urlTemplate;
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(new URL(sample).hostname)}&sz=64`;
  } catch {
    return null;
  }
}

export function AiAgentGlyph({ agent }: { agent: AiAgentConfig }) {
  const [faviconFailed, setFaviconFailed] = useState(false);

  switch (agent.id) {
    case "gemini":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24">
          <defs>
            <linearGradient id="st-gemini-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#4285F4" />
              <stop offset="55%" stopColor="#9B72CB" />
              <stop offset="100%" stopColor="#D96570" />
            </linearGradient>
          </defs>
          <path
            d="M12 1.5C12.3 7.1 16.9 11.7 22.5 12C16.9 12.3 12.3 16.9 12 22.5C11.7 16.9 7.1 12.3 1.5 12C7.1 11.7 11.7 7.1 12 1.5Z"
            fill="url(#st-gemini-grad)"
          />
        </svg>
      );
    case "chatgpt":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24">
          <path
            d="M22.28 9.82a5.98 5.98 0 0 0-.52-4.91 6.05 6.05 0 0 0-6.51-2.9A6.07 6.07 0 0 0 4.98 4.18a5.98 5.98 0 0 0-4 2.9 6.05 6.05 0 0 0 .74 7.1 5.98 5.98 0 0 0 .51 4.91 6.05 6.05 0 0 0 6.51 2.9A5.98 5.98 0 0 0 13.26 24a6.06 6.06 0 0 0 5.77-4.21 5.99 5.99 0 0 0 4-2.9 6.06 6.06 0 0 0-.75-7.07ZM13.26 22.43a4.48 4.48 0 0 1-2.88-1.04l.14-.08 4.78-2.76a.8.8 0 0 0 .39-.68v-6.74l2.02 1.17a.07.07 0 0 1 .04.05v5.58a4.5 4.5 0 0 1-4.49 4.5Zm-9.66-4.13a4.47 4.47 0 0 1-.53-3.01l.14.09 4.78 2.75a.78.78 0 0 0 .78 0l5.84-3.37v2.33a.08.08 0 0 1-.03.06L9.74 19.95a4.5 4.5 0 0 1-6.14-1.65ZM2.34 7.9a4.49 4.49 0 0 1 2.37-1.97V11.6a.77.77 0 0 0 .39.68l5.81 3.35-2.02 1.17a.08.08 0 0 1-.07 0l-4.83-2.79A4.5 4.5 0 0 1 2.34 7.9Zm16.6 3.85L13.1 8.36l2.02-1.16a.08.08 0 0 1 .07 0l4.83 2.79a4.5 4.5 0 0 1-.7 8.1V12.44a.79.79 0 0 0-.39-.68Zm2.01-3.02-.14-.09-4.77-2.78a.78.78 0 0 0-.79 0L9.41 9.23V6.9a.07.07 0 0 1 .03-.06l4.83-2.79a4.5 4.5 0 0 1 6.68 4.66ZM8.31 12.86l-2.02-1.16a.08.08 0 0 1-.04-.06V6.07a4.5 4.5 0 0 1 7.38-3.45l-.14.08-4.78 2.76a.8.8 0 0 0-.4.68v6.72Zm1.1-2.36 2.6-1.5 2.6 1.5v3l-2.6 1.5-2.6-1.5v-3Z"
            fill="#10A37F"
          />
        </svg>
      );
    case "claude":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24">
          <path
            d="M12 2.2 13.7 8.3l5-3.9-2.2 5.9 6.1-.8-5.1 3.7 5.1 3.7-6.1-.8 2.2 5.9-5-3.9L12 21.8l-1.7-6.1-5 3.9 2.2-5.9-6.1.8 5.1-3.7-5.1-3.7 6.1.8-2.2-5.9 5 3.9L12 2.2Z"
            fill="#D97757"
          />
        </svg>
      );
    case "perplexity":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="#20808D" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2.5v19" />
          <path d="M5.5 6.5 12 11l6.5-4.5" />
          <path d="M5.5 6.5v11L12 13l6.5 4.5v-11" />
          <path d="M4 12h16" />
        </svg>
      );
    default: {
      const favicon = !faviconFailed ? getAgentFaviconUrl(agent.urlTemplate) : null;
      if (favicon) {
        return <img alt="" onError={() => setFaviconFailed(true)} src={favicon} />;
      }
      return (
        <span className="search-agent-monogram" aria-hidden="true">
          {agent.label.slice(0, 1).toUpperCase()}
        </span>
      );
    }
  }
}
