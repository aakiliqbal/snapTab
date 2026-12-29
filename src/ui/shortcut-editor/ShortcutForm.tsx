import { useEffect, useRef, useState, type FormEvent } from "react";
import { Crop, Globe, Type, Upload } from "lucide-react";
import { AnimatePresence } from "motion/react";
import {
  DEFAULT_SHORTCUT_ICON_BACKGROUND,
  getShortcutIconForegroundColor,
  type ShortcutDraft
} from "../../domain/drafts";
import { iconStudioSourceConstraints, readImageFileAsDataUrl } from "../../infrastructure/fileData";
import { isRemoteImageSource, removeImageBackground } from "../../infrastructure/imageProcessing";
import { fetchSiteIcon, SITE_ICON_OUTPUT_SIZE, siteDomainFromInput } from "../../infrastructure/siteIcons";
import { useMediaAssetUrl } from "../media";
import { IconStudio, type IconStudioResult } from "./IconStudio";

type ShortcutFormProps = {
  autoFetchWebsiteIcon?: boolean;
  draft: ShortcutDraft;
  iconMessage?: string | null;
  onCancel: () => void;
  onChangeDraft: (draft: ShortcutDraft) => void;
  onDelete?: () => void;
  onSave: (event: FormEvent<HTMLFormElement>) => void;
  saveLabel?: string;
};

type StudioState = {
  source: string;
  editable: boolean;
  background: string;
  removeBackground: boolean;
  trimAfterBackgroundRemoval: boolean;
  initialZoom?: number;
};

