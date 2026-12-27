import { CatmullRomCurve3, Color, Vector3 } from "three";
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
  Surface,
  TAU,
  turn,
} from "./surfaces";
import type { FlowerKind } from "./catalog";

type Shape = "silver" | "serrated" | "blade" | "fine";

export function foliage(kind: FlowerKind, pigment: Color, seed: number, form: number) {
  const rng = random(seed + 519);
  const habit = random(seed + 799);
  const stalk = new Surface(),
    leaves = new Surface(random(seed + 1237), true);
  const eucalyptus = kind === "eucalyptus";
  const tint = new Color(eucalyptus ? "#936b52" : kind === "tulip" ? "#769236" : "#596d2d");
  const radius = {
    rose: 0.015,
    tulip: 0.019,
    hydrangea: 0.018,
    chamomile: 0.008,
    cosmos: 0.009,
    eucalyptus: 0.011,
    gypsophila: 0.006,
    anemone: 0.012,
  }[kind];
  const phase = rng() * TAU;
  const bend = (kind === "tulip" ? 0.114 : 0.076) * (0.39 + rng() * 0.92);
  const base = [
    origin,
    radial(phase, bend * 0.62, 0.39),
    radial(phase + 0.75, bend, 0.85),
    new Vector3(0, 1.2, 0),
  ];
  const trunk = new CatmullRomCurve3(base);
  stalk.tube(base, radius, eucalyptus ? 0.003 : radius * 0.78, tint, 26, 9);
  const at = (t: number) => trunk.getPointAt(t);

  function leaf(
    start: Vector3,
    direction: number,
    open: number,
    length: number,
    width: number,
    shape: Shape,
    color: Color,
  ) {
    const silver = shape === "silver",
      fine = shape === "fine",
      blade = shape === "blade";
    const curl = blade ? 0.35 + rng() * 0.57 : silver ? 0.06 + rng() * 0.23 : 0.12 + rng() * 0.36;
    const wave = rng() * TAU;
    const torsion = (rng() - 0.5) * (silver ? 1.5 : 1.25);
    const frame = turn(open, direction, (rng() - 0.5) * (silver ? 1.31 : 0.49));
    const cols = fine ? (kind === "anemone" ? 6 : 2) : 12;
    const rows = fine ? (kind === "anemone" ? 9 : 5) : silver ? 20 : blade ? 22 : 42;
    const serration = 0.027 + 0.039 * rng();
    const baseTint = color.clone().multiplyScalar(0.73 + 0.33 * rng());
    const young = new Color(silver ? "#d0d299" : "#c2cf50");
    leaves.patch(start, frame, cols, rows, (p, c, u, t) => {
      const arch = sin(PI * t);
      if (silver) t = 0.5 - 0.5 * cos(PI * t);
      const envelope = silver
        ? arch * (0.86 + 0.24 * t)
        : blade
          ? pow(1 - t, 0.59) * (0.41 + 0.95 * arch)
          : pow(arch, 0.78) * (1.22 - 0.41 * t);
      const edge = abs(u);
      const tooth =
        shape === "serrated" && Math.round(t * rows) % 2
          ? serration * edge ** 4 * (1 + 0.27 * sin(wave + 24 * t))
          : 0;
      const w = width * 0.5 * (envelope + 0.009) * (1 - tooth + 0.029 * sin(t * 14 + wave));
      const twist = torsion * t;
      const x = w * u,
        z = w * ((silver ? 0.15 : 0.34) * edge + 0.09 * cos(13 * t + wave) * u * u);
      p.set(
        x * cos(twist) + z * sin(twist) + 0.053 * length * t * sin(t * 4 + wave),
        length * (t - t ** 3 * curl * 0.28),
        length * (curl * t * t + 0.037 * sin(5 * t) * t) + x * sin(twist) - z * cos(twist),
      );
      c.copy(baseTint)
        .lerp(young, 0.1 * t + (u === 0 && !fine ? 0.12 : 0))
        .multiplyScalar((0.58 + 0.51 * t + 0.11 * edge) * (1 - 0.13 * u + 0.038 * sin(24 * t)));
    });
  }

  if (eucalyptus) {
    // Juvenile silver-dollar foliage grows in opposite, alternating pairs.
    const density = [0, 1, 2, 0][form] + Math.floor(rng() * 1.4);
    const roundness = [0.56, 0.69, 0.47, 0.83][form] + rng() * 0.1;
    const branches = [2, 3, 3, 2][form];
    for (let branch = 0; branch < branches; branch++) {
      const a = phase + branch * 2.4;
      let path = trunk;
      if (branch) {
        const start = at(0.23 + 0.14 * branch);
        const end = radial(
          a,
          [0.245, 0.332, 0.277, 0.372][form] + 0.083 * rng(),
          branch === 1 ? 0.89 : 1.119,
        );
        const points = [
          start,
          start
            .clone()
            .lerp(end, 0.54)
            .add(radial(a + 0.49, 0.067, 0)),
          end,
        ];
        stalk.tube(points, 0.006, 0.002, tint, 14);
        path = new CatmullRomCurve3(points);
      }
      const pairs = (branch === 0 ? 7 : 4) + density;
      for (let i = 0; i < pairs; i++) {
        const t = i / (pairs - 1);
        const insertion = path.getPointAt(branch ? 0.23 + t * 0.765 : 0.29 + t * 0.708);
        for (const sign of [-1, 1]) {
          const angle = a + i * 1.44 + (sign * PI) / 2 + rng() * 0.29;
          const size =
            ([0.251, 0.211, 0.193, 0.223][form] - 0.095 * t) *
            (branch ? 0.89 : 1) *
            (0.87 + rng() * 0.25);
          const petiole = insertion.clone().add(radial(angle, 0.015, 0.012));
          stalk.tube([insertion, petiole], 0.0031, 0.0023, tint, 2, 4);
          const shade = pigment.clone().lerp(new Color("#b3bfa0"), t * t * 0.22);
          leaf(
            petiole,
            angle,
            0.98 + rng() * 0.7 - 0.73 * t,
            size,
            size * (roundness + 0.17 * rng()),
            "silver",
            shade,
          );
        }
      }
      const tip = path.getPointAt(1);
      stalk.oval(tip, identity, 0.009, 0.017, pigment);
    }
  } else if (kind === "tulip") {
    const blueGreen = new Color("#527343");
    const count = habit() < 0.32 ? 2 : 3;
    for (let i = 0; i < count; i++)
      leaf(
        at(0.115 + i * 0.196 + 0.046 * habit()),
        phase + i * 2.87,
        0.11 + rng() * 0.41,
        (0.833 - 0.139 * i) * (0.83 + habit() * 0.26),
        0.158 - 0.016 * i,
        "blade",
        blueGreen,
      );
  } else if (kind === "rose" || kind === "hydrangea") {
    const rose = kind === "rose";
    const green = new Color(rose ? "#365934" : "#406236");
    const count = rose ? 2 + Math.floor(habit() * 3) : 6;
    for (let i = 0; i < count; i++) {
      const pair = Math.floor(i / 2);
      const a = phase + (rose ? i * 2.38 : pair * 1.57 + (i % 2) * PI) + 0.21 * habit();
      const start = at(
        (rose ? 0.218 + (0.476 * i) / (count - 1) : 0.322 + 0.234 * pair) + 0.048 * habit(),
      );
      const end = start.clone().add(radial(a, rose ? 0.149 : 0.063, rose ? 0.086 : 0.071));
      const middle = start
        .clone()
        .lerp(end, 0.54)
        .add(new Vector3(0, 0.018, 0));
      stalk.tube([start, middle, end], 0.0063, 0.0037, tint);
      const size = 0.86 + 0.27 * habit();
      leaf(
        end,
        a,
        0.68 + 0.78 * rng(),
        (rose ? 0.228 : 0.424) * size,
        (rose ? 0.136 : 0.284) * size,
        "serrated",
        green,
      );
      if (rose) {
        for (const side of [-1, 1])
          leaf(middle, a + side * 0.97, 0.91 + 0.58 * rng(), 0.158, 0.098, "serrated", green);
      }
    }
  } else if (kind === "gypsophila") {
    const green = new Color("#6a873f");
    for (let j = 0; j < 3; j++) {
      for (const a of [phase + j, phase + j + PI]) {
        leaf(at(0.26 + j * 0.26), a, 0.31, 0.178, 0.023, "fine", green);
      }
    }
  } else {
    const green = new Color("#516e2e");
    const whorl = kind === "anemone";
    // Not every cosmos stem has finished flowering. A short secondary
    // shoot can carry an unopened bud with a collar of bracts.
    if (kind === "cosmos" && habit() < 0.55) {
      const angle = phase + 1.8;
      const start = at(0.48 + habit() * 0.17);
      const end = radial(angle, 0.258 + habit() * 0.13, 0.98 + 0.186 * habit());
      const elbow = start
        .clone()
        .lerp(end, 0.58)
        .add(radial(angle, 0.047, -0.032));
      const q = turn(0.34 + 0.71 * habit(), angle);
      stalk.tube([start, elbow, end], 0.0051, 0.0035, tint);
      stalk.oval(end, q, 0.033, 0.04, green, 10, 7);
      const top = new Vector3(0, 0.027, 0).applyQuaternion(q).add(end);
      stalk.oval(top, q, 0.026, 0.035, pigment, 12, 8);
      for (let i = 0; i < 7; i++) {
        const face = turn(0.419 + 0.18 * habit(), (i * TAU) / 7, 0, q);
        const tip = new Vector3(0, 0.032, 0).applyQuaternion(face).add(end);
        stalk.oval(tip, face, 0.011, 0.027, green, 5, 5);
      }
    }
    for (let i = 0; i < (whorl ? 4 : 6); i++) {
      const a = phase + i * 2.45;
      const start = at(whorl ? 0.72 + 0.019 * i : 0.19 + 0.094 * i);
      const end = start.clone().add(radial(a, 0.15 + 0.06 * rng(), 0.164 - 0.01 * i));
      stalk.tube([start, end], 0.003, 0.0014, tint, 4, 4);
      for (let j = 0; j < 5; j++) {
        const pos = start.clone().lerp(end, 0.17 + j * 0.19);
        for (const side of [-1, 1]) {
          leaf(
            pos,
            a + side * (0.93 - 0.078 * j),
            0.71 + rng() * 0.57,
            0.146 - j * 0.014,
            whorl ? 0.055 : kind === "cosmos" ? 0.014 : 0.025,
            "fine",
            green,
          );
        }
      }
    }
  }
  return { leaves, stalk, radius, tint };
}
