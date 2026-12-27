import { Color, Quaternion, Vector3 } from "three";
import { rose } from "./rose";
import {
  abs,
  cos,
  identity,
  origin,
  PI,
  pow,
  radial,
  random,
  sin,
  sqrt,
  Surface,
  TAU,
  turn,
  UP,
} from "./surfaces";
import type { Random } from "./surfaces";

const spiral = PI * (3 - sqrt(5));
const sepal = new Color("#657a39");
const ivory = new Color("#fff9e6");

export class Bloom {
  readonly petals: Surface;
  readonly details = new Surface();

  private readonly rng: Random;
  private readonly maturity: number;

  constructor(
    seed: number,
    private readonly pigment: Color,
    readonly form: number,
  ) {
    this.rng = random(seed);
    this.petals = new Surface(random(seed + 1747));
    this.maturity = random(seed + 3031)();
  }

  private receptacle(at: Vector3, frame: Quaternion, size: number, count: number) {
    // The receptacle widens from the stalk into the five to eight lobes
    // supporting the petals. Continue its ribs along the folded sepals.
    const stalk = new Color("#819140");
    this.details.patch(
      at,
      frame,
      count * 5,
      9,
      (p, c, u, t) => {
        const a = PI * u;
        const rib = cos(count * a - 0.42 * t);
        const r = size * (0.12 + 0.31 * sin(2.42 * t)) * (1 + 0.059 * rib * t);
        p.set(sin(a) * r, size * (0.751 * t - 0.548), cos(a) * r);
        c.copy(stalk)
          .lerp(sepal, t)
          .multiplyScalar(0.78 + 0.14 * rib * t);
      },
      true,
    );
  }

  private calyx(at: Vector3, frame: Quaternion, size: number, count: number) {
    this.receptacle(at, frame, size, count);
    const tip = new Color("#4c6327");
    for (let i = 0; i < count; i++) {
      const a = (i * TAU) / count;
      const curl = this.rng();
      const q = turn(1.11 + 0.55 * curl, a + 0.192 * sin(i * 5), (curl - 0.4) * 0.54, frame);
      const length = size * (0.88 + this.rng() * 0.42);
      this.details.patch(at, q, 8, 12, (p, c, u, t) => {
        const w = size * (0.254 * (1 - t) + 0.046 * sin(t * TAU) + 0.003);
        const ridge = abs(u) * (1 - t) * 0.108;
        p.set(
          w * u + size * 0.083 * t * sin(4 * t + a),
          t * length,
          size * (0.204 * sin(PI * t) + (0.61 * curl - 0.087) * t * t + ridge),
        );
        c.copy(tip)
          .lerp(sepal, 0.74 * t)
          .multiplyScalar(0.77 + 0.22 * t + 0.21 * (1 - abs(u)) ** 6);
      });
    }
  }

  rose() {
    const closed = this.form === 1 ? 1 - this.maturity : 0;
    rose(this.petals, this.details, this.pigment, this.form, this.rng, this.maturity);
    if (closed > 0.28) {
      // On a young bud the sepals still follow the lower part of the cup.
      const base = new Vector3(0, -0.168, 0);
      this.receptacle(base, identity, 0.132, 5);
      for (let i = 0; i < 5; i++) {
        const q = turn(0, 1.257 * i + 0.29 * this.rng());
        const height = -0.058 + 0.21 * closed + 0.073 * this.rng();
        const reach = 0.164 + this.rng() * 0.047 - closed * 0.074;
        this.details.patch(base, q, 6, 12, (p, c, u, t) => {
          const w = 0.045 * (1.01 - t) * (1 + sin(PI * t));
          p.set(
            u * w + 0.017 * t * t,
            t * height + 0.029 * sin(PI * t),
            0.017 + reach * t + 0.046 * sin(PI * t) - 0.21 * u * u * w,
          );
          c.copy(sepal).multiplyScalar(0.56 + 0.48 * t + 0.1 * (1 - abs(u)));
        });
      }
      return;
    }
    this.calyx(new Vector3(0, -0.168, 0), identity, 0.132, 5);
  }