export function ShortcutForm({
  autoFetchWebsiteIcon = false,
  draft,
  iconMessage,
  onCancel,
  onChangeDraft,
  onDelete,
  onSave,
  saveLabel = "Save"
}: ShortcutFormProps) {
  const iconPreviewUrl = useMediaAssetUrl(draft.iconMediaId, draft.iconImageDataUrl);
  const [studio, setStudio] = useState<StudioState | null>(null);
  const [studioMessage, setStudioMessage] = useState<string | null>(null);
  const [isFetchingIcon, setIsFetchingIcon] = useState(false);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const userCustomizedIconRef = useRef(Boolean(draft.id || draft.iconImageDataUrl || draft.iconMediaId));
  const lastAutoFetchedDomainRef = useRef<string | null>(null);

  useEffect(() => {
    if (!autoFetchWebsiteIcon || draft.id || userCustomizedIconRef.current) {
      return;
    }

    const domain = siteDomainFromInput(draft.url);
    if (!domain || lastAutoFetchedDomainRef.current === domain) {
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      lastAutoFetchedDomainRef.current = domain;
      setIsFetchingIcon(true);
      setStudioMessage("Fetching website icon…");

      try {
        const fetched = await fetchSiteIcon(draftRef.current.url);
        let finalUrl = fetched.dataUrl;
        if (fetched.editable) {
          try {
            finalUrl = await removeImageBackground(fetched.dataUrl, 1024, {
              tightenSquare: true,
              outputSize: SITE_ICON_OUTPUT_SIZE
            });
          } catch {
            // Keep the crisp 512px fetched icon if background stripping is skipped.
          }
        }

        if (cancelled || userCustomizedIconRef.current) {
          return;
        }

        const latestDraft = draftRef.current;
        if (siteDomainFromInput(latestDraft.url) !== domain) {
          return;
        }

        onChangeDraft({
          ...latestDraft,
          iconImageDataUrl: finalUrl,
          iconMediaId: null,
          brandIconId: null
        });
        setStudioMessage("Website icon loaded.");
      } catch {
        if (!cancelled) {
          setStudioMessage(null);
        }
      } finally {
        if (!cancelled) {
          setIsFetchingIcon(false);
        }
      }
    }, 450);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [autoFetchWebsiteIcon, draft.id, draft.url, onChangeDraft]);

  async function chooseIconFile(file: File | null) {
    if (!file) {
      return;
    }

    if (!file.type.startsWith("image/")) {
      setStudioMessage("Choose an image file.");
      return;
    }

    try {
      setStudioMessage(null);
      const source = await readImageFileAsDataUrl(file, iconStudioSourceConstraints);
      setStudio({
        source,
        editable: true,
        background: draft.iconBackground,
        removeBackground: false,
        trimAfterBackgroundRemoval: false
      });
    } catch (error) {
      setStudioMessage(error instanceof Error ? error.message : "Could not use that image.");
    }
  }

  async function useWebsiteIcon() {
    if (isFetchingIcon) {
      return;
    }

    setIsFetchingIcon(true);
    setStudioMessage(null);

    try {
      const result = await fetchSiteIcon(draft.url);
      setStudio({
        source: result.dataUrl,
        editable: result.editable,
        background: draft.iconBackground,
        removeBackground: result.editable,
        trimAfterBackgroundRemoval: result.editable,
        initialZoom: 0.8
      });

      if (!result.editable) {
        setStudioMessage("Fetched a high-resolution fallback icon. Upload your own image to crop it.");
      }
    } catch (error) {
      setStudioMessage(error instanceof Error ? error.message : "Could not fetch this website's icon.");
    } finally {
      setIsFetchingIcon(false);
    }
  }

  function editCurrentIcon() {
    if (!iconPreviewUrl) {
      return;
    }

    setStudio({
      source: iconPreviewUrl,
      editable: !isRemoteImageSource(iconPreviewUrl),
      background: draft.iconBackground,
      removeBackground: false,
      trimAfterBackgroundRemoval: false
    });
  }

  function applyIcon(result: IconStudioResult) {
    userCustomizedIconRef.current = true;
    onChangeDraft({
      ...draft,
      iconImageDataUrl: result.imageDataUrl,
      iconMediaId: null,
      iconBackground: result.background,
      brandIconId: null
    });
    setStudio(null);
    setStudioMessage(null);
  }

  function useInitials() {
    userCustomizedIconRef.current = true;
    onChangeDraft({
      ...draft,
      iconImageDataUrl: null,
      iconMediaId: null,
      brandIconId: null
    });
    setStudioMessage(null);
  }

  return (
    <form className="quick-link-form" onSubmit={onSave}>
      <label>
        <span>Title</span>
        <input
          autoFocus
          value={draft.title}
          onChange={(event) => onChangeDraft({ ...draft, title: event.target.value })}
          required
        />
      </label>

      <label>
        <span>URL</span>
        <input
          inputMode="url"
          placeholder="https://example.com"
          value={draft.url}
          onChange={(event) => onChangeDraft({ ...draft, url: event.target.value })}
          required
        />
      </label>

      <section className="icon-editor" aria-label="Shortcut icon">
        <div className="icon-preview-card">
          <span
            className={`quick-link-icon ${iconPreviewUrl ? "image-icon" : ""}`}
            style={{
              backgroundColor: draft.iconBackground,
              color: getShortcutIconForegroundColor(draft.iconBackground)
            }}
            aria-hidden="true"
          >
            {iconPreviewUrl ? (
              <img src={iconPreviewUrl} alt="" />
            ) : (
              (draft.iconLabel || draft.title.slice(0, 1) || "?").slice(0, 2).toUpperCase()
            )}
          </span>
          <div>
            <div className="icon-preview-heading">
              <strong>Shortcut icon</strong>
              <span className="icon-mode-pill">
                {iconPreviewUrl ? "Custom image" : draft.brandIconId ? "Brand icon" : "Initials"}
              </span>
            </div>
            <p>Fetch the website's icon, upload an image, or use initials with a color. Refine it anytime in Edit icon.</p>
          </div>
        </div>

        <div className="icon-control-row">
          <label>
            <span>Icon label</span>
            <input
              maxLength={2}
              placeholder="e.g. GH"
              value={draft.iconLabel}
              onChange={(event) => {
                userCustomizedIconRef.current = true;
                onChangeDraft({ ...draft, iconLabel: event.target.value, brandIconId: null });
              }}
            />
          </label>

          <label>
            <span>Icon color</span>
            <input
              className="color-input"
              type="color"
              value={draft.iconBackground === "transparent" ? DEFAULT_SHORTCUT_ICON_BACKGROUND : draft.iconBackground}
              onChange={(event) => onChangeDraft({ ...draft, iconBackground: event.target.value })}
            />
          </label>
        </div>
      </section>

      <div className="icon-image-actions">
        <label className="secondary-button file-button">
          <Upload size={14} strokeWidth={2.2} aria-hidden="true" />
          <span>Upload image</span>
          <input
            accept="image/*"
            type="file"
            onChange={(event) => {
              void chooseIconFile(event.target.files?.[0] ?? null);
              event.currentTarget.value = "";
            }}
          />
        </label>
        <button
          className="secondary-button"
          type="button"
          disabled={!draft.url.trim() || isFetchingIcon}
          onClick={() => void useWebsiteIcon()}
        >
          <Globe size={14} strokeWidth={2.2} aria-hidden="true" />
          <span>{isFetchingIcon ? "Fetching icon…" : "Use website icon"}</span>
        </button>
        {iconPreviewUrl ? (
          <button className="secondary-button" type="button" onClick={editCurrentIcon}>
            <Crop size={14} strokeWidth={2.2} aria-hidden="true" />
            <span>Edit icon</span>
          </button>
        ) : null}
        {iconPreviewUrl ? (
          <button className="secondary-button" type="button" onClick={useInitials}>
            <Type size={14} strokeWidth={2.2} aria-hidden="true" />
            <span>Use initials</span>
          </button>
        ) : null}
      </div>
      {studioMessage ? <p className="launcher-message">{studioMessage}</p> : null}
      {iconMessage ? <p className="launcher-message">{iconMessage}</p> : null}

      <div className="modal-actions">
        {draft.id && onDelete ? (
          <button className="danger-button" type="button" onClick={onDelete}>
            Delete
          </button>
        ) : null}
        <button className="secondary-button" type="button" onClick={onCancel}>
          Cancel
        </button>
        <button className="primary-button" type="submit">
          {saveLabel}
        </button>
      </div>

      <AnimatePresence>
        {studio ? (
          <IconStudio
            key={studio.source}
            initialSource={studio.source}
            initialEditable={studio.editable}
            initialBackground={studio.background}
            initialRemoveBackground={studio.removeBackground}
            initialTrimAfterBackgroundRemoval={studio.trimAfterBackgroundRemoval}
            initialZoom={studio.initialZoom}
            onApply={applyIcon}
            onClose={() => setStudio(null)}
          />
        ) : null}
      </AnimatePresence>
    </form>
  );
}
