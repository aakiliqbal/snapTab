import { useState, type FormEvent } from "react";
import type { BrandIcon } from "../../domain/brandIcons";
import type { ShortcutDraft } from "../../domain/drafts";
import { iconStudioSourceConstraints, readImageFileAsDataUrl } from "../../infrastructure/fileData";
import { isRemoteImageSource } from "../../infrastructure/imageProcessing";
import { fetchSiteIcon } from "../../infrastructure/siteIcons";
import { useMediaAssetUrl } from "../media";
import { IconStudio, type IconStudioResult } from "./IconStudio";

type ShortcutFormProps = {
  draft: ShortcutDraft;
  iconMessage?: string | null;
  iconRecommendations: BrandIcon[];
  onApplyRecommendedIcon: (icon: BrandIcon) => void;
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
};

export function ShortcutForm({
  draft,
  iconMessage,
  iconRecommendations,
  onApplyRecommendedIcon,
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
      setStudio({ source, editable: true, background: draft.iconBackground, removeBackground: false });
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
        removeBackground: result.editable
      });

      if (!result.editable) {
        setStudioMessage("Fetched a fallback icon from Google. Upload your own image to crop it.");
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
      removeBackground: false
    });
  }

  function applyIcon(result: IconStudioResult) {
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
            style={{ backgroundColor: draft.iconBackground }}
            aria-hidden="true"
          >
            {iconPreviewUrl ? (
              <img src={iconPreviewUrl} alt="" />
            ) : (
              (draft.iconLabel || draft.title.slice(0, 1) || "?").slice(0, 2).toUpperCase()
            )}
          </span>
          <div>
            <strong>Shortcut icon</strong>
            <p>Use initials with a color, a brand icon, or an uploaded image. Crop and refine it in the icon editor.</p>
          </div>
        </div>

        <div className="icon-control-row">
          <label>
            <span>Icon label</span>
            <input
              maxLength={2}
              placeholder="Shown when there is no image"
              value={draft.iconLabel}
              onChange={(event) => onChangeDraft({ ...draft, iconLabel: event.target.value, brandIconId: null })}
            />
          </label>

          <label>
            <span>Icon color</span>
            <input
              className="color-input"
              type="color"
              value={draft.iconBackground === "transparent" ? "#2563eb" : draft.iconBackground}
              onChange={(event) => onChangeDraft({ ...draft, iconBackground: event.target.value })}
            />
          </label>
        </div>
      </section>

      {iconRecommendations.length > 0 ? (
        <div className="recommended-icons" aria-label="Recommended icons">
          <span>Recommended icons</span>
          <div className="recommended-icon-row">
            {iconRecommendations.map((icon) => (
              <button
                className={draft.brandIconId === icon.id ? "selected" : ""}
                type="button"
                key={icon.id}
                onClick={() => onApplyRecommendedIcon(icon)}
                aria-label={`Use ${icon.title} icon`}
                title={icon.title}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d={icon.path} />
                </svg>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="icon-image-actions">
        <label className="secondary-button file-button">
          Upload image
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
          {isFetchingIcon ? "Fetching icon…" : "Use website icon"}
        </button>
        {iconPreviewUrl ? (
          <button className="secondary-button" type="button" onClick={editCurrentIcon}>
            Edit icon
          </button>
        ) : null}
        {iconPreviewUrl ? (
          <button className="secondary-button" type="button" onClick={useInitials}>
            Use initials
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

      {studio ? (
        <IconStudio
          key={studio.source}
          initialSource={studio.source}
          initialEditable={studio.editable}
          initialBackground={studio.background}
          initialRemoveBackground={studio.removeBackground}
          onApply={applyIcon}
          onClose={() => setStudio(null)}
        />
      ) : null}
    </form>
  );
}
