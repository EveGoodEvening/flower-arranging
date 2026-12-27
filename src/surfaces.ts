import * as THREE from "three";

export const { sin, cos, PI, abs, pow, sqrt } = Math;
export const TAU = 2 * PI;
export const UP = new THREE.Vector3(0, 1, 0);
export const origin = new THREE.Vector3();
export const identity = new THREE.Quaternion();
export type Random = () => number;

export function random(seed: number): Random {
  let value = seed | 0;
  return () => {
    value += 0x6d2b79f5;
    let n = value;
    n = Math.imul(n ^ (n >>> 15), n | 1);
    n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

export function radial(angle: number, radius: number, height: number) {
  return new THREE.Vector3(sin(angle) * radius, height, cos(angle) * radius);
}

export function turn(open: number, angle: number, twist = 0, parent = identity) {
  return new THREE.Quaternion()
    .setFromEuler(new THREE.Euler(open, angle, twist, "YXZ"))
    .premultiply(parent);
}

type Patch = (point: THREE.Vector3, color: THREE.Color, u: number, t: number) => void;

// Append all patches of the same material directly to one indexed mesh. No
// intermediate geometry per floret, leaf vein or grain of pollen.
export class Surface {
  private positions: number[] = [];
  private colors: number[] = [];
  private uv: number[] = [];
  private indices: number[] = [];
  private seams: number[] = [];

  // Sample a different part of the specimen for each individual petal.
  // Keep the basal attachment at the bottom, and leaf midribs centred.
  constructor(
    private readonly grain?: Random,
    private readonly midrib = false,
  ) {}

  patch(
    center: THREE.Vector3,
    frame: THREE.Quaternion,
    columns: number,
    rows: number,
    evaluate: Patch,
    closed = false,
    vCoordinates?: number[],
  ) {
    const point = new THREE.Vector3();
    const color = new THREE.Color();
    const sample = closed ? undefined : this.grain;
    const flip = sample && sample() < 0.5;
    const breadth = sample ? 1 - sample() * (this.midrib ? 0.09 : 0.23) : 1;
    const inset = sample && !this.midrib ? (1 - breadth) * sample() : (1 - breadth) * 0.5;
    const heel = sample ? sample() * 0.072 : 0;
    const length = sample ? 1 - heel - sample() * 0.04 : 1;
    for (let j = 0; j <= rows; j++) {
      if (closed) this.seams.push(this.positions.length / 3, this.positions.length / 3 + columns);
      for (let i = 0; i <= columns; i++) {
        const a = this.positions.length / 3;
        const u = i / columns,
          t = j / rows;
        evaluate(point, color, 2 * u - 1, t);
        point.applyQuaternion(frame).add(center);
        this.positions.push(point.x, point.y, point.z);
        this.colors.push(color.r, color.g, color.b);
        this.uv.push(inset + (flip ? 1 - u : u) * breadth, vCoordinates?.[j] ?? heel + t * length);
        if (j === rows || i === columns) continue;
        const b = a + columns + 1;
        this.indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }

  tube(
    points: THREE.Vector3[],
    radius: number,
    tip: number,
    tint: THREE.Color,
    segments = 8,
    sides = 6,
  ) {
    const path = new THREE.CatmullRomCurve3(points);
    const axis = new THREE.Quaternion(),
      tangent = new THREE.Vector3();
    const prev = UP.clone(),
      step = new THREE.Quaternion();
    const at = new THREE.Vector3();
    this.patch(
      origin,
      identity,
      sides,
      segments,
      (p, c, u, t) => {
        if (u === -1) {
          path.getPoint(t, at);
          path.getTangent(t, tangent);
          // Transport the last section along the curve. Turning back down
          // through -Y (a pot handle) otherwise flips the whole ring.
          axis.premultiply(step.setFromUnitVectors(prev, tangent));
          prev.copy(tangent);
        }
        const r = radius + (tip - radius) * t;
        p.set(sin(u * PI) * r, 0, cos(u * PI) * r)
          .applyQuaternion(axis)
          .add(at);
        c.copy(tint).multiplyScalar((0.73 + 0.33 * t) * (1 + 0.076 * cos(PI * u * 3)));
      },
      true,
    );
  }

  oval(
    at: THREE.Vector3,
    frame: THREE.Quaternion,
    radius: number,
    height: number,
    tint: THREE.Color,
    sides = 8,
    rows = 5,
  ) {
    this.patch(
      at,
      frame,
      sides,
      rows,
      (p, c, u, t) => {
        const r = radius * Math.max(0.001, sin(t * PI));
        p.set(sin(u * PI) * r, -height * cos(t * PI), cos(u * PI) * r);
        c.copy(tint).multiplyScalar(0.48 + 0.65 * t);
      },
      true,
    );
  }

  addTo(parent: THREE.Object3D, material: THREE.Material) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    geometry.setIndex(this.indices);
    geometry.computeBoundingBox();
    geometry.computeVertexNormals();
    const normal = geometry.getAttribute("normal");
    const a = new THREE.Vector3(),
      b = new THREE.Vector3();
    for (let k = 0; k < this.seams.length; k += 2) {
      const first = this.seams[k],
        last = this.seams[k + 1];
      a.fromBufferAttribute(normal, first).add(b.fromBufferAttribute(normal, last)).normalize();
      normal.setXYZ(first, a.x, a.y, a.z);
      normal.setXYZ(last, a.x, a.y, a.z);
    }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  get empty() {
    return this.indices.length === 0;
  }
}

export function disposeObject(object: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  object.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    geometries.add(child.geometry);
    for (const material of Array.isArray(child.material) ? child.material : [child.material])
      materials.add(material);
  });
  for (const material of materials) {
    for (const value of Object.values(material))
      if (value instanceof THREE.Texture) textures.add(value);
    material.dispose();
  }
  for (const geometry of geometries) geometry.dispose();
  for (const map of textures) map.dispose();
}
