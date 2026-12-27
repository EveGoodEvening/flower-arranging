import { FLOWERS, VASES } from "./catalog";
import type { Arrangement } from "./catalog";
import { separateCopies } from "./composition";

export const DRAFT_KEY = "fleur-atelier:draft:v1";
export const GALLERY_KEY = "fleur-atelier:gallery:v1";
export const MAX_STEMS = 36;

export function isArrangement(value: unknown): value is Arrangement {
  if (!value || typeof value !== "object") return false;
  const item = value as Arrangement;
  if (
    typeof item.name !== "string" ||
    item.name.length > 30 ||
    !VASES.some((vase) => vase.id === item.vase) ||
    !/^#[0-9a-f]{6}$/i.test(item.vaseColor) ||
    !["linen", "sage", "rose"].includes(item.background) ||
    !Array.isArray(item.stems) ||
    item.stems.length > MAX_STEMS
  )
    return false;
  const ids = new Set<string>();
  return item.stems.every((stem) => {
    if (
      !stem ||
      typeof stem.id !== "string" ||
      ids.has(stem.id) ||
      !FLOWERS.some((flower) => flower.id === stem.kind) ||
      !/^#[0-9a-f]{6}$/i.test(stem.color)
    )
      return false;
    ids.add(stem.id);
    return (
      Number.isFinite(stem.seed) &&
      Number.isFinite(stem.x) &&
      Math.abs(stem.x) <= 0.2 &&
      Number.isFinite(stem.z) &&
      Math.abs(stem.z) <= 0.2 &&
      Number.isFinite(stem.height) &&
      stem.height >= 0.65 &&
      stem.height <= 1.35 &&
      Number.isFinite(stem.tilt) &&
      stem.tilt >= 0 &&
      stem.tilt <= 42 &&
      Number.isFinite(stem.rotation) &&
      stem.rotation >= 0 &&
      stem.rotation <= 360
    );
  });
}

export function readDraft() {
  try {
    const draft: unknown = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null");
    if (isArrangement(draft)) {
      separateCopies(draft.stems);
      return draft;
    }
  } catch {
    // A blocked store or a damaged draft does not affect the gallery.
  }
  return null;
}