  tulip() {
    const { rng, pigment } = this;
    const base = new Vector3(0, -0.186, 0);
    // Two alternating sets of three tepals, with independently unfurling
    // outer tips. The narrow buds retain the same internal anatomy.
    const { form } = this;
    const opening = [0.096, 0.172, 0.017, 0.124][form] + rng() * 0.039 + 0.029 * this.maturity;
    const length = [0.409, 0.377, 0.433, 0.466][form] * (0.92 + 0.16 * rng());
    const girth = [0.17, 0.165, 0.109, 0.134][form] + 0.011 * this.maturity;
    const rotation = rng() * TAU;
    const basal = new Color("#cfd465");
    const pistil = new Color("#a6a354");
    this.details.oval(base, identity, 0.027, 0.022, sepal, 12, 6);
    this.details.oval(new Vector3(0, -0.056, 0), identity, 0.019, 0.125, pistil);
    for (let i = 0; i < 6; i++) {
      const a = (i * PI) / 3 + rotation + 0.177 * (rng() - 0.5);
      const inside = i % 2 === 0;
      const height = length + 0.047 * (rng() - 0.38) + (inside ? 0.017 : 0);
      const bulge = girth - (inside ? 0.032 : 0) + rng() * 0.007;
      const flare =
        (inside ? 0.006 : 0.027) + (form === 1 || form === 3 ? 0.085 * rng() : 0.013 * rng());
      const tipRadius = (inside ? 0.74 : 1) * opening + 0.017 * rng();
      const point = form === 3 ? 0.153 + 0.051 * rng() : 0.034 + 0.05 * rng();
      const twist = (rng() - 0.5) * 0.32;
      const width = 0.867 + 0.156 * rng();
      const tint = pigment.clone().multiplyScalar(0.9 + 0.16 * rng());
      const phase = rng() * TAU;
      const shade = new Color(1, 0.63, 0.62);
      this.petals.patch(base, turn(0, a), 32, 26, (p, c, param, v) => {
        // Shorter fibres on the flank end lower on the *same* curved
        // surface. Pulling down only the rim leaves sharp triangular flaps.
        const u = sin((PI * param) / 2);
        const edge = u * u;
        const shoulder = 1 - cos((PI * param) / 2);
        const cut = (point * edge + 0.045 * shoulder + 0.019 * u + 0.006 * sin(7 * u + phase)) / height;
        const t = v * (1 - cut);
        const lip = t ** 6;
        const arc =
          u * (width + 0.067 * sin(t * PI) - (form === 3 ? 0.32 : 0.093) * t ** 3) + twist * t;
        const vein = 0.0023 * cos(9 * u + phase) + 0.0013 * cos(19 * u + 0.3);
        const r =
          0.012 +
          bulge * pow(sin(t * 2.92), 0.66) +
          (tipRadius - 0.052 + 0.016 * sin(2 * a + rotation)) * t ** 3 +
          flare * lip * (1 - 0.31 * edge + 0.195 * sin(3 * u + phase)) +
          0.007 * sin(5 * t + phase) * t +
          (vein - (inside ? 0.017 : 0.0075) * edge + 0.004 * u) * sin(t * 2.65);
        const y = height * t - lip * (0.44 * flare + 0.013 * sin(3 * u + phase));
        p.set(sin(arc) * r, y, cos(arc) * r);
        const flame = (0.5 + 0.5 * cos(9 * u + 2 * t + phase)) * (0.023 + 0.068 * this.maturity);
        c.copy(tint)
          .multiply(shade)
          .lerp(tint, t)
          .lerp(basal, 0.63 * (1 - t) ** 6)
          .lerp(ivory, flame + 0.21 * v ** 5 + 0.19 * edge ** 4)
          .multiplyScalar(0.7 + 0.31 * t + 0.06 * cos(15 * u));
      });
      const tip = radial(a, 0.058, 0.009 + rng() * 0.025);
      this.details.tube([base, radial(a, 0.035, -0.095), tip], 0.006, 0.004, pistil);
      this.details.oval(tip, turn(0.27, a), 0.009, 0.036, new Color("#492f34"));
    }
  }

