import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  Blocks,
  Download,
  ExternalLink,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
  X
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { CanvasGrid } from "../../domain/canvas";
import type { InstalledWidgetRecord, TabState } from "../../domain/tabState";
import type { WidgetManifest } from "../../domain/widgetContract";
import {
  createRepoIdFromUrl,
  defaultOfficialWidgetRepo,
  isNewerVersion,
  mergeRepoCatalogs,
  type MergedCatalogEntry
} from "../../domain/widgetRepo";
import {
  fetchRepoIndex,
  fetchWidgetManifest,
  readCachedRepoIndexes,
  refreshAllRepoIndexes,
  writeCachedRepoIndexes,
  type RepoCatalogCache
} from "../../infrastructure/widgetRepoClient";
import { useTabStore } from "../../stores/useTabStore";
import { useDialogFocus } from "../modals/useDialogFocus";

type StoreTab = "discover" | "installed" | "repos";

type PendingInstall = {
  entry: MergedCatalogEntry;
  manifest: WidgetManifest;
};

type WidgetStoreDrawerProps = {
  canvasMetrics: CanvasGrid;
  close: () => void;
  onInstallWidget: (manifest: WidgetManifest, repoId: string, grid: CanvasGrid) => void;
  onResetWidget: (widgetId: string, grid: CanvasGrid) => void;
  onSetWidgetEnabled: (widgetId: string, enabled: boolean, grid?: CanvasGrid) => void;
  onUninstallWidget: (widgetId: string) => void;
  tabState: TabState;
};

const CATEGORY_FILTERS = ["all", "time", "weather", "news", "productivity", "utilities", "other"] as const;

