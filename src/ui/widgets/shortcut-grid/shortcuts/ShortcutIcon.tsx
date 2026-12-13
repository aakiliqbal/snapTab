import { brandIcons } from "../../../../domain/brandIcons";
import { getShortcutIconForegroundColor } from "../../../../domain/drafts";
import type { Shortcut } from "../../../../domain/tabState";
import { useMediaAssetUrl } from "../../../media";

export function ShortcutIcon({ shortcut }: { shortcut: Shortcut }) {
  const brandIcon =
    shortcut.icon.type === "brand" && shortcut.icon.brandIconId
      ? brandIcons[shortcut.icon.brandIconId]
      : null;
  const imageUrl = useMediaAssetUrl(shortcut.icon.imageMediaId, shortcut.icon.imageDataUrl);

  return (
    <span
      className={`quick-link-icon ${shortcut.icon.type === "image" || brandIcon ? "image-icon" : ""}`}
      style={{
        backgroundColor: shortcut.icon.background,
        color: getShortcutIconForegroundColor(shortcut.icon.background)
      }}
      aria-hidden="true"
    >
      {shortcut.icon.type === "image" && imageUrl ? (
        <img src={imageUrl} alt="" draggable={false} />
      ) : brandIcon ? (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d={brandIcon.path} />
        </svg>
      ) : (
        shortcut.icon.label
      )}
    </span>
  );
}