  bud(at: Vector3, frame: Quaternion, size: number) {
    const pale = new Color("#98aa52");
    this.details.oval(at, frame, size * 0.86, size * 0.76, pale, 10, 6);
    for (let i = 0; i < 10; i++) {
      const a = i * spiral,
        open = 0.5 + this.rng() * 0.47;
      this.petals.patch(at, turn(0, a, 0, frame), 5, 6, (p, c, u, t) => {
        const r = size * (0.71 + 0.21 * sin(t * PI) - 0.59 * t ** 3);
        p.set(size * u * 0.36, size * t * (open - 0.19 * u * u), r - size * 0.12 * u * u);
        c.copy(this.pigment).lerp(pale, (1 - t) ** 2);
      });
    }
  }

  private pollen(center: Vector3, frame: Quaternion, radius: number, cosmos: boolean, age: number) {
    const count = (cosmos ? 116 : 73) + Math.floor(this.rng() * (cosmos ? 51 : 22));
    const yellow = new Color(cosmos ? "#ffc127" : "#ffd442");
    const amber = new Color(cosmos ? "#933e13" : "#c2760e");
    const green = new Color(cosmos ? "#926824" : "#b38925");
    const height = radius * ((cosmos ? 0.193 : 0.32) + 0.241 * this.rng() + age * 0.395);
    this.details.patch(
      center,
      frame,
      18,
      6,
      (p, c, u, t) => {
        const r = radius * cos(1.569 * t);
        p.set(sin(u * PI) * r, height * sin(1.569 * t), cos(u * PI) * r);
        c.copy(amber);
      },
      true,
    );
    for (let i = 0; i < count; i++) {
      const f = sqrt((i + this.rng()) / count);
      const a = i * spiral + 0.153 * this.rng(),
        r = radius * f;
      // The disc opens from its rim inwards. Leave a patch of unopened,
      // shorter buds in young heads, and a taller fringe on older ones.
      const bud = f + 0.051 * sin(4 * a + age) < 0.79 * (1 - age);
      const at = radial(a, r, height * sqrt(1 - f * f) + radius * 0.08 * this.rng())
        .applyQuaternion(frame)
        .add(center);
      const tint = amber
        .clone()
        .lerp(yellow, (0.43 + this.rng() * 0.53) * (cosmos ? 0.1 + f : 0.76 + f * 0.24));
      const size = radius * (cosmos ? 0.093 : 0.119) * (0.76 + 0.5 * this.rng());
      const q = turn(f * 0.75 + 0.343 * (this.rng() - 0.5), a, 0, frame);
      // Daisies have a field of tiny tubular florets. Roll the scalloped
      // lip back into a darker throat rather than ending in a sphere.
      const h = size * (cosmos ? 1.68 + this.rng() : 1.28 + 0.56 * this.rng());
      if (bud) {
        this.details.oval(at, q, size * 0.83, h * 0.65, tint.lerp(green, 0.38 + 0.49 * f), 6, 4);
        continue;
      }
      this.details.patch(
        at,
        q,
        8,
        3,
        (p, c, u, t) => {
          const rim = t > 0.5 && t < 1;
          const tooth = rim ? cos(4 * u * PI) : 0;
          const r = size * (t === 1 ? 0.23 : rim ? 0.94 + 0.112 * tooth : 0.59);
          const y = rim ? h + size * 0.26 * tooth : t === 1 ? 0.59 * h : (t * 3 - 0.71) * size;
          p.set(sin(u * PI) * r, y, cos(u * PI) * r);
          c.copy(tint)
            .lerp(yellow, rim ? 0.196 + 0.094 * tooth : 0)
            .multiplyScalar(rim ? 1.13 : 0.612);
        },
        true,
      );
      if (cosmos && f > 0.62 + 0.21 * this.rng()) {
        at.addScaledVector(new Vector3(0, 1, 0).applyQuaternion(q), 1.96 * size);
        this.details.oval(at, q, 0.75 * size, 0.87 * size, yellow, 5, 3);
      }
    }
  }