export function WidgetStoreDrawer({
  canvasMetrics,
  close,
  onInstallWidget,
  onResetWidget,
  onSetWidgetEnabled,
  onUninstallWidget,
  tabState
}: WidgetStoreDrawerProps) {
  const drawerRef = useRef<HTMLElement | null>(null);
  useDialogFocus(drawerRef);

  const addWidgetRepo = useTabStore((state) => state.addWidgetRepo);
  const removeWidgetRepo = useTabStore((state) => state.removeWidgetRepo);
  const setWidgetRepoEnabled = useTabStore((state) => state.setWidgetRepoEnabled);
  const updateWidgetRepoStatus = useTabStore((state) => state.updateWidgetRepoStatus);

  const [activeTab, setActiveTab] = useState<StoreTab>("discover");
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [repoCache, setRepoCache] = useState<RepoCatalogCache>({});
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busyWidgetId, setBusyWidgetId] = useState<string | null>(null);
  const [pendingInstall, setPendingInstall] = useState<PendingInstall | null>(null);
  const [newRepoUrl, setNewRepoUrl] = useState("");
  const [isAddingRepo, setIsAddingRepo] = useState(false);

  const refreshCatalogs = useCallback(async () => {
    setIsRefreshing(true);
    setErrorMessage(null);
    try {
      const { cache, outcomes } = await refreshAllRepoIndexes(tabState.widgetRepos);
      setRepoCache(cache);

      const failed: string[] = [];
      for (const outcome of outcomes) {
        if (outcome.ok) {
          updateWidgetRepoStatus(outcome.repoId, {
            name: outcome.index.name,
            ...(outcome.index.description ? { description: outcome.index.description } : {}),
            ...(outcome.index.homepage ? { homepage: outcome.index.homepage } : {}),
            lastFetchedAt: outcome.fetchedAt,
            lastError: null
          });
        } else {
          updateWidgetRepoStatus(outcome.repoId, { lastError: outcome.error });
          failed.push(outcome.error);
        }
      }

      if (failed.length > 0 && failed.length === outcomes.length) {
        setErrorMessage(`Could not refresh repositories: ${failed[0]}`);
      } else if (failed.length > 0) {
        setStatusMessage(`Refreshed with ${failed.length} repository warning${failed.length === 1 ? "" : "s"}.`);
      } else {
        setStatusMessage(null);
      }
    } finally {
      setIsRefreshing(false);
    }
  }, [tabState.widgetRepos, updateWidgetRepoStatus]);

  useEffect(() => {
    if (!pendingInstall) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setPendingInstall(null);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [pendingInstall]);

  useEffect(() => {
    let cancelled = false;
    void readCachedRepoIndexes().then((cached) => {
      if (!cancelled) {
        setRepoCache(cached);
      }
      if (!cancelled) {
        void refreshCatalogs();
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const mergedCatalog = useMemo(
    () => mergeRepoCatalogs(tabState.widgetRepos, repoCache),
    [repoCache, tabState.widgetRepos]
  );

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mergedCatalog.filter((entry) => {
      if (categoryFilter !== "all" && entry.category !== categoryFilter) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        (entry.name ?? "").toLowerCase().includes(q) ||
        (entry.description ?? "").toLowerCase().includes(q) ||
        (entry.author ?? "").toLowerCase().includes(q) ||
        (Array.isArray(entry.tags) ? entry.tags : []).some(
          (tag) => typeof tag === "string" && tag.toLowerCase().includes(q)
        )
      );
    });
  }, [categoryFilter, mergedCatalog, searchQuery]);

  const installedList = useMemo<InstalledWidgetRecord[]>(
    () =>
      Object.values(tabState.installedWidgets).sort((a, b) => {
        const aCore = a.id === "search" || a.id === "shortcutGrid";
        const bCore = b.id === "search" || b.id === "shortcutGrid";
        if (aCore !== bCore) return aCore ? -1 : 1;
        return (a.manifest?.name ?? a.id).localeCompare(b.manifest?.name ?? b.id);
      }),
    [tabState.installedWidgets]
  );

  async function handleStartInstall(entry: MergedCatalogEntry) {
    setBusyWidgetId(entry.id);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const result = await fetchWidgetManifest(entry.manifestUrl);
      if (!result.ok) {
        setErrorMessage(`Could not install ${entry.name}: ${result.error}`);
        return;
      }

      const needsConsent =
        result.manifest.runtime === "iframe" ||
        Boolean(result.manifest.permissions.networkOrigins?.length) ||
        Boolean(result.manifest.permissions.userDefinedOrigins);

      if (needsConsent) {
        setPendingInstall({ entry, manifest: result.manifest });
        return;
      }

      onInstallWidget(result.manifest, entry.repoId, canvasMetrics);
      setStatusMessage(`${result.manifest.name} installed.`);
    } finally {
      setBusyWidgetId(null);
    }
  }

  function confirmPendingInstall() {
    if (!pendingInstall) {
      return;
    }

    onInstallWidget(pendingInstall.manifest, pendingInstall.entry.repoId, canvasMetrics);
    setStatusMessage(`${pendingInstall.manifest.name} installed.`);
    setPendingInstall(null);
  }

  async function handleAddRepo(event: FormEvent) {
    event.preventDefault();
    const raw = newRepoUrl.trim();
    if (!raw) {
      return;
    }

    setIsAddingRepo(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const result = await fetchRepoIndex(raw);
      if (!result.ok) {
        setErrorMessage(result.error);
        return;
      }

      if (tabState.widgetRepos.some((repo) => repo.url === result.url)) {
        setStatusMessage("That repository is already added.");
        return;
      }

      const repoId = tabState.widgetRepos.some((repo) => repo.id === result.index.id)
        ? createRepoIdFromUrl(result.url)
        : result.index.id;

      addWidgetRepo({
        id: repoId,
        url: result.url,
        name: result.index.name,
        ...(result.index.description ? { description: result.index.description } : {}),
        ...(result.index.homepage ? { homepage: result.index.homepage } : {}),
        enabled: true,
        isDefault: false,
        lastFetchedAt: new Date().toISOString(),
        lastError: null
      });

      const nextCache = { ...repoCache, [repoId]: result.index };
      setRepoCache(nextCache);
      await writeCachedRepoIndexes(nextCache).catch(() => {});
      setNewRepoUrl("");
      setStatusMessage(
        `Added "${result.index.name}" with ${result.index.widgets.length} widget${result.index.widgets.length === 1 ? "" : "s"}.`
      );
    } finally {
      setIsAddingRepo(false);
    }
  }

  return (
    <motion.div
      animate={{ opacity: 1 }}
      className="settings-drawer-backdrop"
      exit={{ opacity: 0 }}
      initial={{ opacity: 0 }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          close();
        }
      }}
      role="presentation"
      transition={{ duration: 0.18, ease: "easeOut" }}
    >
      <motion.aside
        animate={{ opacity: 1, x: 0 }}
        aria-labelledby="widget-store-title"
        aria-modal="true"
        className="widget-store-drawer"
        exit={{ opacity: 0, x: 28 }}
        initial={{ opacity: 0, x: 36 }}
        ref={drawerRef}
        role="dialog"
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      >
        <header className="settings-drawer-header">
          <div>
            <span className="settings-drawer-kicker">SnapTab</span>
            <h1 id="widget-store-title">Widget Store</h1>
          </div>
          <button aria-label="Close widget store" className="drawer-close" onClick={close} type="button">
            <X size={18} strokeWidth={2.4} aria-hidden="true" />
          </button>
        </header>

        <nav aria-label="Widget store tabs" className="store-tabs">
          <button
            className={activeTab === "discover" ? "active" : ""}
            onClick={() => setActiveTab("discover")}
            type="button"
          >
            Discover
          </button>
          <button
            className={activeTab === "installed" ? "active" : ""}
            onClick={() => setActiveTab("installed")}
            type="button"
          >
            Installed
          </button>
          <button
            className={activeTab === "repos" ? "active" : ""}
            onClick={() => setActiveTab("repos")}
            type="button"
          >
            Repos ({tabState.widgetRepos.length})
          </button>
        </nav>

        <div className="store-body">
          {errorMessage ? (
            <div className="store-banner error" role="alert">
              {errorMessage}
            </div>
          ) : null}
          {statusMessage ? <div className="store-banner">{statusMessage}</div> : null}

          {activeTab === "discover" ? (
            <>
              <div className="store-search-row">
                <input
                  aria-label="Search widgets"
                  className="store-search-input"
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search widgets..."
                  type="search"
                  value={searchQuery}
                />
                <button
                  aria-label="Refresh repositories"
                  className="store-refresh-button"
                  disabled={isRefreshing}
                  onClick={() => void refreshCatalogs()}
                  type="button"
                >
                  <RefreshCw className={isRefreshing ? "spin" : ""} size={15} aria-hidden="true" />
                </button>
              </div>

              <div className="store-category-row" role="group" aria-label="Filter by category">
                {CATEGORY_FILTERS.map((cat) => (
                  <button
                    className={`store-chip${categoryFilter === cat ? " active" : ""}`}
                    key={cat}
                    onClick={() => setCategoryFilter(cat)}
                    type="button"
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {filteredCatalog.length === 0 ? (
                <div className="store-empty">
                  {isRefreshing
                    ? "Fetching widget catalogs..."
                    : "No widgets found. Refresh repositories or add a GitHub widget repo URL in the Repos tab."}
                </div>
              ) : (
                <div className="store-card-list">
                  {filteredCatalog.map((entry) => {
                    const existing = tabState.installedWidgets[entry.id];
                    const isInstalled = Boolean(existing?.installed && !existing?.pendingSync);
                    const isDifferentRepo = Boolean(isInstalled && existing?.repoId && existing.repoId !== entry.repoId);
                    const hasUpdate = Boolean(
                      existing?.manifest && isNewerVersion(entry.version, existing.manifest.version)
                    );
                    const isSoftUninstalled = Boolean(existing && !existing.installed);

                    return (
                      <article className="store-widget-card" key={`${entry.repoId}:${entry.id}`}>
                        <div className="store-widget-head">
                          <div className="store-widget-icon" aria-hidden="true">
                            {entry.iconUrl ? <img alt="" src={entry.iconUrl} /> : <Blocks size={18} />}
                          </div>
                          <div className="store-widget-meta">
                            <div className="store-widget-title-row">
                              <strong>{entry.name}</strong>
                              {entry.isOfficial ? <span className="store-badge official">Official</span> : null}
                              <span className="store-badge">
                                {entry.runtime === "iframe" ? "Web App" : "Declarative"}
                              </span>
                            </div>
                            <span className="store-widget-sub">
                              v{entry.version} · {entry.author} · {entry.repoName}
                            </span>
                          </div>
                        </div>

                        {entry.description ? <p className="store-widget-desc">{entry.description}</p> : null}

                        <div className="store-widget-actions">
                          {isInstalled && (hasUpdate || isDifferentRepo) ? (
                            <button
                              className="store-action-btn primary"
                              disabled={busyWidgetId === entry.id}
                              onClick={() => void handleStartInstall(entry)}
                              type="button"
                            >
                              <Download size={13} aria-hidden="true" />
                              <span>{hasUpdate ? `Update to v${entry.version}` : `Switch to ${entry.repoName}`}</span>
                            </button>
                          ) : null}
                          {isInstalled ? (
                            <button
                              className="store-action-btn danger"
                              onClick={() => onUninstallWidget(entry.id)}
                              type="button"
                            >
                              <Trash2 size={13} aria-hidden="true" />
                              <span>Uninstall</span>
                            </button>
                          ) : (
                            <button
                              className="store-action-btn primary"
                              disabled={busyWidgetId === entry.id}
                              onClick={() => void handleStartInstall(entry)}
                              type="button"
                            >
                              <Download size={13} aria-hidden="true" />
                              <span>
                                {busyWidgetId === entry.id
                                  ? "Installing..."
                                  : isSoftUninstalled
                                    ? "Reinstall"
                                    : existing?.pendingSync
                                      ? "Sync & Restore"
                                      : "Install"}
                              </span>
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          ) : null}

          {activeTab === "installed" ? (
            <div className="store-card-list">
              {installedList.map((record) => {
                const isCore = record.id === "search" || record.id === "shortcutGrid";
                const widgetInstance = tabState.canvas.widgets[record.id];
                const name = record.manifest?.name ?? record.id;

                return (
                  <article className="store-widget-card" key={record.id}>
                    <div className="store-widget-head">
                      <div className="store-widget-meta">
                        <div className="store-widget-title-row">
                          <strong>{name}</strong>
                          {isCore ? <span className="store-badge official">Core</span> : null}
                          {!record.installed ? <span className="store-badge">Removed (Data Saved)</span> : null}
                          {record.pendingSync ? <span className="store-badge">Needs Sync</span> : null}
                        </div>
                        <span className="store-widget-sub">
                          {record.manifest ? `v${record.manifest.version} · ${record.manifest.author}` : "Preserved v2 widget"}
                        </span>
                      </div>
                      {widgetInstance && record.installed ? (
                        <input
                          aria-label={`Enable ${name}`}
                          checked={widgetInstance.enabled}
                          onChange={(event) => onSetWidgetEnabled(record.id, event.target.checked, canvasMetrics)}
                          type="checkbox"
                        />
                      ) : null}
                    </div>

                    {!isCore ? (
                      <div className="store-widget-actions">
                        {!record.installed && record.manifest ? (
                          <button
                            className="store-action-btn primary"
                            onClick={() =>
                              onInstallWidget(record.manifest!, record.repoId ?? defaultOfficialWidgetRepo.id, canvasMetrics)
                            }
                            type="button"
                          >
                            <Download size={13} aria-hidden="true" />
                            <span>Reinstall</span>
                          </button>
                        ) : null}
                        {record.manifest ? (
                          <button
                            className="store-action-btn"
                            onClick={() => {
                              if (window.confirm(`Reset settings and delete cached data for ${name}?`)) {
                                onResetWidget(record.id, canvasMetrics);
                              }
                            }}
                            type="button"
                          >
                            <RotateCcw size={13} aria-hidden="true" />
                            <span>Reset Data</span>
                          </button>
                        ) : null}
                        {record.installed ? (
                          <button
                            className="store-action-btn danger"
                            onClick={() => onUninstallWidget(record.id)}
                            type="button"
                          >
                            <Trash2 size={13} aria-hidden="true" />
                            <span>Uninstall</span>
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          ) : null}

          {activeTab === "repos" ? (
            <>
              <form className="store-repo-form" onSubmit={(event) => void handleAddRepo(event)}>
                <label htmlFor="add-widget-repo-url">
                  <span>Add Repository URL</span>
                  <input
                    id="add-widget-repo-url"
                    onChange={(event) => setNewRepoUrl(event.target.value)}
                    placeholder="https://github.com/user/my-snaptab-widgets"
                    required
                    type="url"
                    value={newRepoUrl}
                  />
                </label>
                <div className="store-widget-actions">
                  <button className="store-action-btn primary" disabled={isAddingRepo} type="submit">
                    <Plus size={13} aria-hidden="true" />
                    <span>{isAddingRepo ? "Validating..." : "Add Repo"}</span>
                  </button>
                </div>
              </form>

              <div className="store-card-list">
                {tabState.widgetRepos.map((repo) => (
                  <article className="store-widget-card" key={repo.id}>
                    <div className="store-widget-head">
                      <div className="store-widget-meta">
                        <div className="store-widget-title-row">
                          <strong>{repo.name}</strong>
                          {repo.isDefault ? <span className="store-badge official">Official</span> : null}
                        </div>
                        <span className="store-repo-url">{repo.url}</span>
                        {repo.lastError ? <span className="store-widget-sub tone-danger">{repo.lastError}</span> : null}
                      </div>
                      <input
                        aria-label={`Enable ${repo.name}`}
                        checked={repo.enabled}
                        onChange={(event) => setWidgetRepoEnabled(repo.id, event.target.checked)}
                        type="checkbox"
                      />
                    </div>
                    <div className="store-widget-actions">
                      {repo.homepage ? (
                        <a
                          className="store-action-btn"
                          href={repo.homepage}
                          rel="noopener noreferrer"
                          target="_blank"
                          style={{ textDecoration: "none" }}
                        >
                          <ExternalLink size={13} aria-hidden="true" />
                          <span>Repo</span>
                        </a>
                      ) : null}
                      {!repo.isDefault ? (
                        <button
                          className="store-action-btn danger"
                          onClick={() => removeWidgetRepo(repo.id)}
                          type="button"
                        >
                          <Trash2 size={13} aria-hidden="true" />
                          <span>Remove</span>
                        </button>
                      ) : null}
                    </div>
                  </article>
                ))}
              </div>
            </>
          ) : null}
        </div>
      </motion.aside>

      <AnimatePresence>
        {pendingInstall ? (
          <motion.div
            animate={{ opacity: 1 }}
            className="store-confirm-backdrop"
            exit={{ opacity: 0 }}
            initial={{ opacity: 0 }}
            key="store-confirm-backdrop"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                setPendingInstall(null);
              }
            }}
            role="presentation"
            transition={{ duration: 0.16, ease: "easeOut" }}
          >
            <motion.section
              animate={{ opacity: 1, scale: 1, y: 0 }}
              aria-labelledby="store-confirm-title"
              aria-modal="true"
              className="store-confirm-modal"
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              initial={{ opacity: 0, scale: 0.92, y: 16 }}
              onMouseDown={(event) => event.stopPropagation()}
              role="alertdialog"
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
              <header className="store-confirm-head">
                <div className="store-widget-icon store-confirm-icon" aria-hidden="true">
                  {pendingInstall.entry.iconUrl ? (
                    <img alt="" src={pendingInstall.entry.iconUrl} />
                  ) : (
                    <ShieldAlert size={20} />
                  )}
                </div>
                <div className="store-widget-meta">
                  <div className="store-widget-title-row">
                    <h2 id="store-confirm-title">Install {pendingInstall.manifest.name}</h2>
                    {pendingInstall.entry.isOfficial ? (
                      <span className="store-badge official">Official</span>
                    ) : null}
                  </div>
                  <span className="store-widget-sub">
                    v{pendingInstall.manifest.version} · {pendingInstall.manifest.author} · {pendingInstall.entry.repoName}
                  </span>
                </div>
              </header>

              {pendingInstall.manifest.description ? (
                <p className="store-widget-desc">{pendingInstall.manifest.description}</p>
              ) : null}

              <div className="store-confirm-details">
                <div className="store-confirm-row">
                  <Sparkles size={13} aria-hidden="true" />
                  <span>
                    Runtime:{" "}
                    <strong>
                      {pendingInstall.manifest.runtime === "iframe" ? "Sandboxed Web App" : "Declarative"}
                    </strong>
                  </span>
                </div>

                {pendingInstall.manifest.permissions.networkOrigins?.length ? (
                  <div className="store-confirm-group">
                    <span>Network access requested:</span>
                    <div className="store-confirm-chips">
                      {pendingInstall.manifest.permissions.networkOrigins.map((origin) => (
                        <code key={origin}>{origin.replace(/^https?:\/\//, "")}</code>
                      ))}
                    </div>
                  </div>
                ) : null}

                {pendingInstall.manifest.permissions.userDefinedOrigins ? (
                  <div className="store-confirm-row">
                    <span>Can fetch URLs you explicitly add in widget settings.</span>
                  </div>
                ) : null}

                {pendingInstall.manifest.runtime === "iframe" && pendingInstall.manifest.entry?.url ? (
                  <div className="store-confirm-group">
                    <span>Loads sandboxed page:</span>
                    <span className="store-repo-url">{pendingInstall.manifest.entry.url}</span>
                  </div>
                ) : null}
              </div>

              <div className="store-confirm-actions">
                <button className="store-action-btn" onClick={() => setPendingInstall(null)} type="button">
                  Cancel
                </button>
                <button
                  autoFocus
                  className="store-action-btn primary"
                  onClick={confirmPendingInstall}
                  type="button"
                >
                  <Download size={13} aria-hidden="true" />
                  <span>Confirm & Install</span>
                </button>
              </div>
            </motion.section>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </motion.div>
  );
}
