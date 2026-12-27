import * as THREE from "three";
import type { VaseKind } from "./catalog";
import { texture } from "./materials";
import { cos, identity, origin, PI, sin, Surface } from "./surfaces";

// Cross-sections from the trimmed foot to the outside of the rolled lip.
// The lip and inside wall are continuous, including on the fluted vase.
const profiles: Record<VaseKind, [number, number][]> = {
  ceramic: [
    [0.25, 0],
    [0.285, 0.006],
    [0.294, 0.018],
    [0.294, 0.047],
    [0.306, 0.059],
    [0.36, 0.088],
    [0.413, 0.15],
    [0.462, 0.26],
    [0.484, 0.434],
    [0.472, 0.576],
    [0.421, 0.726],
    [0.324, 0.86],
    [0.257, 0.94],
    [0.233, 1.016],
    [0.237, 1.09],
    [0.25, 1.125],
    [0.26, 1.139],
    [0.26, 1.151],
  ],
  glass: [
    [0.313, 0],
    [0.336, 0.009],
    [0.351, 0.032],
    [0.355, 0.064],
    [0.356, 0.192],
    [0.352, 0.5],
    [0.35, 0.76],
    [0.34, 0.827],
    [0.313, 0.874],
    [0.26, 0.934],
    [0.243, 0.997],
    [0.242, 1.119],
    [0.249, 1.132],
    [0.25, 1.153],
  ],
  terracotta: [
    [0.253, 0],
    [0.297, 0.01],
    [0.307, 0.032],
    [0.302, 0.062],
    [0.331, 0.102],
    [0.422, 0.213],
    [0.5, 0.415],
    [0.522, 0.593],
    [0.493, 0.751],
    [0.416, 0.87],
    [0.297, 0.948],
    [0.248, 0.983],
    [0.24, 1.031],
    [0.257, 1.079],
    [0.289, 1.11],
    [0.301, 1.131],
    [0.297, 1.15],
  ],
  ribbed: [
    [0.212, 0],
    [0.266, 0.009],
    [0.275, 0.036],
    [0.267, 0.066],
    [0.29, 0.097],
    [0.351, 0.19],
    [0.413, 0.35],
    [0.434, 0.505],
    [0.406, 0.691],
    [0.338, 0.836],
    [0.262, 0.97],
    [0.232, 1.066],
    [0.236, 1.11],
    [0.251, 1.15],
  ],
};