  daisy(at: Vector3, frame: Quaternion, size: number, cosmos: boolean) {
    const { rng, pigment } = this;
    const { form } = this;
    const rays = cosmos ? [7, 8, 8, 8, 9][form] : 12 + Math.floor(rng() * 7);
    const count = rays + (cosmos && form === 2 ? 6 : 0);
    const disk = size * (cosmos ? 0.197 + 0.066 * rng() : 0.289 + 0.056 * rng());
    this.calyx(new Vector3(0, -0.32 * disk, 0).applyQuaternion(frame).add(at), frame, disk * 1.64, 7);
    const center = new Vector3(0, 0.041 * size, 0).applyQuaternion(frame).add(at);
    const base = new Color(cosmos ? "#a73758" : "#e2b64a");
    const cup = cosmos
      ? [0.09, 0.369, 0.234, 1.12 - 0.395 * this.maturity, 0.12][form]
      : -0.217 + rng() * 0.89;
    const phase0 = rng() * TAU;
    const opening = 0.18 + 0.37 * rng();
    const age = cosmos
      ? form === 3
        ? 0.1 + 0.42 * this.maturity
        : this.maturity
      : Math.min(1, Math.max(0, 0.59 - cup + 0.46 * this.maturity));
    const trail = phase0 + 1.24 + 3.16 * age;
    for (let j = 0; j < count; j++) {
      const inner = j >= rays;
      const a =
        phase0 + (j * TAU) / (inner ? count - rays : rays) + (cosmos ? 0.252 : 0.167) * (rng() - 0.5);
      const droop = age * (0.5 + 0.5 * cos(a - trail)) ** 6;
      const width =
        size *
        (cosmos ? [0.343, 0.423, 0.351, 0.379, 0.291][form] : 0.152) *
        (0.778 + rng() * 0.386) *
        (inner ? 0.62 : 1);
      const length = size * (0.714 + rng() * 0.271 - 0.082 * droop) * (inner ? 0.677 : 1);
      const start = radial(a, disk * 0.59, 0)
        .applyQuaternion(frame)
        .add(at);
      const spread = cup + (inner ? 0.437 : -0.317 * droop) + 0.196 * sin(a + phase0);
      const q = turn(PI / 2 - spread + (rng() - 0.5) * opening, a, (rng() - 0.5) * 0.49, frame);
      const k = -0.06 + rng() * 0.33 + 0.24 * droop;
      const phase = rng() * TAU;
      const teeth = 2.45 + 0.85 * rng();
      const cut = (cosmos ? (form === 4 ? 0.092 : 0.05) : 0.016) * (0.53 + rng());
      const tilt = 0.17 * (rng() - 0.5);
      const spoon = cosmos ? 0.107 + 0.231 * rng() : 0.153 + 0.118 * sin(phase);
      const tip = cosmos ? [1.91, 2.22, 2.52, 2.24, 1.81][form] : 2.52;
      this.petals.patch(start, q, cosmos ? 24 : 8, cosmos ? 14 : 8, (p, c, u, t) => {
        const lip = t ** 7;
        const edge = u * u;
        const w = width * (0.08 + pow(sin(tip * t), 0.72)) * (1 + 0.118 * sin(phase) * t * u);
        const groove = cos(PI * u * teeth + 0.29 * phase + tilt * 5 * t);
        const notch = cut * groove * (0.42 + 0.58 * (1 - edge));
        const fold = (0.066 * sin(phase - 2 * t) + 0.113 * droop) * t * t * u;
        p.set(
          w * (u + tilt * 1.56 * t),
          length * (t - lip * (0.14 * edge + notch + tilt * u)),
          length *
            (k * t * t -
              spoon * edge * sin(2.6 * t) +
              0.022 * t * groove +
              fold +
              lip * 0.061 * sin(5 * u + phase)),
        );
        const ring = cosmos && form === 4 ? 0.49 * Math.exp(-64 * (t - 0.22 - 0.055 * groove) ** 2) : 0;
        c.copy(pigment)
          .lerp(
            base,
            Math.min(1, ring + (cosmos ? 0.78 : 0.4) * (1 - t) ** (1.72 + 0.94 * sin(phase0))),
          )
          .lerp(ivory, (cosmos ? 0.103 + 0.127 * this.maturity : 0.09) * t)
          .multiplyScalar(0.71 + 0.34 * t + 0.051 * groove + 0.046 * sin(phase));
      });
    }
    this.pollen(center, frame, disk, cosmos, age);
    return disk * 1.12;
  }

