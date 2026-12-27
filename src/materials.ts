import * as THREE from "three";
import type { FlowerKind } from "./catalog";
import { imageUrl } from "./images";

type Tissue = FlowerKind | "leaf" | "apricot";
type Pattern = Tissue | "stoneware" | "clay";
type Pixels = { data: Uint8Array; width: number; height: number };
const patterns = new Map<Pattern, Pixels>();

// Unwrap one specimen into the same base-to-tip coordinates as Surface.patch.
// Use the continuous span crossing the midrib. This excludes the black backing,
// including notches and splits between lobes at the outer edge.
function specimen(source: ImageData) {
  const { data, width, height } = source;
  const rows: { y: number; left: number; right: number }[] = [];
  function inside(x: number, y: number) {
    const k = 4 * (width * y + x);
    return data[k] + data[k + 1] + data[k + 2] > 94;
  }
  for (let y = 0; y < height; y++) {
    let left = Math.floor(width / 2),
      right = left;
    if (!inside(left, y)) continue;
    while (left > 0 && inside(left - 1, y)) left--;
    while (right < width - 1 && inside(right + 1, y)) right++;
    if (right - left > width * 0.15) rows.push({ y, left: left + 4, right: right - 4 });
  }
  return rows;
}

// Derive relative reflectance from the atlas so a stem can change hue without
// losing the fine pigmentation, veins, mottling and surface relief of its kind.
function materialPixels(source: ImageData, pattern: Pattern): Pixels {
  const ceramic = pattern === "stoneware" || pattern === "clay";
  const rows = ceramic ? null : specimen(source);
  const width = ceramic ? 1024 : pattern === "leaf" || pattern === "eucalyptus" ? 256 : 384;
  const height = ceramic ? 512 : width;
  const data = new Uint8Array(width * height * 4);
  const average = [0, 0, 0];
  for (let y = 0; y < height; y++) {
    const t = y / height;
    const row = rows?.[Math.floor((0.02 + t * 0.96) * rows.length)];
    const j = row?.y ?? Math.floor(t * source.height);
    const left = row?.left ?? 0;
    const span = (row?.right ?? source.width) - left;
    for (let x = 0; x < width; x++) {
      const i = Math.floor(left + (span * x) / width);
      const src = 4 * (source.width * j + i);
      const dst = 4 * ((height - 1 - y) * width + x);
      for (let c = 0; c < 3; c++) {
        data[dst + c] = source.data[src + c];
        average[c] += data[dst + c];
      }
      data[dst + 3] = 255;
    }
  }
  const grey = (average[0] + 2 * average[1] + average[2]) / 4;
  const tint = ceramic ? 0.28 : 0.42;
  const contrast =
    pattern === "leaf"
      ? 0.79
      : pattern === "tulip"
        ? 1.12
        : pattern === "apricot"
          ? 0.53
          : pattern === "rose"
            ? 0.71
            : 1.48;
  for (let i = 0; i < data.length; i += 4) {
    const value = (data[i] + 2 * data[i + 1] + data[i + 2]) / (4 * grey);
    for (let c = 0; c < 3; c++) {
      const relative = ((1 - tint) * value + (tint * data[i + c]) / average[c]) * width * height;
      data[i + c] = THREE.MathUtils.clamp(181 * (1 + (relative - 1) * contrast), 15, 255);
    }
  }
  return { data, width, height };
}

async function atlas(file: string, columns: number, names: Pattern[]) {
  const image = await new THREE.ImageLoader().loadAsync(imageUrl("materials", file));
  const tile = document.createElement("canvas");
  const w = (tile.width = Math.floor(image.width / columns));
  const h = (tile.height = Math.floor(image.height / (names.length / columns)));
  const ctx = tile.getContext("2d", { willReadFrequently: true })!;
  names.forEach((name, i) => {
    ctx.drawImage(image, (i % columns) * w, Math.floor(i / columns) * h, w, h, 0, 0, w, h);
    const padding = columns === 1 ? 3 : 0;
    patterns.set(name, materialPixels(ctx.getImageData(0, padding, w, h - 2 * padding), name));
  });
}

// With an unavailable texture, the same meshes render with their vertex colors.
export const materialsReady = Promise.allSettled([
  atlas("rose-leaves", 2, ["rose", "apricot", "leaf", "eucalyptus"]),
  atlas("flowers", 2, ["tulip", "cosmos", "anemone", "hydrangea"]),
  atlas("pottery", 1, ["stoneware", "clay"]),
]);

// Reuse only immutable CPU data. Every model owns its GPU textures.
export function texture(pattern: Pattern) {
  const pixels = patterns.get(
    pattern === "chamomile" ? "cosmos" : pattern === "gypsophila" ? "anemone" : pattern,
  );
  if (!pixels) return null;
  const map = new THREE.DataTexture(pixels.data, pixels.width, pixels.height);
  map.name = pattern;
  map.generateMipmaps = true;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

export function tissue(kind: Tissue) {
  const leaf = kind === "leaf" || kind === "eucalyptus";
  const map = texture(kind);
  const material = new THREE.MeshStandardMaterial({
    name: `tissue-${kind}`,
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: leaf ? 0.57 : 0.76,
    map,
    bumpMap: map,
    bumpScale: leaf ? 0.093 : 0.106,
  });
  if (map) material.color.setScalar(1.235);
  // A thin sheet scatters a portion of the light striking its far side.
  // Keep the light's shadow factor and tint the transmitted light with pigment.
  material.customProgramCacheKey = () => (leaf ? "leaf" : "petal");
  material.onBeforeCompile = (shader) => {
    shader.defines = { ...shader.defines, TRANSLUCENCY: leaf ? "0.19" : "0.38" };
    const direct = THREE.ShaderChunk.lights_physical_pars_fragment.replace(
      "reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );",
      `
      float incidence = dot(geometryNormal, directLight.direction);
      float wrap = max(0.0, incidence + 0.28) / 1.28;
      float through = max(0.0, 0.22 - incidence) * TRANSLUCENCY;
      vec3 scatter = wrap + through * mix(vec3(1.0), material.diffuseColor, 0.44);
      reflectedLight.directDiffuse += scatter * directLight.color * BRDF_Lambert(material.diffuseColor);
      `,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <lights_physical_pars_fragment>",
      direct,
    );
  };
  return material;
}