// Evaluate the water surface on the front wall of the bottle. A transparent
// cylinder behind transmissive glass would be omitted from Three's refraction
// pass. The meniscus must stay horizontal when viewed from above, too.
function smokedGlass(material: THREE.MeshPhysicalMaterial) {
  material.onBeforeCompile = (shader) => {
    const refraction = THREE.ShaderChunk.transmission_fragment
      .replace(
        "normalize( cameraPosition - pos )",
        "isOrthographic ? inverseTransformDirection(vec3(0., 0., 1.), viewMatrix) : normalize(cameraPosition - pos)",
      )
      .replace(
        "vec4 transmitted = getIBLVolumeRefraction(",
        `
        float facing = clamp(dot(n, v), 0.0, 1.0);
        float h = pos.y - .594;
        float submerged = 1.0 - smoothstep(-.003, .003, h);
        float waterRadius = length(pos.xz - v.xz * h / max(.015, v.y));
        float surface = (1.0 - smoothstep(.33, .351, waterRadius)) * step(0., h);
        float edge = 1.0 - smoothstep(.001, .008, abs(h));
        float heel = 1.0 - smoothstep(.036, .081, pos.y);
        // The optical path through a round water column varies from the
        // axis to the shoulder. Slight striations break up its reflections.
        float azimuth = atan(pos.x, pos.z);
        float stria = sin(14. * azimuth + 6. * pos.y) * sin(7. * azimuth - 4. * pos.y);
        material.thickness += (.326 + .023 * stria) * submerged * facing
          + .089 * surface + .17 * edge + .118 * heel;
        vec4 transmitted = getIBLVolumeRefraction(`,
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <transmission_fragment>",
      refraction +
        `
      // The isolated catalogue camera has no room behind the glass. Its
      // transparent transmission pass clears to white with alpha = 0.5.
      if (isOrthographic) {
        material.transmissionAlpha = 1.;
        totalDiffuse *= mix(.41, .81, facing);
      }
      totalDiffuse *= mix(vec3(1.), vec3(.66, .84, .81), submerged);
      totalDiffuse *= 1.0 - .41 * edge - .46 * heel;
      totalDiffuse *= 1.0 - .68 * pow(1.0 - facing, 1.6);
      totalDiffuse *= 1.0 - .19 * surface * smoothstep(.312, .341, waterRadius);
      totalSpecular *= 2.19;
      totalSpecular += vec3(.6, .54, .41) * (1.0 - smoothstep(.003, .008, abs(pos.y - .049))) * facing;
      totalSpecular += vec3(.085, .11, .11) * surface * pow(1.0 - v.y, 3.);
      totalSpecular += vec3(.3, .36, .34) * (1. - smoothstep(.0, .003, abs(h + .007)));
      // Sparse pin bubbles cling to the inner wall under the waterline.
      vec2 cell = vec2(azimuth * 3.81972, pos.y * 11.);
      vec2 seed = floor(cell);
      vec3 bead = fract(sin(vec3(dot(seed,vec2(3.13,8.52)),dot(seed,vec2(6.51,7.23)),
        dot(seed,vec2(7.98,9.3)))) * 1448.97);
      vec2 off = fract(cell) - (.15 + .7 * bead.xy);
      float r = .024 + .053 * bead.x;
      // Take derivatives before fract() to avoid a bright seam at tile edges.
      float aa = clamp(.5 * length(fwidth(cell)), .005, .051);
      if (bead.z > .795 && pos.y > .104 && h < -.009) {
        float rim = 1. - smoothstep(.0, aa + .011, abs(length(off) - r));
        float glint = 1. - smoothstep(.0, aa + .02, length(off - r * vec2(.37, -.63)));
        totalDiffuse *= 1. - .39 * rim;
        totalSpecular += vec3(.72, .79, .76) * glint;
      }
    `,
    );
  };
}

function section(kind: VaseKind) {
  const profile = profiles[kind];
  const outside = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const lip = outside.at(-1)!;
  const thickness = kind === "glass" ? 0.017 : 0.036;
  const opening = kind === "glass" ? 0.231 : 0.213;
  const points = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(0.189, 0),
    ...outside,
    new THREE.Vector2(lip.x - 0.009, 1.159),
    new THREE.Vector2(opening + 0.008, 1.159),
    new THREE.Vector2(opening, 1.148),
    new THREE.Vector2(opening, 1.108),
  ];
  for (const point of outside.slice().reverse()) {
    if (point.y < 0.1 || point.y > 1.053) continue;
    points.push(new THREE.Vector2(Math.max(0.203, point.x - thickness), point.y));
  }
  points.push(new THREE.Vector2(0.26, 0.074), new THREE.Vector2(0.001, 0.074));
  return new THREE.SplineCurve(points).getPoints(points.length * 4);
}

