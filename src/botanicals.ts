import * as THREE from "three";
import { Bloom } from "./blooms";
import { foliage } from "./foliage";
import { tissue } from "./materials";
import { identity, origin, radial, random, TAU, turn, UP } from "./surfaces";
import { atRim, formOf, ROOT_Y, shootVector } from "./composition";
import type { FlowerKind, Stem } from "./catalog";

function flowerHead(kind: FlowerKind, color: THREE.Color, seed: number) {
  const bloom = new Bloom(seed, color, formOf(kind, seed));
  const rng = random(seed + 711);
  let inset = 0;
  if (kind === "rose") {
    bloom.rose();
    inset = 0.231;
  } else if (kind === "tulip") {
    bloom.tulip();
    inset = 0.186;
  } else if (kind === "cosmos") {
    inset = bloom.daisy(origin, identity, 0.215 + rng() * 0.047, true);
  } else if (kind === "hydrangea") {
    bloom.hydrangea();
    inset = 0.146;
  } else if (kind === "anemone") {
    bloom.anemone();
    inset = 0.073;
  } else if (kind === "gypsophila") {
    bloom.gypsophila();
    inset = 0.46;
  } else if (kind === "chamomile") {
    inset = 0.37;

    const style = bloom.form;
    const foot = new THREE.Vector3(0, -inset, 0);
    const green = new THREE.Color("#72903d");
    const count = [6, 8, 5, 7][style] + Math.floor(rng() * 2);
    const angle = rng() * TAU;
    const axis = radial(angle + 1.09, 0.031, -0.198);
    bloom.details.tube([foot, axis, origin], 0.0051, 0.0031, green);
    const bosses = [foot, axis];
    const spread = [0.263, 0.242, 0.149, 0.223][style];
    const drop = [0.164, 0.242, 0.272, 0.184][style];
    const buds = style === 2 ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const a = i * 2.4 + angle + 0.318 * rng();
      const r = spread * (0.64 + rng() * 0.57);
      const end = i === 0 ? origin : radial(a, r, 0.074 - drop * rng() - r * 0.27);
      if (i > 0) {
        // The small heads grow on forks at different heights, including
        // secondary forks on the first branches of the spray.
        const junction = bosses[i > 3 && style === 1 ? i - 2 : i % 2];
        const middle = junction
          .clone()
          .lerp(end, 0.49)
          .add(radial(a - 0.45, 0.046, -0.037));
        bosses.push(middle);
        bloom.details.tube([junction, middle, end], 0.0041, 0.0028, green);
      }
      const facing = turn(0.33 + rng() * 0.805, a, 0.31 * rng());
      const size = 0.076 + 0.038 * rng();
      if (i >= count - buds) bloom.bud(end, facing, size * 0.29);
      else bloom.daisy(end, facing, size, false);
    }
  }
  return { bloom, inset };
}

export class Flower extends THREE.Group {
  readonly head = new THREE.Group();
  private readonly shoot = new THREE.Group();
  private readonly lower: THREE.Mesh;
  private readonly radius: number;
  private readonly cut: THREE.Vector3;
  private readonly inset: number;
  private readonly nod: THREE.Vector3;
  private pose = "";