  anemone() {
    const { rng, pigment } = this;
    const blue = new Color("#38273f"),
      ink = new Color("#181222");
    const pollen = new Color("#5d5374").lerp(new Color("#bac1b2"), this.maturity ** 3 * 0.32);
    const halo = new Color("#adb8ac");
    this.calyx(new Vector3(0, -0.024, 0), identity, 0.098, 8);
    const offset = rng() * TAU;
    const { form } = this;
    const count = [14, 6, 9, 8][form];
    const opening = [1.32, 1.603, 0.598 + 0.489 * this.maturity, 1.51][form];
    for (let i = 0; i < count; i++) {
      const a = (i * TAU) / count + offset + 0.211 * rng();
      const angle =
        opening -
        (i % 2) * (form === 0 ? 0.536 : 0.253) +
        0.39 * (rng() - 0.5) +
        0.166 * sin(a + offset);
      const q = turn(angle, a, 0.42 * (rng() - 0.5));
      const length = (0.196 + rng() * 0.065) * (form === 0 && i % 2 ? 0.77 : 1);
      const phase = rng() * TAU;
      const width = [0.086, 0.153, 0.108, 0.125][form] * (0.846 + 0.294 * rng());
      const curl = 0.016 + 0.071 * rng() + 0.036 * this.maturity;
      this.petals.patch(radial(a, 0.035, 0), q, 20, 15, (p, c, u, t) => {
        const w = width * (0.13 + pow(sin(2.55 * t), 0.71));
        const flute = 0.5 * sin(u * 15 + phase) + 0.5 * cos(u * 6 + phase + t);
        const edge = u ** 2;
        p.set(
          w * (u + 0.125 * t * sin(phase)),
          length * (t - t ** 5 * (0.137 * edge - 0.024 * flute + 0.036 * u * cos(phase))),
          curl * t ** 3 - 0.055 * edge * sin(2.43 * t) + 0.014 * flute * t,
        );
        c.copy(pigment)
          .lerp(halo, 0.65 * (1 - t) ** 3)
          .lerp(blue, 0.7 * (1 - t) ** 7)
          .multiplyScalar((0.58 + 0.56 * t) * (1 + 0.044 * flute));
      });
    }
    const heart = [0.041, 0.061, 0.041, 0.058][form] + 0.013 * rng();
    const dome = 0.024 + 0.033 * rng();
    const grains = Math.round(2200 * heart);
    this.details.oval(new Vector3(0, 0.022, 0), identity, heart, dome, ink, 20, 10);
    for (let i = 0; i < grains; i++) {
      const f = sqrt((i + 0.3) / grains);
      const a = i * spiral + 0.161 * rng();
      const at = radial(a, heart * f, 0.022 + dome * sqrt(1 - f * f));
      this.details.oval(
        at,
        turn(f, a),
        0.0045,
        0.005 + 0.005 * rng(),
        blue.clone().lerp(ink, rng()),
        5,
        3,
      );
    }
    const stamens = Math.floor(68 + this.maturity * 54);
    for (let i = 0; i < stamens; i++) {
      const a = i * spiral + 0.119 * rng();
      const end = radial(
        a,
        heart + 0.002 + rng() * 0.038,
        0.023 + 0.041 * rng() + 0.016 * sin(3 * a + offset),
      );
      this.details.tube([radial(a, 0.79 * heart, 0.003), end], 0.0019, 0.0011, blue, 2, 4);
      this.details.oval(
        end,
        turn(1.34, a, 0.82),
        0.0043,
        0.0076,
        pollen.clone().lerp(ink, rng()),
        5,
        3,
      );
    }
  }

