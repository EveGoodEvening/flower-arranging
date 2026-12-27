import { Color, Vector3 } from "three";
import { cos, identity, origin, PI, radial, sin, Surface, TAU, turn } from "./surfaces";
import type { Random } from "./surfaces";

const ivory = new Color("#ffefd9");
const spiral = PI * (3 - Math.sqrt(5));

// Profiles go from the centre to the guard petals. Each specifies how many
// petals share the whorl, the shoulder radius, height, cup and rolled lip.
type Whorl = [number, number, number, number, number];
const open: Whorl[] = [
  [5, 0.085, 0.064, 0.018, 0.014],
  [5, 0.138, 0.071, 0.024, 0.029],
  [6, 0.202, 0.051, 0.041, 0.032],
  [6, 0.246, 0.008, 0.053, 0.042],
];
const cupped: Whorl[] = [
  [3, 0.043, 0.191, 0.024, 0.004],
  [4, 0.071, 0.182, 0.054, 0.009],
  [4, 0.105, 0.159, 0.072, 0.011],
  [5, 0.141, 0.153, 0.096, 0.012],
  [5, 0.177, 0.116, 0.099, 0.03],
];
const ruffled: Whorl[] = [
  [7, 0.125, 0.115, 0.055, 0.029],
  [7, 0.166, 0.108, 0.069, 0.034],
  [8, 0.203, 0.111, 0.078, 0.041],
  [6, 0.235, 0.084, 0.085, 0.06],
  [6, 0.258, 0.047, 0.084, 0.067],
];
const highCenter: Whorl[] = [
  [3, 0.062, 0.173, 0.039, 0.015],
  [4, 0.117, 0.147, 0.054, 0.024],
  [4, 0.159, 0.118, 0.068, 0.038],
  [5, 0.195, 0.084, 0.078, 0.057],
  [6, 0.227, 0.061, 0.082, 0.056],
];

