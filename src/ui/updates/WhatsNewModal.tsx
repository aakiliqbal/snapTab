import { useEffect, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Heart,
  Info,
  RefreshCw,
  Rocket,
  Sparkles,
  Wrench,
  X,
  Zap
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import {
  CHROME_WEB_STORE_URL,
  GITHUB_RELEASES_URL,
  isVersionNewer,
  reloadExtensionToUpdate,
  requestStoreUpdateCheck,
  type ChangelogCategory,
  type InstalledExtensionInfo,
  type ReleaseSummary
} from "../../infrastructure/updateChecker";
import { useDialogFocus } from "../modals/useDialogFocus";

const GITHUB_SPONSORS_URL = "https://github.com/sponsors/aakiliqbal";
const GITHUB_AVATAR_URL = "https://github.com/aakiliqbal.png?size=64";

type WhatsNewModalProps = {
  close: () => void;
  installedInfo: InstalledExtensionInfo;
  isChecking: boolean;
  onCheckUpdates: () => Promise<void>;
  readyToReloadVersion: string | null;
  releases: ReleaseSummary[];
};

const CATEGORY_META: Record<ChangelogCategory, { label: string; icon: typeof Sparkles; tone: string }> = {
  added: { label: "New", icon: Sparkles, tone: "added" },
  improved: { label: "Improved", icon: Zap, tone: "improved" },
  fixed: { label: "Fixed", icon: Wrench, tone: "fixed" },
  other: { label: "Notes", icon: Info, tone: "other" }
};

function formatDate(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(date);
}

export function WhatsNewModal({
  close,
  installedInfo,
  isChecking,
  onCheckUpdates,
  readyToReloadVersion,
  releases
}: WhatsNewModalProps) {
  const modalRef = useRef<HTMLElement | null>(null);
  useDialogFocus(modalRef);

  const [selectedTag, setSelectedTag] = useState<string>(releases[0]?.tag ?? "");
  const [checkMessage, setCheckMessage] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [showSteps, setShowSteps] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);

  const UPI_ID = "aakiliqbal6452@ybl";

  useEffect(() => {
    if (!selectedTag && releases[0]?.tag) {
      setSelectedTag(releases[0].tag);
    }
  }, [releases, selectedTag]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (supportOpen) {
          event.stopPropagation();
          setSupportOpen(false);
          return;
        }
        close();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [close, supportOpen]);

  const latestRelease = releases[0] ?? null;
  const activeRelease = releases.find((r) => r.tag === selectedTag) ?? latestRelease;
  const hasNewerRelease = Boolean(
    latestRelease && isVersionNewer(latestRelease.version, installedInfo.version)
  );

  async function handleManualCheck() {
    setCheckMessage(null);
    await onCheckUpdates();

    if (installedInfo.isWebStoreInstall) {
      const outcome = await requestStoreUpdateCheck();
      if (outcome.status === "update_available") {
        setCheckMessage(`Update v${outcome.version ?? "new"} found — downloading in the background!`);
      } else if (outcome.status === "throttled") {
        setCheckMessage("Chrome limited update checks right now. Use the safe steps below to check instantly.");
        setShowSteps(true);
      } else if (outcome.status === "no_update" && hasNewerRelease) {
        setCheckMessage("Chrome Web Store rollout may still be propagating. Try the safe steps below.");
        setShowSteps(true);
      } else if (outcome.status === "no_update") {
        setCheckMessage("You're on the latest Chrome Web Store build.");
      }
    } else if (hasNewerRelease) {
      setCheckMessage(`v${latestRelease?.version} is available on GitHub Releases.`);
    } else {
      setCheckMessage("You're up to date with the latest release.");
    }
  }

  async function copyExtensionsUrl() {
    try {
      await navigator.clipboard.writeText("chrome://extensions");
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      setCopiedUrl(false);
    }
  }

  async function copyUpiId() {
    try {
      await navigator.clipboard.writeText(UPI_ID);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 1800);
    } catch {
      setCopiedUpi(false);
    }
  }

  const grouped = (["added", "improved", "fixed", "other"] as ChangelogCategory[])
    .map((category) => ({
      category,
      items: activeRelease?.entries.filter((e) => e.category === category) ?? []
    }))
    .filter((group) => group.items.length > 0);

  return (
    <motion.div
      animate={{ opacity: 1 }}
      className="wn-backdrop"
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
      <motion.section
        animate={{ opacity: 1, scale: 1, y: 0 }}
        aria-labelledby="wn-modal-title"
        aria-modal="true"
        className="wn-modal"
        exit={{ opacity: 0, scale: 0.95, y: 14 }}
        initial={{ opacity: 0, scale: 0.92, y: 20 }}
        onMouseDown={(event) => event.stopPropagation()}
        ref={modalRef}
        role="dialog"
        transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
      >
        {/* Hero header */}
        <header className="wn-hero">
          <div className="wn-hero-sheen" aria-hidden="true" />
          <div className="wn-hero-top">
            <div className="wn-hero-badges">
              <span className="wn-version-pill">
                <Sparkles size={12} aria-hidden="true" />
                {installedInfo.isExtension ? `v${installedInfo.version}` : "Dev"}
              </span>
              <span className="wn-source-pill">
                {installedInfo.isWebStoreInstall ? "Chrome Web Store" : installedInfo.isExtension ? "GitHub Build" : "Preview"}
              </span>
            </div>
            <button aria-label="Close What's New" className="drawer-close" onClick={close} type="button">
              <X size={18} strokeWidth={2.4} aria-hidden="true" />
            </button>
          </div>
          <h1 id="wn-modal-title">What's New in SnapTab</h1>
          <p className="wn-hero-sub">
            {activeRelease
              ? `${activeRelease.name}${formatDate(activeRelease.publishedAt) ? ` · ${formatDate(activeRelease.publishedAt)}` : ""}`
              : "Latest features, widgets, and updates."}
          </p>
        </header>

        {/* Live Update Status Bar */}
        <div className={`wn-update-bar${readyToReloadVersion || hasNewerRelease ? " has-update" : ""}`}>
          <div className="wn-update-info">
            {readyToReloadVersion ? (
              <>
                <Rocket size={16} aria-hidden="true" />
                <div>
                  <strong>Update v{readyToReloadVersion} is ready</strong>
                  <span>Reload to apply safely — all shortcuts & settings stay intact.</span>
                </div>
              </>
            ) : hasNewerRelease && latestRelease ? (
              <>
                <Download size={16} aria-hidden="true" />
                <div>
                  <strong>SnapTab v{latestRelease.version} is available</strong>
                  <span>
                    {installedInfo.isWebStoreInstall
                      ? "Check in place — no need to remove the extension."
                      : "Download the latest build from GitHub (keep a backup first)."}
                  </span>
                </div>
              </>
            ) : (
              <>
                <CheckCircle2 size={16} aria-hidden="true" />
                <div>
                  <strong>You're on the latest version</strong>
                  <span>{checkMessage ?? "We'll notify you whenever a new release drops."}</span>
                </div>
              </>
            )}
          </div>

          <div className="wn-update-actions">
            {readyToReloadVersion ? (
              <button className="wn-btn primary glow" onClick={reloadExtensionToUpdate} type="button">
                <Rocket size={13} aria-hidden="true" />
                <span>Reload now</span>
              </button>
            ) : (
              <button className="wn-btn primary" disabled={isChecking} onClick={() => void handleManualCheck()} type="button">
                <RefreshCw className={isChecking ? "wn-spin" : undefined} size={13} aria-hidden="true" />
                <span>{isChecking ? "Checking..." : hasNewerRelease && installedInfo.isWebStoreInstall ? "Check & Update" : "Check updates"}</span>
              </button>
            )}
          </div>

          {checkMessage && (hasNewerRelease || readyToReloadVersion) ? (
            <p className="wn-check-note" role="status">{checkMessage}</p>
          ) : null}

          {installedInfo.isWebStoreInstall && hasNewerRelease && !readyToReloadVersion ? (
            <button className="wn-steps-toggle" onClick={() => setShowSteps((s) => !s)} type="button">
              {showSteps ? "Hide safe update steps" : "Not updating automatically? See safe 3-step update"}
            </button>
          ) : null}

          <AnimatePresence>
            {showSteps ? (
              <motion.div
                animate={{ opacity: 1, height: "auto" }}
                className="wn-steps-box"
                exit={{ opacity: 0, height: 0 }}
                initial={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              >
                <ol>
                  <li>
                    Open <code>chrome://extensions</code>{" "}
                    <button className="wn-copy-btn" onClick={() => void copyExtensionsUrl()} type="button">
                      {copiedUrl ? <Check size={11} aria-hidden="true" /> : <Copy size={11} aria-hidden="true" />}
                      <span>{copiedUrl ? "Copied" : "Copy"}</span>
                    </button>
                  </li>
                  <li>Toggle <strong>Developer mode</strong> ON (top-right corner).</li>
                  <li>Click <strong>Update</strong> (top-left bar) — updates safely with <strong>zero data loss</strong>.</li>
                </ol>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>

        {/* Version timeline tabs with animated sliding indicator */}
        {releases.length > 1 ? (
          <nav className="wn-tabs" aria-label="Release history">
            {releases.map((release) => {
              const isActive = release.tag === activeRelease?.tag;
              return (
                <button
                  aria-pressed={isActive}
                  className={`wn-tab${isActive ? " active" : ""}`}
                  key={release.tag}
                  onClick={() => setSelectedTag(release.tag)}
                  type="button"
                >
                  {isActive ? (
                    <motion.span
                      className="wn-tab-pill"
                      layoutId="wn-tab-pill"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    />
                  ) : null}
                  <span className="wn-tab-label">{release.tag}</span>
                </button>
              );
            })}
          </nav>
        ) : null}

        {/* Categorized changelog body */}
        <div className="wn-body">
          <AnimatePresence mode="wait">
            {activeRelease && grouped.length > 0 ? (
              <motion.div
                animate={{ opacity: 1, y: 0 }}
                className="wn-groups"
                exit={{ opacity: 0, y: -6 }}
                initial={{ opacity: 0, y: 8 }}
                key={activeRelease.tag}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              >
                {grouped.map(({ category, items }) => {
                  const meta = CATEGORY_META[category];
                  const Icon = meta.icon;
                  return (
                    <div className={`wn-group wn-tone-${meta.tone}`} key={category}>
                      <div className="wn-group-head">
                        <Icon size={13} aria-hidden="true" />
                        <span>{meta.label}</span>
                        <small>{items.length}</small>
                      </div>
                      <ul>
                        {items.map((item, idx) => (
                          <motion.li
                            animate={{ opacity: 1, x: 0 }}
                            initial={{ opacity: 0, x: -6 }}
                            key={`${category}-${idx}`}
                            transition={{ duration: 0.2, delay: Math.min(idx * 0.035, 0.28), ease: [0.16, 1, 0.3, 1] }}
                          >
                            {item.text}
                          </motion.li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </motion.div>
            ) : (
              <motion.div
                animate={{ opacity: 1 }}
                className="wn-empty"
                initial={{ opacity: 0 }}
                key="wn-empty"
              >
                {isChecking ? "Loading release notes..." : "Release notes unavailable offline. Try checking for updates when connected."}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Footer actions */}
        <footer className="wn-footer">
          <button
            aria-expanded={supportOpen}
            className="wn-btn sponsor"
            onClick={() => setSupportOpen(true)}
            type="button"
          >
            {avatarFailed ? (
              <span className="wn-sponsor-avatar wn-sponsor-fallback" aria-hidden="true">
                <Heart size={12} fill="currentColor" />
              </span>
            ) : (
              <img
                alt=""
                className="wn-sponsor-avatar"
                onError={() => setAvatarFailed(true)}
                src={GITHUB_AVATAR_URL}
              />
            )}
            <span>Sponsor</span>
            {!avatarFailed ? <Heart className="wn-sponsor-heart" size={13} aria-hidden="true" /> : null}
          </button>
          <div className="wn-footer-links">
            <a className="wn-btn" href={CHROME_WEB_STORE_URL} rel="noopener noreferrer" target="_blank">
              <ExternalLink size={13} aria-hidden="true" />
              <span>Web Store</span>
            </a>
            <a
              className="wn-btn"
              href={activeRelease?.url ?? GITHUB_RELEASES_URL}
              rel="noopener noreferrer"
              target="_blank"
            >
              <ExternalLink size={13} aria-hidden="true" />
              <span>GitHub</span>
            </a>
          </div>
        </footer>

        {/* Support / Sponsor overlay (GitHub Sponsors + India UPI QR) */}
        <AnimatePresence>
          {supportOpen ? (
            <motion.div
              animate={{ opacity: 1 }}
              className="wn-support-overlay"
              exit={{ opacity: 0 }}
              initial={{ opacity: 0 }}
              key="wn-support-overlay"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) {
                  setSupportOpen(false);
                }
              }}
              role="presentation"
              transition={{ duration: 0.16, ease: "easeOut" }}
            >
              <motion.section
                animate={{ opacity: 1, scale: 1, y: 0 }}
                aria-labelledby="wn-support-title"
                aria-modal="true"
                className="wn-support-card"
                exit={{ opacity: 0, scale: 0.94, y: 10 }}
                initial={{ opacity: 0, scale: 0.92, y: 14 }}
                onMouseDown={(event) => event.stopPropagation()}
                role="dialog"
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              >
                <header className="wn-support-head">
                  <div className="wn-support-identity">
                    {avatarFailed ? (
                      <span className="wn-support-avatar wn-sponsor-fallback" aria-hidden="true">
                        <Heart size={18} fill="currentColor" />
                      </span>
                    ) : (
                      <img
                        alt=""
                        className="wn-support-avatar"
                        onError={() => setAvatarFailed(true)}
                        src={GITHUB_AVATAR_URL}
                      />
                    )}
                    <div>
                      <h2 id="wn-support-title">Support SnapTab</h2>
                      <p>Free & open-source. Thank you for helping keep it alive!</p>
                    </div>
                  </div>
                  <button
                    aria-label="Close support dialog"
                    className="drawer-close"
                    onClick={() => setSupportOpen(false)}
                    type="button"
                  >
                    <X size={16} strokeWidth={2.4} aria-hidden="true" />
                  </button>
                </header>

                <div className="wn-support-grid">
                  <div className="wn-support-pane">
                    <span className="wn-support-label">India · UPI</span>
                    <div className="wn-qr-frame">
                      <img alt="UPI payment QR code for aakiliqbal6452@ybl" src="./icons/upi-qr.jpeg" />
                    </div>
                    <span className="wn-support-caption">Scan with PhonePe, GPay, Paytm, or BHIM</span>
                    <button className="wn-upi-copy" onClick={() => void copyUpiId()} type="button">
                      <code>{UPI_ID}</code>
                      <span>
                        {copiedUpi ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
                        {copiedUpi ? "Copied" : "Copy"}
                      </span>
                    </button>
                  </div>

                  <div className="wn-support-pane wn-support-global">
                    <span className="wn-support-label">International</span>
                    <div className="wn-global-icon" aria-hidden="true">
                      <Heart size={26} fill="currentColor" />
                    </div>
                    <strong>GitHub Sponsors</strong>
                    <p>Support one-time or monthly with card or PayPal from anywhere in the world.</p>
                    <a
                      className="wn-btn sponsor wn-support-cta"
                      href={GITHUB_SPONSORS_URL}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      <span>Sponsor on GitHub</span>
                      <ExternalLink size={12} aria-hidden="true" />
                    </a>
                  </div>
                </div>
              </motion.section>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </motion.section>
    </motion.div>
  );
}
