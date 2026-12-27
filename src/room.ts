import * as THREE from "three";
import { disposeObject, PI, random, sin, Surface, turn } from "./surfaces";
import { formOf } from "./composition";
import { imageUrl } from "./images";
import { tissue } from "./materials";
import type { Arrangement, FlowerKind, Stem } from "./catalog";

export const PALETTES = {
  linen: { background: "#f0e9df", wall: "#ffffff", table: "#fffefd", light: "#fff1da" },
  sage: { background: "#e1e6df", wall: "#d0e7dc", table: "#ededeb", light: "#f2faff" },
  rose: { background: "#eeddd4", wall: "#ffdad7", table: "#ffe6de", light: "#ffe5d4" },
};

// Broad softboxes and a mullioned window provide continuous highlights as
// the vase turns. The environment is built once, shared by every camera.
export function reflections(renderer: THREE.WebGLRenderer) {
  const room = new THREE.Scene();
  room.background = new THREE.Color("#585754");
  function panel(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    light: number,
    color: string,
  ) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(light) }),
    );
    mesh.position.set(x, y, z);
    room.add(mesh);
  }
  for (const z of [-1.6, 0.2, 2]) {
    for (const y of [-0.52, 2.4]) panel(-3.1, y, z, 0.04, 2.73, 1.68, 6.3, "#fff6e8");
  }
  panel(3, 1, -2, 0.06, 5, 1.2, 3.2, "#f7fbff");
  panel(2.7, 0.3, 2, 0.06, 4, 0.58, 1.8, "#fff8ed");
  panel(0, -2, 0, 9, 0.06, 9, 0.68, "#dfc7a6");
  panel(0, 4, 0, 7, 0.06, 6, 1.28, "#f7faff");
  panel(0.4, 0, -3, 7, 6, 0.06, 0.62, "#fff1dd");
  const generator = new THREE.PMREMGenerator(renderer);
  try {
    return generator.fromScene(room, 0.01, 0.1, 15, { size: 128 });
  } finally {
    generator.dispose();
    disposeObject(room);
  }
}

export function lights(parent: THREE.Object3D, shadows: boolean) {
  const sky = new THREE.HemisphereLight("#fffefa", "#cbab88", 0.51);
  const key = new THREE.DirectionalLight("#fff1da", 3.83);
  key.position.set(-4.6, 6.45, 3.7);
  key.target.position.set(0, 1.25, 0);
  key.castShadow = shadows;
  key.shadow.mapSize.set(1536, 1536);
  Object.assign(key.shadow.camera, {
    left: -2.35,
    right: 2.35,
    bottom: -2.28,
    top: 2.49,
    near: 0.5,
    far: 13,
  });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias = 0.003;
  key.shadow.bias = -0.00023;
  key.shadow.intensity = 0.82;
  const rim = new THREE.DirectionalLight("#ffefd6", 1.24);
  rim.position.set(1.7, 2.7, -4.5);
  parent.add(sky, key, key.target, rim);
  return key;
}

// The Cycles plates are 8 world units wide. Ease the UVs near the
// periphery, so a wide screen doesn't mirror the window or the branch
// casting its shadow. The hem follows the folds in render_studio.py.
function panel(width: number, height: number, curtain = false) {
  const mesh = new THREE.PlaneGeometry(width, height, curtain ? 208 : 96, 18);
  const position = mesh.getAttribute("position");
  const uv = mesh.getAttribute("uv");
  function edge(x: number) {
    return x <= 2.98 ? x : 2.98 + 1.02 * Math.tanh((x - 2.98) / 1.02);
  }
  for (let k = 0; k < position.count; k++) {
    // Concentrate the subdivisions in the visible 8 m of the room.
    let x = (position.getX(k) * 2) / width;
    x = x * 4.12 + Math.sign(x) * (width * 0.5 - 4.12) * Math.abs(x) ** 17;
    const y = position.getY(k) + height * 0.5;
    const sx = edge(Math.abs(x)) * Math.sign(x);
    let z = 0;
    let v = y / height;
    if (curtain) {
      const t = y / 5.3;
      const u = (sx + 4.7 - 0.15 * Math.sin(t * 4 - 1)) / 3.21;
      const a = u * 51 + 0.8 * sin(u * 11 + t * 3) + 0.5 * sin(u * 7 - t * 5);
      const veil = 1 - THREE.MathUtils.smoothstep(u, 0.974, 1.012);
      z = veil * (0.29 - 0.145 * sin(a) - 0.038 * sin(2 * a + 0.35) - 0.04 * Math.cos(4 * t + 10 * u));
      v = edge(y) / 4;
    }
    position.setXYZ(k, x, y - height * 0.5, z);
    uv.setXY(k, 0.5 + sx / 8, v);
  }
  return new THREE.Mesh(mesh, new THREE.MeshBasicMaterial({ toneMapped: false }));
}