export function rose(
  petals: Surface,
  details: Surface,
  pigment: Color,
  form: number,
  rng: Random,
  maturity: number,
) {
  const profile = [open, cupped, ruffled, highCenter][form];
  const base = pigment.clone().multiply(new Color(0.69, 0.36, 0.25));
  const hue = new Color(1, 0.61, 0.57);
  const twist = rng() < 0.5 ? 1 : -1;
  const phase = rng() * TAU;

  // Growth is correlated across a bloom. An early rose has a narrow crown
  // and a high shoulder. At anthesis the same shoulder drops and curls back.
  const bud = profile === cupped;
  const closed = bud ? 1 - maturity : 0;
  const age = rng();
  const axis = phase + 1.7 * rng();
  const spread =
    (0.954 + 0.14 * rng()) * (bud ? 0.72 + age * 0.365 - 0.255 * closed : 0.94 + 0.12 * age);
  const heightScale = 0.91 + rng() * 0.16 + 0.14 * closed;
  const squash = 0.872 + 0.128 * rng();
  const crinkle = (profile === ruffled ? 0.025 : 0.015) * (0.67 + rng() * 0.85);
  const drift = 0.009 + rng() * 0.03;
  const breadth = 0.861 + 0.206 * rng();
  const curl = 0.64 + 0.43 * rng();
  const bare = profile === open;
  const pollenSize = 0.034 + rng() * 0.054 + age * 0.012;

  // A rose opens along one flank first. Adjacent petals share that bias
  // across layers. The newest petals still clasp the core, while the
  // oldest outer petals gradually peel back and drop below the others.
  const flank = axis + twist * (0.62 + 2.45 * maturity);
  const relaxation = bud ? 0.16 * maturity : 0.37 + 0.49 * maturity;
  function whorl([baseCount, radius, height, cup, fold]: Whorl, angle: number, layer: number) {
    const count = Math.max(3, baseCount + Math.floor(rng() * 2.85) - 1);
    const step = TAU / count;
    const centers = Array.from({ length: count }, (_, i) => angle + (i + rng() * 0.43) * step);
    centers.push(centers[0] + TAU);
    for (let i = 0; i < count; i++) {
      const theta = centers[i];
      const previous = i === 0 ? centers[count - 1] - TAU : centers[i - 1];
      const width = (centers[i + 1] - previous + step) * (0.246 + 0.096 * rng()) * breadth;
      const outer = layer ** 1.7;
      const early = (0.5 + 0.5 * cos(theta - flank + 0.62 * layer)) ** 3;
      const release = relaxation * early * (0.22 + 0.78 * outer);
      const stagger = sin(theta * 1.93 + angle) * (bud ? 0.004 : 0.01) * layer;
      const ease = Math.min(1, 0.17 + radius * 4.65);
      const ripples = 0.16 + 0.84 * ease ** 2;
      const facing = cos(theta - axis);
      const ageOffset = (age - 0.5) * outer;
      const overhang = outer * (rng() < 0.21 ? 0.011 + 0.015 * rng() : 0) + 0.036 * release;
      const opening = ((0.62 + rng() * 0.57 + 0.53 * ageOffset) * fold + overhang) * (1 - 0.9 * closed);
      const rise =
        height +
        (rng() - 0.5) * (0.019 + 0.046 * layer) -
        0.055 * ageOffset +
        facing * layer * 0.021 -
        0.026 * release -
        stagger -
        overhang * 0.52;
      const shoulder = cup * (0.91 + rng() * 0.183);
      const reach =
        radius * (0.922 + 0.166 * rng() + 0.016 * facing + 0.15 * ageOffset) +
        (bare ? (pollenSize - 0.061) * (1 - layer) : 0) +
        stagger;
      const tilt = ((rng() - 0.5) * 0.038 - 0.007 * twist) * ease;
      const phi = rng() * TAU;
      const roll = (0.4 + 0.69 * rng()) * curl + 0.23 * release;
      const crease = 0.084 + rng() * 0.088;
      const taper = 0.117 + rng() * 0.106;
      const offset = 0.199 * (rng() - 0.5) * ease;
      const pinched = rng() < 0.29 ? 0.076 : 0.006;
      const hueShift = pigment.clone().multiplyScalar(0.895 + 0.21 * rng());
      const turnback = twist * (0.149 + 0.265 * rng());
      const round = 0.6 + 0.4 * rng();
      petals.patch(origin, turn(0, theta), layer > 0.39 ? 40 : 30, 18, (p, c, param, t) => {
        // Cosine spacing rounds the shoulders and brings the corners down
        // inside the neighbouring petals, even on a fully reflexed outer lip.
        const u = sin((param * PI) / 2);
        const edge = u * u;
        const wave = 0.59 * sin(5.5 * u + phi) + 0.28 * cos(13 * u - phi) + 0.13 * sin(24 * u + phi);
        const cleft = pinched * Math.exp(-((u - offset) ** 2) * 62);
        const s =
          t *
          (1 -
            taper * edge -
            0.14 * (1 - cos((param * PI) / 2)) +
            ripples * (0.037 * wave - cleft) +
            offset * u);
        const a = u * width * (0.54 + 0.46 * sin(1.84 * s)) + turnback * (s - 0.29 * edge);
        const az = theta + a;
        const reflex = sin(3.43 * u + phi);
        const lip = opening * s ** 4 * (1 - 0.38 * edge + 0.44 * reflex);
        const bowl = shoulder * sin(PI * s);
        const wrap = (0.013 + 0.031 * layer) * (1 - s);
        let r = wrap + reach * s * (1 + 0.21 * (1 - s)) + bowl + lip;
        r +=
          s *
          radius *
          (twist * u * crease +
            0.048 * sin(3 * az + phase) +
            0.09 * cos(az + axis) +
            0.028 * sin(6 * az + layer * 4.5) +
            0.034 * wave * s);
        // Compress the blossom along one oblique axis. As the layers open,
        // the centreline arcs back toward the receptacle.
        r *= 1 - (1 - squash) * sin(az - axis) ** 2;
        r *= 1 - 0.46 * closed * s ** 3;
        // A guard petal rolls back unevenly. Its veins fan outward and
        // buckle most near the freer, thinner side of the lip.
        const fan = sin(u * 39 + phi + 2 * s) + 0.52 * cos(21 * u - 3 * s + phi);
        r += (0.0016 * fan + 0.009 * outer * reflex) * s * s * ease;
        const y =
          -0.17 +
          (rise + 0.17) * heightScale * (s + 0.4 * s * (1 - s)) -
          lip * roll +
          s * (tilt * u + crinkle * wave * ripples + 0.023 * ease * sin(2 * az - phase + layer)) -
          0.012 * edge ** 3 * s * round -
          outer * 0.014 * reflex * s ** 6;
        const lean = drift * s * (1 - layer);
        p.set(
          spread * r * sin(a) + lean * sin(axis - theta),
          y,
          spread * r * cos(a) + lean * cos(axis - theta),
        );
        c.copy(hueShift)
          .multiply(hue)
          .lerp(hueShift, 0.27 + 0.65 * layer)
          .lerp(ivory, (0.079 + 0.207 * layer) * t ** 5 * (0.85 + 0.34 * sin(phi + 5 * u)))
          .multiplyScalar((0.4 + 0.54 * t + 0.279 * t ** 5 + 0.014 * fan * t) * (0.82 + 0.18 * layer));
      });
    }
  }

  // Dark, overlapping petal heels cover the calyx in the base of the cup.
  petals.oval(new Vector3(0, -0.098, 0), identity, 0.086, 0.071, base, 20, 10);

  if (bare) {
    // At full opening the ring of fine golden anthers becomes visible.
    const pollen = new Color("#ffcd54").lerp(new Color("#cd782c"), age);
    const filament = new Color("#eaac59").lerp(pigment, 0.24);
    const heart = new Color("#988240").lerp(base, 0.49);
    const count = Math.floor(52 + 888 * pollenSize);
    const lean = radial(phase, drift * 0.52, 0);
    details.oval(new Vector3(0, -0.031, 0), identity, pollenSize * 0.8, 0.048, heart, 16, 8);
    for (let i = 0; i < count; i++) {
      const a = spiral * i + phase + 0.11 * rng();
      const f = Math.sqrt((i + rng()) / count);
      const h = 0.021 + 0.029 * rng() + 0.014 * sin(3 * a + phase) * f + age * 0.009;
      const top = radial(a, pollenSize * f * (0.77 + 0.32 * rng()), h).add(lean);
      const foot = radial(a, pollenSize * 0.553 * f, -0.016);
      const middle = foot
        .clone()
        .lerp(top, 0.58)
        .add(radial(a + 0.8, 0.008 * f, 0.005));
      details.tube([foot, middle, top], 0.0024, 0.0014, filament, 3, 4);
      const tip = f < 0.29 ? heart.clone().lerp(ivory, 0.38) : pollen.clone().lerp(ivory, 0.29 * rng());
      details.oval(top, turn(0.81 + rng(), a, 0.95 * rng()), 0.0034, 0.004 + 0.004 * rng(), tip, 5, 3);
    }
  } else if (profile === ruffled) {
    // A quartered garden rose has incurving nested fans around several
    // small, displaced growing points. The rolled lobes leave narrow seams.
    petals.oval(origin, identity, 0.049, 0.045, base, 18, 8);
    const lobes = rng() < 0.62 ? 3 : 4;
    for (let i = 0; i < lobes; i++) {
      const az = phase + (TAU * (i + rng() * 0.28)) / lobes;
      const at = radial(az, 0.032 + rng() * 0.017, 0.015 * rng());
      const depth = 0.118 + 0.029 * rng();
      const layers = 5 + Math.floor(rng() * 4);
      for (let j = 0; j < layers; j++) {
        const a = az + j * 2.37,
          phi = TAU * rng();
        const lift = depth * (0.9 + 0.09 * rng());
        const size = (0.016 + (0.043 * j) / layers) * (0.87 + rng() * 0.23);
        petals.patch(at, turn(0, a), 18, 13, (p, c, u, t) => {
          const s = t * (1 - 0.224 * u ** 4);
          const fold = 0.003 * sin(7 * u + phi) + 0.0035 * cos(10 * u + 2 * s);
          const r = 0.003 + size * (0.91 * s + 0.41 * sin(s * PI)) + fold * s;
          const angle = 1.864 * u + 0.62 * s;
          p.set(
            r * sin(angle),
            -0.025 + (lift + 0.025 + fold + 0.012 * u) * s,
            0.82 * r * cos(angle) - 0.006 * s * s,
          );
          c.copy(base)
            .lerp(pigment, 0.68 * s)
            .multiplyScalar(0.41 + 0.68 * s ** 3);
        });
      }
    }
    whorl([5, 0.047, 0.13, 0.031, 0.009], phase - 1.22, 0.074);
    whorl([6, 0.076, 0.124, 0.041, 0.013], phase, 0.097);
    whorl([7, 0.101, 0.115, 0.055, 0.016], phase + 0.97, 0.17);
  } else {
    const top = (bud ? 0.195 : 0.177) * heightScale;
    const roll = bud ? 0.89 + 0.37 * rng() : 1.54 + 0.47 * rng();
    const neck = bud ? 0.013 : 0.025 + 0.011 * rng();
    const pinch = bud ? 0.47 : 0.493 + 0.52 * age;
    const at = radial(axis, drift, 0);
    petals.oval(new Vector3(0, 0.026, 0), identity, 0.039, 0.074, base, 12, 8);
    petals.patch(at, turn(0, phase), 56, 14, (p, c, u, t) => {
      const f = (u + 1) / 2;
      const a = twist * (f * TAU * roll - 0.63 * t);
      const r = 0.002 + (0.004 + neck * f) * t + 0.009 * sin(PI * t);
      p.set(
        pinch * sin(a) * r + 0.005 * cos(3 * f) * t,
        -0.052 + t * (0.052 + top + 0.009 * sin(a + phase) - 0.04 * u ** 4),
        cos(a) * r + 0.006 * sin(2 * a + phase) * t,
      );
      c.copy(base).lerp(pigment, 0.81 * t ** 4);
    });
    if (bud) {
      // The newest petals fold across one another like a partially closed bud.
      for (let i = 0; i < 4; i++) {
        const az = phase + i * 2.43;
        const height = top + 0.012 * rng() - 0.006 * i;
        const span = 1.75 + 0.41 * rng();
        petals.patch(at, turn(0, az), 24, 15, (p, c, u, t) => {
          const s = t * (1 - 0.23 * u ** 4);
          const r = 0.007 + s * (0.008 + 0.009 * i) + 0.031 * sin(PI * s);
          const a = span * u + 0.46 * s;
          p.set(sin(a) * r, -0.087 + s * (height + 0.087 + 0.014 * u), cos(a) * r);
          c.copy(base).lerp(pigment, t ** 2);
        });
      }
    } else {
      whorl([3, 0.027, 0.166, 0.021, 0.007], phase - 1.14, 0.06);
      whorl([3, 0.047, 0.151, 0.029, 0.012], phase + 1.25, 0.088);
    }
  }
  profile.forEach((layer, index) => {
    whorl(layer, phase + index * spiral + 0.39 * rng(), (index + 1) / profile.length);
  });
}