  gypsophila() {
    const { rng, pigment } = this;
    const stalk = new Color("#688043"),
      bud = new Color("#b7be80");
    const offset = TAU * rng();
    const root = new Vector3(0, -0.46, 0);
    const style = this.form;
    const branches = [6, 9, 8, 11][style] + Math.floor(rng() * 3);
    const span = 0.185 + 0.142 * rng();
    const lift = [0.929, 0.435, 0.671, 0.31][style] + 0.144 * rng();
    for (let i = 0; i < branches; i++) {
      const a = i * spiral + offset;
      const r = span * sqrt(i / branches) * (0.8 + 0.46 * rng());
      const crown = radial(a, r, -lift * r + 0.156 * rng());
      const fork = root.clone().lerp(crown, 0.43 + rng() * 0.287);
      const elbow = root
        .clone()
        .lerp(fork, 0.54)
        .add(radial(a + 0.57, 0.049, 0));
      this.details.tube([root, elbow, fork], 0.0038, 0.0023, stalk, 9, 5);
      const shoots = 3 + Math.floor(rng() * 5);
      for (let j = 0; j < shoots; j++) {
        const dir = j * spiral + a;
        const at = crown.clone().add(radial(dir, 0.035 + rng() * 0.092, 0.124 * (rng() - 0.5)));
        const joint = fork
          .clone()
          .lerp(at, 0.5)
          .add(radial(dir, 0.013, -0.004));
        this.details.tube([fork, joint, at], 0.0024, 0.0014, stalk, 7, 4);
        const face = turn(0.32 + rng() * 1.3, dir);
        const size = 0.017 + 0.017 * rng();
        this.details.oval(at, face, size * 0.5, size * 0.48, bud, 5, 4);
        if (rng() < (style === 0 ? 0.38 : 0.16)) {
          this.petals.oval(
            at.clone().addScaledVector(UP, size * 0.3),
            face,
            size * 0.47,
            size * 0.53,
            pigment,
            6,
            4,
          );
          continue;
        }
        const layers = 6 + Math.floor(rng() * 5);
        const heart = radial(0, 0, size * 0.489)
          .applyQuaternion(face)
          .add(at);
        this.details.oval(heart, face, size * 0.26, size * 0.28, ivory, 5, 3);
        for (let k = 0; k < layers; k++) {
          const q = turn(0.55 + 0.72 * (k % 2) + rng() * 0.32, k * spiral, 0.34 * rng(), face);
          this.petals.patch(at, q, 4, 4, (p, c, u, t) => {
            p.set(
              size * u * (0.19 + 0.56 * sin(2.43 * t)),
              size * (t - 0.16 * u * u * t),
              size * t * (0.11 * sin(5 * u + k) - 0.24 * u * u),
            );
            c.copy(pigment).multiplyScalar(0.69 + 0.52 * t);
          });
        }
      }
    }
  }