const spots = [
  [-0.779, 0.245, -0.937, 0.246, 0.112],
  [0.72, 0.283, 2.17, 0.216, 0.09],
  [-1.04, -0.118, 0.463, 0.158, 0.068],
];

// A few loose petals share the bouquet's pigments. The curled edges cast
// their own contact shadows, even looking straight down at the table.
function scatter(parent: THREE.Group, stems: Stem[], contacts: THREE.Vector3[]) {
  disposeObject(parent);
  parent.clear();
  const sheets = new Map<FlowerKind, Surface>();
  const cream = new THREE.Color("#fff3cd");
  stems.forEach(({ kind, color, seed }, i) => {
    const sheet = sheets.get(kind) ?? new Surface();
    sheets.set(kind, sheet);
    const [sx, sz, heading, h, w] = spots[i];
    const rng = random(seed + 272);
    const x = sx + (rng() - 0.5) * 0.22;
    const z = sz + (rng() - 0.5) * 0.41;
    const angle = heading + (rng() - 0.5) * 2.8;
    const tulip = kind === "tulip",
      cosmos = kind === "cosmos";
    const length = h * (0.86 + 0.28 * rng()) * (tulip ? 1.37 : cosmos ? 0.78 : 1);
    const radius = w * (0.91 + 0.21 * rng()) * (cosmos ? 0.55 : 1);
    const curl = 0.55 + 0.91 * rng();
    const skew = 0.46 * (rng() - 0.5);
    contacts[i].set(x, -z, radius);
    const tint = new THREE.Color(color);
    sheet.patch(new THREE.Vector3(x, 0, z), turn(0, angle), 24, 18, (p, c, param, t) => {
      const u = sin((PI * param) / 2);
      const width = 0.094 + sin((tulip ? 2.98 : cosmos ? 2.02 : 2.64) * t) ** (tulip ? 0.55 : 0.78);
      const fold = (u + skew) ** 2 * (0.41 + 0.22 * sin(4 * t + angle));
      const lip = (0.19 + 0.083 * sin(u * 5 + angle)) * t ** 4;
      const notch = (cosmos ? sin(9.3 * u + angle) * 0.072 : 0.046 * sin(5 * u + angle)) * t ** 5;
      p.set(
        radius * (u * width + skew * t ** 2),
        radius * curl * (fold * width + lip + 0.75 * (0.32 - t) ** 2),
        length * (t - 0.169 * param * param * t ** 4 - 0.5 + notch),
      );
      c.copy(tint)
        .lerp(cream, 0.29 * t ** 3)
        .multiplyScalar(0.62 + 0.45 * t);
    });
  });
  for (const [kind, sheet] of sheets) sheet.addTo(parent, tissue(kind));
}

function shadowCatcher() {
  const material = new THREE.ShadowMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    color: "#3d281c",
  });
  const foot = { value: 0.285 };
  const glass = { value: false };
  const petals = { value: 0 };
  const contacts = spots.map(([x, z, , , radius]) => new THREE.Vector3(x, -z, radius));
  // Sample a wider patch of the light's depth map for distant blockers,
  // keeping the foot firmly planted and leaf shadows soft on the oak.
  material.onBeforeCompile = (shader) => {
    shader.uniforms.foot = foot;
    shader.uniforms.glass = glass;
    shader.uniforms.petals = petals;
    shader.uniforms.contacts = { value: contacts };
    shader.vertexShader =
      "varying vec2 tablePos;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n tablePos = position.xy;",
      );
    shader.fragmentShader =
      `
      varying vec2 tablePos;
      uniform float foot;
      uniform bool glass;
      uniform int petals;
      uniform vec3 contacts[3];
    ` +
      shader.fragmentShader.replace(
        "gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );",
        `
      float dist = length(tablePos);
      float ao = .45 * (1.0 - smoothstep(foot - .035, foot + .082, dist))
                 + .23 * exp(-4.0 * dist * dist);
      float shade = 0.0;
      #if NUM_DIR_LIGHT_SHADOWS > 0
        vec3 p = vDirectionalShadowCoord[0].xyz / vDirectionalShadowCoord[0].w;
        p.z -= .0002;
        if (min(p.x, p.y) > 0.0 && max(p.x, p.y) < 1.0) {
          float radius = .001 + .025 * smoothstep(.18, 2.14, dist);
          vec2 offset = vec2(1.0, 0.0);
          for (int j = 0; j < 32; j++) {
            vec2 sampleUv = p.xy + radius * sqrt((float(j) + .25) / 32.0) * offset;
            float depth = unpackRGBAToDepth(texture2D(directionalShadowMap[0], sampleUv));
            shade += step(depth, p.z) * (.44 - .16 * smoothstep(.04, .28, p.z - depth));
            offset = mat2(-.73737, .67549, -.67549, -.73737) * offset;
          }
          shade /= 32.0;
        }
      #endif
      for (int i = 0; i < 3; i++) {
        if (i >= petals) break;
        float delta = distance(tablePos, contacts[i].xy) / contacts[i].z;
        ao += .31 * exp(-1.85 * delta * delta);
      }
      vec3 tint = color;
      if (glass) {
        // A soft translucent shadow and the arc of light focused by water.
        vec2 axis = normalize(vec2(4.6, 3.7));
        float x = dot(axis, tablePos);
        float y = dot(vec2(axis.y, -axis.x), tablePos);
        float ripple = sin(x * 13. + y * 23.) + .42 * cos(x * 34. + y * 29.);
        float arc = length(vec2(x - .46, 1.46 * y)) + .013 * ripple;
        float sparkle = .34 + .16 * sin(38. * y + x * 14.) + .08 * sin(62. * y);
        float light = sparkle * exp(-1680. * pow(abs(arc - .316), 2.))
          + .17 * exp(-663. * pow(abs(arc + .043 * ripple - .254), 2.))
          + .16 * exp(-89. * pow(abs(arc - .261), 2.));
        light *= smoothstep(.21, .5, x) * smoothstep(.12, .29, dist);
        shade += .195 * (1.0 - smoothstep(.29, .385, abs(y)))
                      * smoothstep(-.05, .23, x) * (1.0 - smoothstep(.68, 1.17, x));
        shade = mix(shade, .61, light);
        tint = mix(tint, vec3(1., .967, .861), smoothstep(.0, .42, light));
      }
      gl_FragColor = vec4(tint, min(.84, ao + shade * (1.0 - ao)));
      `,
      );
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(10, 4.8), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -0.001;
  mesh.receiveShadow = true;
  return { mesh, foot, glass, petals, contacts };
}