  constructor(kind: FlowerKind, color: string, seed: number) {
    super();
    this.name = kind;
    this.head.name = "Bloom";
    this.shoot.name = "Foliage";
    const rng = random(seed + 37);
    const pigment = new THREE.Color(color);
    const { bloom, inset } = flowerHead(kind, pigment, seed);
    this.inset = inset;
    const { leaves, stalk, radius, tint } = foliage(kind, pigment, seed, bloom.form);
    const matte = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.74,
      side: THREE.DoubleSide,
    });
    const upright = ["tulip", "eucalyptus", "hydrangea", "gypsophila"].includes(kind);
    this.nod = new THREE.Vector3(
      (rng() - 0.5) * (upright ? 0.54 : 1.22),
      upright ? 0.35 : -0.035,
      upright ? 0.04 + rng() * 0.14 : kind === "chamomile" ? 0.38 : 0.058 + rng() * 0.98,
    );
    this.head.scale.setScalar(0.846 + 0.279 * rng());
    this.cut = radial(rng() * TAU, 0.112 * rng(), 0.079 + 0.042 * rng() ** 2);
    if (!bloom.petals.empty) {
      // Lower seed bits describe the bloom's form. Vary the grain independently.
      const pattern = kind === "rose" && rng() < 0.5 ? "apricot" : kind;
      bloom.petals.addTo(this.head, tissue(pattern));
    }
    if (!bloom.details.empty) bloom.details.addTo(this.head, matte);
    leaves.addTo(this.shoot, tissue(kind === "eucalyptus" ? kind : "leaf"));
    stalk.addTo(this.shoot, matte);
    // The part below the rim is visible through the smoked glass vase.
    this.radius = radius;
    this.lower = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.MeshStandardMaterial({ color: tint, roughness: 0.74, vertexColors: true }),
    );
    this.lower.castShadow = this.lower.receiveShadow = true;
    this.lower.name = "Cut stem";
    this.add(this.lower, this.shoot, this.head);
  }

  place(stem: Pick<Stem, "x" | "z" | "height" | "rotation" | "tilt">) {
    const { x, z, height, rotation, tilt } = stem;
    const pose = [x, z, height, rotation, tilt].join("/");
    if (pose === this.pose) return;
    this.pose = pose;
    this.position.set(x, ROOT_Y, z);
    const direction = shootVector(stem);
    this.head.position.copy(direction);
    direction.normalize();

    // Guide every stem through the opening, including at the most extreme
    // tilt and position. Only the section above the lip fans out.
    const collar = atRim(x, z, direction);
    const foot = new THREE.Vector3(
      this.cut.x - 0.326 * direction.x,
      0,
      this.cut.z - 0.326 * direction.z,
    );
    foot.clampLength(0, 0.24);
    foot.set(foot.x - x, this.cut.y - ROOT_Y, foot.z - z);
    this.shoot.position.copy(collar).sub(this.position);

    // Keep flower heads rigid. Height changes elongate the internodes,
    // preserving the size of the flower and its join with the receptacle.
    const normal = direction.clone().add(this.nod).normalize();
    this.head.quaternion.setFromUnitVectors(UP, normal);
    const joint = this.head.position.clone().addScaledVector(normal, -this.inset * this.head.scale.y);
    const shoot = joint.sub(this.shoot.position);
    this.shoot.scale.y = shoot.length() / 1.2;
    this.shoot.quaternion.setFromUnitVectors(UP, shoot.normalize());

    // Ease the change of direction through the neck, instead of forming a
    // visible elbow just above the rim. Only the moved stem needs a new tube.
    const neck = this.shoot.position;
    const lower = new THREE.CubicBezierCurve3(
      foot,
      foot.clone().lerp(neck, 0.47).addScaledVector(this.cut, 0.48),
      neck.clone().addScaledVector(shoot, -0.092),
      neck.clone().addScaledVector(shoot, 0.008),
    );
    const tube = new THREE.TubeGeometry(lower, 14, this.radius, 8, false);
    const colors = new THREE.BufferAttribute(new Float32Array(tube.attributes.position.count * 3), 3);
    for (let i = 0; i < colors.count; i++) {
      // The heel of the vase shades the angled cut. Stems seen through the
      // water retain a pale central fibre and narrow, darker longitudinal ribs.
      const { uv, position } = tube.attributes;
      const angle = TAU * uv.getY(i);
      const t = uv.getX(i);
      const fiber = Math.sin(angle + this.cut.x * 26);
      const light = 0.66 + 0.11 * fiber + 0.32 * Math.sin(t * Math.PI) + 0.075 * Math.cos(3 * angle);
      if (t === 0) position.setY(i, position.getY(i) + this.radius * (0.68 + fiber * 0.84));
      colors.setXYZ(i, light, light, light * (1.025 + 0.066 * fiber));
    }
    tube.setAttribute("color", colors);
    this.lower.geometry.dispose();
    this.lower.geometry = tube;
    this.updateMatrixWorld(true);
  }
}

export function createFlower(kind: FlowerKind, color: string, seed: number) {
  return new Flower(kind, color, seed);
}
