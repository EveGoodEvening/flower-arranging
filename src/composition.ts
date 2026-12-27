import { Line3, MathUtils, Vector3 } from "three";
import type { Camera, Ray } from "three";
import { FORMS } from "./catalog";
import type { FlowerKind, Stem } from "./catalog";
import { random, TAU } from "./surfaces";

export const ROOT_Y = 0.88;
const LENGTH = 1.5;
type Pose = Pick<Stem, "x" | "z" | "height" | "tilt" | "rotation">;
const { clamp, degToRad, radToDeg } = MathUtils;

export function shootVector({ height, tilt, rotation }: Omit<Pose, "x" | "z">) {
  const a = degToRad(rotation),
    b = degToRad(tilt);
  return new Vector3(Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b)).multiplyScalar(
    LENGTH * height,
  );
}

// The same guide point just above the lip is used to shape and place stems.
export function atRim(x: number, z: number, direction: Vector3) {
  const collar = new Vector3(0.72 * x + 0.137 * direction.x, 0, 0.72 * z + 0.137 * direction.z);
  collar.clampLength(0, 0.169);
  collar.y = 1.16 + 0.024;
  return collar;
}

function stemAxis({ x, z }: Pick<Pose, "x" | "z">, pose: Omit<Pose, "x" | "z">) {
  const shoot = shootVector(pose);
  const head = new Vector3(x, ROOT_Y, z).add(shoot);
  return new Line3(atRim(x, z, shoot.normalize()), head);
}

export function poseFromVector(v: Vector3) {
  const length = Math.max(0.001, v.length());
  return {
    height: Math.round(clamp(length / LENGTH, 0.65, 1.35) * 100) / 100,
    tilt: Math.round(clamp(radToDeg(Math.acos(clamp(v.y / length, -1, 1))), 0, 42)),
    rotation: Math.round((radToDeg(Math.atan2(v.z, v.x)) + 360) % 360),
  };
}

// A spray of small flowers tolerates more overlap than a solid flower head.
const radii: Record<FlowerKind, number> = {
  rose: 0.285,
  hydrangea: 0.34,
  tulip: 0.21,
  cosmos: 0.224,
  anemone: 0.247,
  eucalyptus: 0.15,
  chamomile: 0.16,
  gypsophila: 0.142,
};

export function formOf(kind: FlowerKind, seed: number) {
  return (seed >>> 0) % FORMS[kind].length;
}

function seedOfForm(kind: FlowerKind, stems: Stem[], form: number, rng: () => number) {
  const stages = FORMS[kind].length;
  let seed = stages * Math.floor(rng() * 1_000_000) + form;
  while (stems.some((stem) => stem.kind === kind && stem.seed === seed)) seed += stages;
  return seed;
}

// A manual change can reach every form, even when other stems in the
// bouquet already have that form. Give the bloom its own detail seed.
export function nextForm({ kind, seed }: Stem, stems: Stem[]) {
  const next = (formOf(kind, seed) + 1) % FORMS[kind].length;
  return seedOfForm(kind, stems, next, Math.random);
}

// Rotate through the least represented flowering stages before repeating
// one. The complete seed is stored so edits and reloads keep the same bloom.
export function newSeed(kind: FlowerKind, stems: Stem[], previous?: number, rng = Math.random) {
  const stages = FORMS[kind].length;
  const usage = Array<number>(stages).fill(0);
  for (const stem of stems) {
    if (stem.kind === kind) usage[formOf(kind, stem.seed)]++;
  }
  if (previous !== undefined) usage[formOf(kind, previous)] = Infinity;
  const min = Math.min(...usage);
  const choices = usage.map((_, i) => i).filter((i) => usage[i] === min);
  const form = choices[Math.floor(rng() * choices.length)];
  return seedOfForm(kind, stems, form, rng);
}

// Old v1 copies inherited the original flower's seed. Keep the first stem,
// pose and palette intact. Opening the same work must always give the same
// replacements, even when the gallery still holds the original v1 record.
export function separateCopies(stems: Stem[]) {
  const seen = new Set<string>();
  stems.forEach((stem, index) => {
    const key = stem.kind + ":" + stem.seed;
    if (seen.has(key)) {
      stem.seed = newSeed(stem.kind, stems, stem.seed, random(stem.seed + 7919 * index));
    }
    seen.add(key);
  });
}

// Score legal poses both in space and in the current camera view. When
// dropping a flower, sample different depths along the user's sightline.
export function positionFlower(
  kind: FlowerKind,
  seed: number,
  stems: Stem[],
  camera: Camera,
  drop?: Ray,
): Pose {
  const rng = random(seed);
  const radius = radii[kind];
  const view = camera.getWorldDirection(new Vector3());
  const center = new Vector3(0, 2.25, 0);
  const aim = drop?.closestPointToPoint(center, new Vector3());
  const neighbors = stems.map((stem) => ({
    shaft: stemAxis(stem, stem),
    size: radii[stem.kind],
  }));
  // A tall branch can cut through a shorter blossom with both heads well
  // separated. Include the stem below each head in the placement score.
  const nearest = new Vector3();
  function obstruction(shaft: Line3, flower: Vector3, size: number) {
    shaft.closestPointToPoint(flower, true, nearest);
    return Math.max(0, 1 - nearest.distanceTo(flower) / (size + 0.065)) ** 2;
  }
  const offset = new Vector3();
  const base = new Vector3();
  const cut = random(seed + 377);
  const height =
    (kind === "eucalyptus" || kind === "tulip" ? 1.11 : 0.963) +
    (cut() - 0.5) * (stems.length ? 0.288 : 0.098);
  const lean = Math.min(24, 4 + 3 * stems.length);
  const start = rng() * TAU;
  let best: Pose | undefined;
  let bestScore = Infinity;
  for (let i = 0; i < 128; i++) {
    const angle = start + i * 2.39996;
    const spread = 0.025 + 0.126 * rng();
    base.set(Math.cos(angle) * spread, ROOT_Y, Math.sin(angle) * spread);
    const candidate = aim
      ? poseFromVector(
          aim
            .clone()
            .addScaledVector(view, (rng() - 0.5) * 2.8)
            .sub(base),
        )
      : {
          height: (71 + Math.floor(rng() * 62)) / 100,
          tilt: Math.floor(rng() * 42),
          rotation: Math.floor(radToDeg(angle) % 360),
        };
    const shaft = stemAxis(base, candidate);
    const head = shaft.end;
    // A lower front row lets the taller stems show through the bouquet.
    const depth = offset.subVectors(head, center).dot(view);
    let score = drop
      ? 240 * drop.distanceSqToPoint(head)
      : 4 * (candidate.height - height - 0.113 * depth) ** 2 +
        0.0007 * (candidate.tilt - lean) ** 2 +
        0.057 * depth +
        0.1 * rng();
    for (const { shaft: neighbor, size } of neighbors) {
      const other = neighbor.end;
      const gap = radius + size;
      offset.subVectors(head, other);
      const distance = offset.length();
      const depth = offset.dot(view);
      const projected = Math.sqrt(Math.max(0, distance * distance - depth * depth));
      score += 12 * Math.max(0, 1 - distance / gap) ** 2;
      score += 7 * (obstruction(shaft, other, size) + obstruction(neighbor, head, radius));
      if (!drop || depth > 0) score += (depth > 0 ? 6 : 1.8) * Math.max(0, 1 - projected / gap) ** 2;
    }
    if (score < bestScore) {
      bestScore = score;
      best = { x: base.x, z: base.z, ...candidate };
    }
  }
  return best!;
}
