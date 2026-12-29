import type { FolderAnimation } from "../../../domain/canvas";

export type FolderAnimationOption = {
  id: FolderAnimation;
  label: string;
  description: string;
  openMs: number;
  closeMs: number;
};

export const folderAnimations: readonly FolderAnimationOption[] = [
  { id: "spring", label: "Spring Pop", description: "Expands out of the clicked folder icon.", openMs: 320, closeMs: 220 },
  { id: "crt", label: "CRT TV", description: "Two-stage phosphor scanline collapse and glow.", openMs: 420, closeMs: 380 },
  { id: "genie", label: "Genie Warp", description: "Elastic pull from the folder icon corner.", openMs: 340, closeMs: 260 },
  { id: "iris", label: "Iris Reveal", description: "Circular aperture expanding from the icon.", openMs: 360, closeMs: 260 },
  { id: "unfold", label: "3D Unfold", description: "Hinges open in 3D perspective.", openMs: 340, closeMs: 250 },
  { id: "blinds", label: "Glass Blinds", description: "Slides open from center like glass doors.", openMs: 300, closeMs: 230 },
  { id: "blurFade", label: "Blur Fade", description: "Calm soft scale and opacity settle.", openMs: 260, closeMs: 200 },
  { id: "none", label: "None", description: "Instant open and close.", openMs: 0, closeMs: 0 }
];

export function getFolderAnimationMeta(animation: FolderAnimation): FolderAnimationOption {
  return folderAnimations.find((option) => option.id === animation) ?? folderAnimations[0];
}