export class Room extends THREE.Group {
  private readonly wall = panel(40, 12, true);
  private readonly oak = panel(40, 24);
  private readonly shadow = shadowCatcher();
  private readonly key = lights(this, true);
  readonly petals = new THREE.Group();
  private pigments = "";
  readonly ready: Promise<void>;

  constructor() {
    super();
    this.wall.position.set(0, 5.995, -2.4);
    this.oak.rotation.x = -Math.PI / 2;
    this.oak.position.set(0, -0.005, 9.6);
    this.add(this.wall, this.oak, this.shadow.mesh, this.petals);
    const loader = new THREE.TextureLoader();
    const load = (name: string) => loader.loadAsync(imageUrl("studio", name)).catch(() => null);
    this.ready = Promise.all([load("window"), load("oak")]).then(([wall, oak]) => {
      if (wall) {
        wall.colorSpace = THREE.SRGBColorSpace;
        this.wall.material.map = wall;
        this.wall.material.needsUpdate = true;
      }
      if (oak) {
        oak.colorSpace = THREE.SRGBColorSpace;
        oak.wrapT = THREE.MirroredRepeatWrapping;
        oak.repeat.y = 3;
        oak.offset.y = -2;
        oak.anisotropy = 8;
        this.oak.material.map = oak;
        this.oak.material.needsUpdate = true;
      }
    });
  }

  update(arrangement: Arrangement) {
    const palette = PALETTES[arrangement.background];
    this.wall.material.color.set(palette.wall);
    this.oak.material.color.set(palette.table);
    if (!this.wall.material.map) this.wall.material.color.multiply(new THREE.Color("#e4dace"));
    if (!this.oak.material.map) this.oak.material.color.multiply(new THREE.Color("#dfc8af"));
    this.key.color.set(palette.light);
    this.shadow.foot.value = { ceramic: 0.285, terracotta: 0.29, glass: 0.334, ribbed: 0.257 }[
      arrangement.vase
    ];
    this.shadow.glass.value = arrangement.vase === "glass";
    const stems = arrangement.stems.filter(
      ({ kind, seed }) => kind === "anemone" || (kind === "rose" && formOf(kind, seed) !== 1),
    );
    if (stems.length < spots.length) {
      stems.push(
        ...arrangement.stems.filter(
          ({ kind, seed }) =>
            (kind === "cosmos" && formOf(kind, seed) !== 3) ||
            (kind === "tulip" && formOf(kind, seed) === 1),
        ),
      );
    }
    stems.length = Math.min(stems.length, spots.length);
    const pigments = stems.map((stem) => stem.kind + stem.seed + stem.color).join();
    if (this.pigments !== pigments) {
      this.shadow.petals.value = stems.length;
      this.pigments = pigments;
      scatter(this.petals, stems, this.shadow.contacts);
    }
  }

  dispose() {
    this.key.shadow.dispose();
  }
}