  hydrangea() {
    const { rng, pigment } = this;
    const style = this.form;
    const lacecap = style === 3;
    const count = [44, 66, 57, 78][style] + Math.floor(rng() * 17);
    const radius = [0.205, 0.245, 0.242, 0.266][style] + 0.046 * rng();
    const height = [0.978, 0.811, 0.566, 0.393][style] + 0.138 * rng();
    const cast = rng() * TAU;
    const flare = [1.01, 0.94, 1.042, 0.918][style] + 0.127 * rng();
    const lime = new Color("#c4d782"),
      cream = new Color("#f0ecd8");
    // A loose dome of four-sepal florets, with a network of pedicels beneath.
    const junction = new Vector3(0, -0.146, 0);
    for (let i = 0; i < count; i++) {
      const y = 1.32 * ((i + 0.5) / count) - 0.32;
      const a = i * spiral + rng() * 0.174 + cast;
      const n = radial(a, sqrt(1 - y * y), y);
      // Neighbouring pedicels belong to a branchlet. Keep their changes
      // correlated, giving the dome a lobed outline and a sloping crown.
      const lobe = sin(4 * a + cast) + 0.52 * sin(7 * a + cast * 1.61);
      const at = n.clone().multiplyScalar(radius + 0.048 * rng() + 0.027 * lobe);
      at.z *= style === 2 ? 0.824 : 0.935;
      at.y = at.y * height - 0.013 + 0.024 * lobe + 0.127 * at.x;
      n.y = n.y / height + (lacecap ? 0.74 : 0);
      n.normalize();
      const q = new Quaternion().setFromUnitVectors(UP, n);
      const middle = at.clone().multiplyScalar(0.62);
      middle.y -= 0.065;
      this.details.tube([junction, middle, at], 0.005, 0.0028, sepal, 4, 5);
      const phase = TAU * rng(),
        length = (0.073 + 0.038 * rng()) * flare * (lacecap ? 1.18 : 1);
      const tint = pigment
        .clone()
        .lerp(cream, 0.29 * rng())
        .lerp(lime, rng() ** 3 * 0.28);
      tint.multiplyScalar(0.72 + 0.17 * y + 0.33 * rng());
      if (lacecap && y > 0.56 && rng() < 0.92) {
        // A flat lacecap carries clusters of fertile buds inside the outer ring.
        for (let k = 0; k < 7; k++) {
          const end = radial(k * spiral + phase, 0.024 * sqrt(k), 0.039 * rng())
            .applyQuaternion(q)
            .add(at);
          this.details.tube([middle, end], 0.0024, 0.0019, sepal, 2, 4);
          const bud = 0.008 + 0.008 * rng();
          this.details.oval(end, q, bud, 0.012, tint, 6, 4);
          if (rng() < 0.56) {
            for (let l = 0; l < 5; l++) {
              const dir = (l * TAU) / 5 + phase;
              const petal = radial(dir, bud, 0.006).applyQuaternion(q).add(end);
              this.petals.oval(petal, turn(1.13, dir, 0, q), bud * 0.56, bud, tint, 5, 3);
            }
          }
          this.details.oval(end.addScaledVector(n, 0.012), q, 0.005, 0.006, cream, 4, 3);
        }
        continue;
      }
      const sepals = rng() < 0.17 ? 5 : 4;
      for (let j = 0; j < sepals; j++) {
        const width = length * (0.415 + 0.262 * rng());
        const rot = turn(
          (style === 0 ? 0.868 : 1.06) + rng() * 0.718,
          phase + (j * TAU) / sepals + 0.163 * rng(),
          0.263 * sin(j + a),
          q,
        );
        const reach = length * (0.825 + 0.28 * rng());
        this.petals.patch(at, rot, 7, 7, (p, c, u, t) => {
          const w = width * (0.04 + pow(sin(t * 2.74), 0.64));
          p.set(
            u * w,
            reach * (t - (0.16 * u * u + 0.027 * sin(7 * u + phase)) * t ** 4),
            length * (0.13 * t * t - 0.19 * u * u * sin(2.54 * t) + 0.041 * sin(6 * u + a) * t),
          );
          c.copy(tint)
            .lerp(cream, 0.32 * t ** 3)
            .multiplyScalar(0.52 + 0.64 * t);
        });
      }
      at.addScaledVector(n, 0.006);
      this.details.oval(at, q, 0.01, 0.008, pigment.clone().lerp(lime, 0.36), 7, 4);
      for (let k = 0; k < 4; k++) {
        const bud = radial(phase + k * 1.57, 0.006, 0.009)
          .applyQuaternion(q)
          .add(at);
        this.details.oval(bud, q, 0.0039, 0.0045, k % 2 ? cream : ivory, 4, 3);
      }
    }
  }
}
