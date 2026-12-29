import { useState, type FormEvent } from "react";
import { Check, ClipboardCopy, Globe, Pencil, Plus, Send, Sparkles, Trash2, X } from "lucide-react";
import {
  DEFAULT_AI_AGENTS,
  createAiAgentId,
  createCustomEngineId,
  searchProviders,
  type SearchProviderId
} from "../../../domain/tabState";
import { getPermissionsApi } from "../../../infrastructure/extensionApi";
import {
  hasGoogleSuggestPermission,
  requestGoogleSuggestPermission
} from "../../../infrastructure/searchSuggestions";
import { isSafeHttpUrl } from "../../../domain/widgetContract";
import type { SearchWidgetSettings, WidgetState } from "../../../domain/canvas";
import { RangeRow } from "../WidgetContextMenuControls";

type SearchWidgetContextMenuProps = {
  changeSearchWidgetSetting: <K extends keyof SearchWidgetSettings>(key: K, value: SearchWidgetSettings[K]) => void;
  searchWidget: WidgetState<SearchWidgetSettings>;
  setEnabled: (enabled: boolean) => void;
};

export function SearchWidgetContextMenu({
  changeSearchWidgetSetting,
  searchWidget,
  setEnabled
}: SearchWidgetContextMenuProps) {
  const [agentName, setAgentName] = useState("");
  const [agentUrl, setAgentUrl] = useState("");
  const [editingAgentId, setEditingAgentId] = useState<string | null>(null);
  const [editAgentName, setEditAgentName] = useState("");
  const [editAgentUrl, setEditAgentUrl] = useState("");
  const [agentError, setAgentError] = useState<string | null>(null);
  const [engineName, setEngineName] = useState("");
  const [engineUrl, setEngineUrl] = useState("");
  const [engineError, setEngineError] = useState<string | null>(null);
  const [autocompleteNote, setAutocompleteNote] = useState<string | null>(null);

  const searchMode = searchWidget.settings.searchMode === "ai" ? "ai" : "web";
  const customEngines = searchWidget.settings.customSearchEngines ?? [];
  const activeCustomEngineId = searchWidget.settings.activeCustomEngineId;
  const aiAgents = searchWidget.settings.aiAgents?.length ? searchWidget.settings.aiAgents : [...DEFAULT_AI_AGENTS];

  function addCustomEngine(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    const label = engineName.trim();
    const urlTemplate = engineUrl.trim();
    if (!label) {
      setEngineError("Enter a search engine name.");
      return;
    }
    const testUrl = urlTemplate.includes("{q}") ? urlTemplate.replaceAll("{q}", "test") : urlTemplate;
    if (!urlTemplate || !isSafeHttpUrl(testUrl)) {
      setEngineError("Enter a valid http(s) URL (use {q} for the query).");
      return;
    }
    const nextEngine = {
      id: createCustomEngineId(label, customEngines.map((e) => e.id)),
      label: label.slice(0, 40),
      urlTemplate
    };
    const nextEngines = [...customEngines, nextEngine];
    changeSearchWidgetSetting("customSearchEngines", nextEngines);
    changeSearchWidgetSetting("activeCustomEngineId", nextEngine.id);
    setEngineName("");
    setEngineUrl("");
    setEngineError(null);
  }

  function removeCustomEngine(engineId: string) {
    const nextEngines = customEngines.filter((engine) => engine.id !== engineId);
    changeSearchWidgetSetting("customSearchEngines", nextEngines);
    if (activeCustomEngineId === engineId) {
      changeSearchWidgetSetting("activeCustomEngineId", null);
    }
  }

  async function toggleAutocomplete(enabled: boolean) {
    setAutocompleteNote(null);
    if (!enabled) {
      changeSearchWidgetSetting("enableAutocomplete", false);
      return;
    }

    const alreadyAllowed = await hasGoogleSuggestPermission();
    if (alreadyAllowed) {
      changeSearchWidgetSetting("enableAutocomplete", true);
      return;
    }

    const granted = await requestGoogleSuggestPermission();
    if (granted) {
      changeSearchWidgetSetting("enableAutocomplete", true);
    } else {
      changeSearchWidgetSetting("enableAutocomplete", false);
      setAutocompleteNote("Permission denied for suggestqueries.google.com.");
    }
  }

  function getAgentOriginPattern(urlTemplate: string): string | null {
    try {
      const sample = urlTemplate.includes("{q}") ? urlTemplate.replaceAll("{q}", "test") : urlTemplate;
      return `${new URL(sample).origin}/*`;
    } catch {
      return null;
    }
  }

  async function requestOriginAccess(urlTemplate: string): Promise<boolean> {
    const perms = getPermissionsApi();
    if (!perms) return true;
    const pattern = getAgentOriginPattern(urlTemplate);
    if (!pattern) return false;
    try {
      if (await perms.contains({ origins: [pattern] })) return true;
      return await perms.request({ origins: [pattern] });
    } catch {
      return false;
    }
  }

  function addAiAgent(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    const label = agentName.trim();
    const urlTemplate = agentUrl.trim();
    if (!label) {
      setAgentError("Enter an AI agent name.");
      return;
    }
    const testUrl = urlTemplate.includes("{q}") ? urlTemplate.replaceAll("{q}", "test") : urlTemplate;
    if (!urlTemplate || !isSafeHttpUrl(testUrl)) {
      setAgentError("Enter a valid http(s) URL (use {q} for the query).");
      return;
    }
    const nextAgent = {
      id: createAiAgentId(label, aiAgents.map((a) => a.id)),
      label: label.slice(0, 40),
      urlTemplate
    };
    const nextAgents = [...aiAgents, nextAgent];
    changeSearchWidgetSetting("aiAgents", nextAgents);
    changeSearchWidgetSetting("activeAiAgentId", nextAgent.id);
    setAgentName("");
    setAgentUrl("");
    setAgentError(null);
  }

  function startEditAiAgent(agentId: string) {
    const target = aiAgents.find((agent) => agent.id === agentId);
    if (!target) return;
    setEditingAgentId(target.id);
    setEditAgentName(target.label);
    setEditAgentUrl(target.urlTemplate);
    setAgentError(null);
  }

  function cancelEditAiAgent() {
    setEditingAgentId(null);
    setEditAgentName("");
    setEditAgentUrl("");
    setAgentError(null);
  }

  function saveEditAiAgent(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (!editingAgentId) return;
    const label = editAgentName.trim();
    const urlTemplate = editAgentUrl.trim();
    if (!label) {
      setAgentError("Enter an AI agent name.");
      return;
    }
    const testUrl = urlTemplate.includes("{q}") ? urlTemplate.replaceAll("{q}", "test") : urlTemplate;
    if (!urlTemplate || !isSafeHttpUrl(testUrl)) {
      setAgentError("Enter a valid http(s) URL (use {q} for the query).");
      return;
    }
    const nextAgents = aiAgents.map((agent) => {
      if (agent.id !== editingAgentId) return agent;
      const originChanged = getAgentOriginPattern(agent.urlTemplate) !== getAgentOriginPattern(urlTemplate);
      return {
        ...agent,
        label: label.slice(0, 40),
        urlTemplate,
        ...(originChanged && agent.autoSubmit ? { autoSubmit: false } : {})
      };
    });
    changeSearchWidgetSetting("aiAgents", nextAgents);
    setEditingAgentId(null);
    setEditAgentName("");
    setEditAgentUrl("");
    setAgentError(null);
  }

  function toggleCopyPrompt(agentId: string) {
    const nextAgents = aiAgents.map((agent) =>
      agent.id === agentId ? { ...agent, copyToClipboard: !agent.copyToClipboard } : agent
    );
    changeSearchWidgetSetting("aiAgents", nextAgents);
  }

  async function toggleAutoSubmit(agentId: string) {
    const target = aiAgents.find((agent) => agent.id === agentId);
    if (!target) return;
    setAgentError(null);

    if (target.autoSubmit) {
      changeSearchWidgetSetting(
        "aiAgents",
        aiAgents.map((agent) => (agent.id === agentId ? { ...agent, autoSubmit: false } : agent))
      );
      return;
    }

    const granted = await requestOriginAccess(target.urlTemplate);
    if (!granted) {
      setAgentError(`Permission denied for ${target.label}.`);
      return;
    }
    changeSearchWidgetSetting(
      "aiAgents",
      aiAgents.map((agent) => (agent.id === agentId ? { ...agent, autoSubmit: true, copyToClipboard: true } : agent))
    );
  }

  function removeAiAgent(agentId: string) {
    if (aiAgents.length <= 1) {
      return;
    }
    const nextAgents = aiAgents.filter((agent) => agent.id !== agentId);
    changeSearchWidgetSetting("aiAgents", nextAgents);
    if (searchWidget.settings.activeAiAgentId === agentId) {
      changeSearchWidgetSetting("activeAiAgentId", nextAgents[0].id);
    }
  }

  return (
    <>
      <header className="widget-context-header">
        <span>Widget</span>
        <strong>Search</strong>
      </header>
      <label className="context-toggle-row">
        <span>Enabled</span>
        <input checked={searchWidget.enabled} onChange={(event) => setEnabled(event.target.checked)} type="checkbox" />
      </label>

      <div className="search-context-mode">
        <span>Default mode</span>
        <div className="search-mode-segmented" role="group" aria-label="Search mode">
          <button
            aria-pressed={searchMode === "web"}
            className={searchMode === "web" ? "active" : ""}
            onClick={() => changeSearchWidgetSetting("searchMode", "web")}
            type="button"
          >
            <Globe size={13} aria-hidden="true" />
            <span>Search</span>
          </button>
          <button
            aria-pressed={searchMode === "ai"}
            className={searchMode === "ai" ? "active" : ""}
            onClick={() => changeSearchWidgetSetting("searchMode", "ai")}
            type="button"
          >
            <Sparkles size={13} aria-hidden="true" />
            <span>AI</span>
          </button>
        </div>
      </div>

      <label>
        <span>Search engine</span>
        <select
          value={
            activeCustomEngineId && customEngines.some((e) => e.id === activeCustomEngineId)
              ? `custom:${activeCustomEngineId}`
              : `builtin:${searchWidget.settings.searchProvider}`
          }
          onChange={(event) => {
            const value = event.target.value;
            if (value.startsWith("custom:")) {
              changeSearchWidgetSetting("activeCustomEngineId", value.slice("custom:".length));
            } else if (value.startsWith("builtin:")) {
              changeSearchWidgetSetting("searchProvider", value.slice("builtin:".length) as SearchProviderId);
              changeSearchWidgetSetting("activeCustomEngineId", null);
            }
          }}
        >
          <optgroup label="Built-in">
            {Object.entries(searchProviders).map(([id, provider]) => (
              <option key={id} value={`builtin:${id}`}>
                {provider.label}
              </option>
            ))}
          </optgroup>
          {customEngines.length > 0 ? (
            <optgroup label="Custom">
              {customEngines.map((engine) => (
                <option key={engine.id} value={`custom:${engine.id}`}>
                  {engine.label}
                </option>
              ))}
            </optgroup>
          ) : null}
        </select>
      </label>

      <label className="context-toggle-row">
        <span>Predictive autocomplete (Google)</span>
        <input
          checked={Boolean(searchWidget.settings.enableAutocomplete)}
          onChange={(event) => void toggleAutocomplete(event.target.checked)}
          type="checkbox"
        />
      </label>
      {autocompleteNote ? <p className="search-ai-error">{autocompleteNote}</p> : null}

      <div className="search-ai-manager">
        <span className="search-ai-manager-title">Custom search engines</span>
        {customEngines.length > 0 ? (
          <ul className="search-ai-agent-list">
            {customEngines.map((engine) => (
              <li key={engine.id}>
                <div className="search-ai-agent-meta">
                  <strong>{engine.label}</strong>
                  <small>{engine.urlTemplate}</small>
                </div>
                <button
                  aria-label={`Remove ${engine.label}`}
                  className="search-ai-remove-btn"
                  onClick={() => removeCustomEngine(engine.id)}
                  title={`Remove ${engine.label}`}
                  type="button"
                >
                  <Trash2 size={13} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        <form className="search-ai-add-form" onSubmit={addCustomEngine}>
          <input
            aria-label="Custom search engine name"
            onChange={(event) => setEngineName(event.target.value)}
            placeholder="Name (e.g. Brave Search)"
            value={engineName}
          />
          <input
            aria-label="Custom search engine URL template"
            onChange={(event) => setEngineUrl(event.target.value)}
            placeholder="https://search.brave.com/search?q={q}"
            value={engineUrl}
          />
          {engineError ? <p className="search-ai-error">{engineError}</p> : null}
          <button className="search-ai-add-btn" type="submit">
            <Plus size={13} aria-hidden="true" />
            <span>Add search engine</span>
          </button>
        </form>
      </div>

      <label>
        <span>Default AI agent</span>
        <select
          value={searchWidget.settings.activeAiAgentId}
          onChange={(event) => changeSearchWidgetSetting("activeAiAgentId", event.target.value)}
        >
          {aiAgents.map((agent) => (
            <option key={agent.id} value={agent.id}>
              {agent.label}
            </option>
          ))}
        </select>
      </label>

      <div className="search-ai-manager">
        <span className="search-ai-manager-title">AI agents</span>
        <ul className="search-ai-agent-list">
          {aiAgents.map((agent) => {
            const isEditing = editingAgentId === agent.id;
            return (
              <li className="search-ai-agent-item" key={agent.id}>
                {isEditing ? (
                  <form className="search-ai-edit-form" onSubmit={saveEditAiAgent}>
                    <input
                      aria-label={`Edit name for ${agent.label}`}
                      onChange={(event) => setEditAgentName(event.target.value)}
                      placeholder="Name"
                      value={editAgentName}
                    />
                    <input
                      aria-label={`Edit URL template for ${agent.label}`}
                      onChange={(event) => setEditAgentUrl(event.target.value)}
                      placeholder="https://site.com/?q={q}"
                      value={editAgentUrl}
                    />
                    <div className="search-ai-edit-actions">
                      <button className="search-ai-chip" onClick={cancelEditAiAgent} type="button">
                        <X size={11} aria-hidden="true" />
                        <span>Cancel</span>
                      </button>
                      <button className="search-ai-chip active" type="submit">
                        <Check size={11} aria-hidden="true" />
                        <span>Save</span>
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <div className="search-ai-agent-top">
                      <div className="search-ai-agent-meta">
                        <strong>{agent.label}</strong>
                        <small>{agent.urlTemplate}</small>
                      </div>
                      <div className="search-ai-agent-actions">
                        <button
                          aria-label={`Edit ${agent.label}`}
                          className="search-ai-copy-btn"
                          onClick={() => startEditAiAgent(agent.id)}
                          title={`Edit ${agent.label}`}
                          type="button"
                        >
                          <Pencil size={12} aria-hidden="true" />
                        </button>
                        <button
                          aria-label={`Remove ${agent.label}`}
                          className="search-ai-remove-btn"
                          disabled={aiAgents.length <= 1}
                          onClick={() => removeAiAgent(agent.id)}
                          title={aiAgents.length <= 1 ? "At least one AI agent is required" : `Remove ${agent.label}`}
                          type="button"
                        >
                          <Trash2 size={13} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                    <div className="search-ai-agent-chips">
                      <button
                        aria-label={`${agent.copyToClipboard ? "Disable" : "Enable"} copy prompt for ${agent.label}`}
                        aria-pressed={Boolean(agent.copyToClipboard)}
                        className={`search-ai-chip${agent.copyToClipboard ? " active" : ""}`}
                        onClick={() => toggleCopyPrompt(agent.id)}
                        title="Copy prompt to clipboard before opening"
                        type="button"
                      >
                        <ClipboardCopy size={11} aria-hidden="true" />
                        <span>{agent.copyToClipboard ? "Copy: On" : "Copy"}</span>
                      </button>
                      <button
                        aria-label={`${agent.autoSubmit ? "Disable" : "Enable"} auto-paste and submit for ${agent.label}`}
                        aria-pressed={Boolean(agent.autoSubmit)}
                        className={`search-ai-chip${agent.autoSubmit ? " active is-auto" : ""}`}
                        onClick={() => void toggleAutoSubmit(agent.id)}
                        title="Open clean URL, paste prompt, and click Send automatically (requests site permission)"
                        type="button"
                      >
                        <Send size={11} aria-hidden="true" />
                        <span>{agent.autoSubmit ? "Auto-submit: On" : "Auto-submit"}</span>
                      </button>
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>

        <form className="search-ai-add-form" onSubmit={addAiAgent}>
          <input
            aria-label="AI agent name"
            onChange={(event) => setAgentName(event.target.value)}
            placeholder="Name (e.g. Copilot)"
            value={agentName}
          />
          <input
            aria-label="AI agent URL template"
            onChange={(event) => setAgentUrl(event.target.value)}
            placeholder="https://site.com/?q={q}"
            value={agentUrl}
          />
          {agentError ? <p className="search-ai-error">{agentError}</p> : null}
          <button className="search-ai-add-btn" type="submit">
            <Plus size={13} aria-hidden="true" />
            <span>Add AI agent</span>
          </button>
        </form>
      </div>

      <label className="context-toggle-row">
        <span>Search categories</span>
        <input
          checked={searchWidget.settings.showProviderTabs}
          onChange={(event) => changeSearchWidgetSetting("showProviderTabs", event.target.checked)}
          type="checkbox"
        />
      </label>
      <label className="context-toggle-row">
        <span>Search mark</span>
        <input
          checked={searchWidget.settings.showSearchMark}
          onChange={(event) => changeSearchWidgetSetting("showSearchMark", event.target.checked)}
          type="checkbox"
        />
      </label>
      <label className="context-color-row">
        <span>Background colour</span>
        <input
          aria-label="Search background colour"
          type="color"
          value={
            searchWidget.settings.visual.showBackground &&
            /^#[0-9a-f]{6}$/i.test(searchWidget.settings.visual.backgroundColor)
              ? searchWidget.settings.visual.backgroundColor
              : "#ffffff"
          }
          onChange={(event) =>
            changeSearchWidgetSetting("visual", {
              ...searchWidget.settings.visual,
              backgroundColor: event.target.value,
              showBackground: true
            })
          }
        />
      </label>
      <RangeRow
        label="Translucence"
        max={100}
        min={0}
        onChange={(value) => changeSearchWidgetSetting("opacity", value)}
        suffix="%"
        value={searchWidget.settings.opacity}
      />
      <RangeRow
        label="Roundness"
        max={100}
        min={0}
        onChange={(value) => changeSearchWidgetSetting("radius", value)}
        suffix="%"
        value={searchWidget.settings.radius}
      />
    </>
  );
}