export function createVase(kind: VaseKind, color: string) {
  const vase = new THREE.Group();
  vase.name = `${kind}-vase`;
  const glass = kind === "glass",
    ribbed = kind === "ribbed",
    clay = kind === "terracotta";
  const tint = new THREE.Color(color);
  const curve = section(kind);
  const body = new Surface();
  const lip = curve.findIndex((v) => v.y >= 1.158);
  // Follow the physical length of the profile. The lip has many more
  // vertices per centimetre than the belly of a thrown vase.
  const distances = [0];
  for (let i = 1; i < curve.length; i++)
    distances.push(distances[i - 1] + curve[i].distanceTo(curve[i - 1]));
  const vCoordinates = distances.map((d) => (d - 0.27) / (distances[lip] - 0.27));
  const biscuit = new THREE.Color(clay ? "#ae6145" : "#b59977");
  const glaze = new THREE.Color("#fffaeb");
  const aqua = new THREE.Color("#e1faf5");
  body.patch(
    origin,
    identity,
    ribbed ? 240 : 128,
    curve.length - 1,
    (p, c, u, t) => {
      const row = Math.round(t * (curve.length - 1));
      const { x, y } = curve[row];
      const a = u * PI;
      const inside = row > lip + 4;
      let r = x;
      c.copy(tint);
      if (glass) {
        r += 0.0013 * cos(15 * a + y * 0.21) * Math.max(0, sin(y * 2.704));
        c.lerp(aqua, 0.71);
        if (y < 0.045 || y > 1.123) c.multiplyScalar(0.72);
      } else {
        const relief = Math.min(1, Math.max(0, (y - 0.045) * 9));
        const throwLine = 0.55 * sin(y * 162) + 0.45 * sin(y * 235 + 0.35 * sin(a * 2));
        if (ribbed) {
          const flute = cos(24 * a + 0.17 * sin(y * PI));
          r += (0.013 * flute - 0.003 * flute * flute) * relief;
          c.multiplyScalar(0.964 + 0.051 * flute);
        } else {
          r +=
            relief *
            ((clay ? 0.00132 : 0.00083) * throwLine +
              0.0021 * sin(3 * a + y * 4) +
              0.0013 * cos(5 * a - y * 6));
          c.multiplyScalar(1 + 0.014 * throwLine);
        }
        if (!inside && y < 0.05) c.lerp(biscuit, 0.66);
        if (clay && !inside) {
          for (const band of [0.791, 0.82, 1.081]) {
            const groove = Math.exp(-(((y - band) / 0.008) ** 2));
            r -= 0.005 * groove;
            c.multiplyScalar(1 - 0.27 * groove);
          }
        }
        if (inside) c.multiplyScalar(0.16 + 0.57 * Math.exp((y - 1.16) * 10));
        if (y > 1.12) c.lerp(glaze, (y - 1.12) * (clay ? 3 : 6));
        c.multiplyScalar(0.76 + 0.24 * Math.min(1, Math.max(0, y * 5)));
      }
      p.set(r * sin(a), Math.max(0, y), r * cos(a));
    },
    true,
    vCoordinates,
  );
  if (clay) {
    for (const side of [-1, 1]) {
      const handle = [
        [0.221, 1.035],
        [0.383, 1.08],
        [0.484, 1.032],
        [0.486, 0.916],
        [0.408, 0.82],
      ];
      body.tube(
        handle.map(([x, y]) => new THREE.Vector3(x * side, y, 0)),
        0.042,
        0.053,
        tint,
        26,
        14,
      );
    }
  }
  const grain = glass ? null : texture(clay ? "clay" : "stoneware");
  if (grain) {
    grain.wrapS = THREE.RepeatWrapping;
    grain.wrapT = THREE.MirroredRepeatWrapping;
  }
  const material = new THREE.MeshPhysicalMaterial({
    name: `vase-${kind}`,
    vertexColors: true,
    roughness: glass ? 0.009 : clay ? 0.89 : ribbed ? 0.21 : 0.52,
    map: grain,
    bumpMap: grain,
    bumpScale: clay ? 0.185 : ribbed ? 0.019 : 0.091,
    transmission: glass ? 1 : 0,
    thickness: glass ? 0.054 : 0,
    ior: glass ? 1.49 : 1.47,
    clearcoat: ribbed ? 0.46 : kind === "ceramic" ? 0.12 : 0,
    clearcoatRoughness: ribbed ? 0.22 : 0.39,
  });
  if (grain) material.color.setScalar(1.275);
  if (glass) smokedGlass(material);
  const shell = body.addTo(vase, material);
  shell.castShadow = !glass;
  return vase;
}
