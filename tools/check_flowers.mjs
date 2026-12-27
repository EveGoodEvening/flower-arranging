import assert from "node:assert/strict";
import { test, after } from "node:test";
import { Line3, PerspectiveCamera, Vector3 } from "three";
import { createServer } from "vite";

// Use the project's TypeScript resolver in memory. No server listens on a port.
const vite = await createServer({
  server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  appType: "custom",
  optimizeDeps: { noDiscovery: true },
});
after(() => vite.close());
const { FLOWERS, FORMS, PRESETS } = await vite.ssrLoadModule("/src/catalog.ts");
const { atRim, formOf, newSeed, nextForm, positionFlower, ROOT_Y, separateCopies, shootVector } =
  await vite.ssrLoadModule("/src/composition.ts");
const { createFlower } = await vite.ssrLoadModule("/src/botanicals.ts");
const { disposeObject, random } = await vite.ssrLoadModule("/src/surfaces.ts");
const { MAX_STEMS, isArrangement } = await vite.ssrLoadModule("/src/storage.ts");

const sample = PRESETS[0].arrangement;

test("presets load and old copies receive repeatable shapes without moving or recolouring them", () => {
  for (const { arrangement } of PRESETS) assert.ok(isArrangement(arrangement));
  const original = sample.stems.find((stem) => stem.kind === "rose");
  const copies = Array.from({ length: 7 }, (_, i) => ({ ...original, id: "s" + i, rotation: i * 41 }));
  const restore = () => {
    const restored = structuredClone(copies);
    separateCopies(restored);
    return restored;
  };
  const recovered = restore();
  assert.deepEqual(recovered, restore());
  assert.deepEqual(recovered[0], copies[0]);
  assert.equal(new Set(recovered.map((s) => s.seed)).size, copies.length);
  assert.deepEqual(
    recovered.map((s) => ({ ...s, seed: original.seed })),
    copies,
  );
  const once = structuredClone(recovered);
  separateCopies(recovered);
  assert.deepEqual(recovered, once);
});

test("repeated additions cover every form and fit the draft format from every viewing angle", () => {
  const camera = new PerspectiveCamera(28, 1, 0.1, 50);
  const rng = random(381);
  for (const { id: kind, color } of FLOWERS) {
    const stages = FORMS[kind].length;
    const stems = [];
    const usage = Array(stages).fill(0);
    for (let i = 0; i < MAX_STEMS; i++) {
      camera.position.set(8 * Math.cos(i), 3 + (i % 4), 8 * Math.sin(i));
      camera.lookAt(0, 1.43, 0);
      const seed = newSeed(kind, stems, undefined, rng);
      assert.ok(!stems.some((s) => s.seed === seed));
      const pose = positionFlower(kind, seed, stems, camera);
      stems.push({ kind, color, seed, id: "s" + i, ...pose });
      usage[formOf(kind, seed)]++;
      assert.ok(Math.max(...usage) - Math.min(...usage) <= 1, kind);
    }
    assert.ok(isArrangement({ ...sample, stems }), kind);
    const selected = { ...stems[0] };
    const seen = new Set();
    for (let i = 0; i < stages; i++) {
      const current = formOf(kind, selected.seed);
      seen.add(current);
      assert.notEqual(current, formOf(kind, newSeed(kind, stems, selected.seed, rng)));
      selected.seed = nextForm(selected, stems);
    }
    assert.equal(seen.size, stages);
  }
});

test("a tall tulip is routed around a low bloom even when both heads would be visible", () => {
  const camera = new PerspectiveCamera(28, 1, 0.1, 50);
  camera.position.set(0, 3.8, 7.7);
  camera.lookAt(0, 1.43, 0);
  for (const [kind, radius] of [
    ["rose", 0.285],
    ["hydrangea", 0.34],
  ]) {
    const lower = { kind, x: 0, z: 0, height: 0.65, tilt: 0, rotation: 0 };
    const center = shootVector(lower).add(new Vector3(0, ROOT_Y, 0));
    for (let seed = 0; seed < 100; seed++) {
      const pose = positionFlower("tulip", seed, [lower], camera);
      const shoot = shootVector(pose);
      const head = new Vector3(pose.x, ROOT_Y, pose.z).add(shoot);
      const lip = atRim(pose.x, pose.z, shoot.normalize());
      const shaft = new Line3(lip, head);
      const nearest = shaft.closestPointToPoint(center, true, new Vector3());
      assert.ok(nearest.distanceTo(center) >= radius, kind + " vs tulip " + seed);
    }
  }
});

test("the six tulip tepals vary in both spacing and height within a single head", () => {
  for (const seed of [21, 22, 67, 28]) {
    const flower = createFlower("tulip", "#e79087", seed);
    const { index, attributes } = flower.head.children[0].geometry;
    // Surface batches disjoint patches into one mesh. A new triangle
    // beyond the previous patch's last vertex starts another tepal.
    const ranges = [];
    for (let i = 0, last = -1; i < index.count; i += 3) {
      if (index.getX(i) > last) ranges.push(index.getX(i));
      last = Math.max(last, index.getX(i), index.getX(i + 1), index.getX(i + 2));
    }
    assert.equal(ranges.length, 6);
    const positions = attributes.position;
    const tips = ranges.map((first, i) => {
      let tip = first;
      const end = ranges[i + 1] ?? positions.count;
      for (let j = first; j < end; j++) if (positions.getY(j) > positions.getY(tip)) tip = j;
      return new Vector3().fromBufferAttribute(positions, tip);
    });
    const angles = tips.map((tip) => Math.atan2(tip.x, tip.z)).sort((a, b) => a - b);
    const gaps = angles.map((angle, i) => (angles[i + 1] ?? angles[0] + 2 * Math.PI) - angle);
    const heights = tips.map((tip) => tip.y);
    assert.ok(Math.max(...gaps) - Math.min(...gaps) > 0.1);
    assert.ok(Math.max(...heights) - Math.min(...heights) > 0.015);
    disposeObject(flower);
  }
});

test("the seed determines the shape, independent of colour, pose and other stems' lifetimes", () => {
  const pose = { x: -0.155, z: 0.17, height: 0.65, tilt: 42, rotation: 340 };
  for (const { id: kind, color } of FLOWERS) {
    const stages = FORMS[kind].length;
    for (let i = 0; i < stages; i++) {
      const seed = stages * 7 + i;
      const flower = createFlower(kind, color, seed);
      const recoloured = createFlower(kind, "#c77a95", seed);
      const sibling = createFlower(kind, color, seed + stages);
      // Compare local meshes with no differences in flower position or facing.
      const petal = (plant) =>
        plant.getObjectByName(kind === "eucalyptus" ? "Foliage" : "Bloom").children[0];
      const coordinates = (plant) => petal(plant).geometry.getAttribute("position").array;
      const before = coordinates(flower).slice();
      assert.ok(before.every(Number.isFinite));
      assert.deepEqual(before, coordinates(recoloured));
      assert.notDeepEqual(before, coordinates(sibling), kind);
      assert.notEqual(petal(flower).material, petal(sibling).material);
      let disposed = false;
      petal(flower).material.addEventListener("dispose", () => {
        disposed = true;
      });
      disposeObject(recoloured);
      disposeObject(sibling);
      assert.equal(disposed, false);
      flower.place(pose);
      assert.deepEqual(coordinates(flower), before);
      assert.ok(flower.head.position.distanceTo(shootVector(pose)) < 1e-6);
      assert.equal(flower.position.y, ROOT_Y);
      disposeObject(flower);
      assert.equal(disposed, true);
    }
  }
});
