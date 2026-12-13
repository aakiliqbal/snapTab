import type { BrandIconId } from "./brandIcons";

export type ShortcutDraft = {
  id: string | null;
  folderId: string | null;
  title: string;
  url: string;
  iconLabel: string;
  iconBackground: string;
  iconImageDataUrl: string | null;
  iconMediaId: string | null;
  brandIconId: BrandIconId | null;
};

export type FolderEditDraft = {
  id: string;
  title: string;
  iconLabel: string;
  iconBackground: string;
};

export const DEFAULT_SHORTCUT_ICON_BACKGROUND = "#ffffff";

export const emptyShortcutDraft: ShortcutDraft = {
  id: null,
  folderId: null,
  title: "",
  url: "",
  iconLabel: "",
  iconBackground: DEFAULT_SHORTCUT_ICON_BACKGROUND,
  iconImageDataUrl: null,
  iconMediaId: null,
  brandIconId: null
};

/**
 * Picks dark or light ink from the background's relative luminance so initials
 * and brand glyphs stay legible on light icon backgrounds like `#ffffff`.
 */
export function getShortcutIconForegroundColor(background: string): string | undefined {
  const normalized = background.trim().replace(/^#/, "");
  const hex =
    normalized.length === 3
      ? normalized
          .split("")
          .map((ch) => `${ch}${ch}`)
          .join("")
      : normalized;

  if (!/^[0-9a-f]{6}$/i.test(hex)) {
    return undefined;
  }

  const r = parseInt(hex.slice(0, 2), 16) / 255;
  const g = parseInt(hex.slice(2, 4), 16) / 255;
  const b = parseInt(hex.slice(4, 6), 16) / 255;
  const linearize = (channel: number) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
  return luminance > 0.45 ? "#0f172a" : "#ffffff";
}
