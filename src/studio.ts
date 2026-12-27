import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { createFlower, Flower } from "./botanicals";
import { poseFromVector, positionFlower } from "./composition";
import { createVase } from "./pottery";
import { disposeObject } from "./surfaces";
import { lights, PALETTES, reflections, Room } from "./room";
import { Lens } from "./lens";
import { materialsReady } from "./materials";
import type { Arrangement, FlowerKind, Stem, VaseKind } from "./catalog";

type ImageFormat = "image/png" | "image/jpeg" | "image/webp";
const DISTANCE = Math.hypot(2.37, 7.7);
export const SAMPLE_SEEDS: Record<FlowerKind, number> = {
  rose: 31,
  tulip: 21,
  cosmos: 41,
  hydrangea: 73,
  anemone: 75,
  chamomile: 51,
  gypsophila: 53,
  eucalyptus: 11,
};
const fieldOfView = (half: number) => 2 * THREE.MathUtils.radToDeg(Math.atan(half / DISTANCE));
type TransformHandler = (id: string, patch: Partial<Stem>, phase: "start" | "move" | "end") => void;

export class FlowerStudio {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera();
  // Three caches a transmission target per camera. Reuse this one for every
  // glass-vase preview and export, including repeated saves in the same tab.
  private readonly exportCamera = new THREE.PerspectiveCamera();
  private readonly sampleCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
  readonly controls: OrbitControls;
  private readonly stems = new Map<string, { object: Flower; signature: string }>();
  private readonly bouquet = new THREE.Group();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly room = new Room();
  readonly ready = Promise.all([this.room.ready, materialsReady]);
  private readonly lens = new Lens();
  private detail: { id: string; offset: THREE.Vector3; zoom: number } | null = null;
  private environment: THREE.WebGLRenderTarget;
  private readonly resizeObserver: ResizeObserver;
  private readonly thumbnails = new Map<string, string>();
  private readonly abort = new AbortController();
  private vase: THREE.Group | null = null;
  private vaseSignature = "";
  private width = 1;
  private height = 1;
  private orbiting = false;
  private settleTimer = 0;
  private pendingFrame = 0;
  private hoverFrame = 0;
  private interactionEnabled = true;
  private drag: {
    id: string | null;
    x: number;
    y: number;
    active: boolean;
    plane: THREE.Plane;
    offset: THREE.Vector3;
    pointerId: number;
  } | null = null;

  constructor(
    private readonly container: HTMLElement,
    private readonly onSelect: (id: string | null) => void,
    private readonly onTransform: TransformHandler,
  ) {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.domElement.setAttribute(
      "aria-label",
      "三维插花画布。拖动花朵调整姿态，拖动空白旋转视角，滚轮缩放。",
    );
    this.renderer.domElement.setAttribute("role", "img");
    this.renderer.domElement.style.cssText =
      "display:block;width:100%;height:100%;touch-action:none;outline:none";
    this.container.append(this.renderer.domElement);
    this.environment = reflections(this.renderer);
    this.scene.environment = this.environment.texture;
    this.scene.environmentIntensity = 0.34;
    this.bouquet.name = "Bouquet";
    this.room.petals.name = "Fallen petals";
    this.scene.add(this.room, this.bouquet);
    this.scene.background = new THREE.Color(PALETTES.linen.background);
    this.camera.near = 0.1;
    this.camera.far = 50;
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enablePan = false;
    this.controls.minPolarAngle = 0.5;
    this.controls.maxPolarAngle = 1.55;
    this.controls.minDistance = DISTANCE * 0.287;
    this.controls.maxDistance = DISTANCE * 1.42;
    this.controls.rotateSpeed = 0.55;
    this.controls.zoomSpeed = 0.7;
    this.controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.ROTATE,
    };
    this.controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_ROTATE,
    };
    this.controls.addEventListener("start", () => {
      this.orbiting = true;
    });
    this.controls.addEventListener("end", () => {
      this.orbiting = false;
    });
    this.controls.addEventListener("change", () => {
      const { x, z } = this.camera.position.clone().sub(this.controls.target);
      const yaw = Math.atan2(x, z);
      if (Math.abs(yaw - this.room.rotation.y) > 1e-6) this.renderer.shadowMap.needsUpdate = true;
      this.room.rotation.y = yaw;
      this.scene.environmentRotation.y = yaw;
      this.requestRender(this.orbiting);
    });
    this.resetCamera();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.bindPointers();
  }

  private resize() {
    this.width = Math.max(1, this.container.clientWidth);
    this.height = Math.max(1, this.container.clientHeight);
    const aspect = this.width / this.height;
    const targetY = this.detail ? this.controls.target.y : this.centerY();
    this.camera.position.y += targetY - this.controls.target.y;
    this.controls.target.y = targetY;
    this.controls.update();
    const halfHeight = Math.max(1.95, 1.58 / aspect);
    this.camera.aspect = aspect;
    this.camera.fov = fieldOfView(halfHeight);
    if (this.detail) this.centerDetail(true);
    this.camera.updateProjectionMatrix();
    this.requestRender();
  }

  private requestRender(moving = false) {
    // Thin stems and petal edges need subpixel coverage even on 1x screens.
    // Keep motion responsive and draw one supersampled frame at rest, with
    // a pixel budget for immersive mode on large or high-DPI displays.
    if (moving) {
      window.clearTimeout(this.settleTimer);
      this.settleTimer = window.setTimeout(() => {
        this.settleTimer = 0;
        this.requestRender();
      }, 145);
    }
    if (this.pendingFrame || !this.vase) return;
    this.pendingFrame = requestAnimationFrame(() => {
      this.pendingFrame = 0;
      if (this.renderer.getContext().isContextLost()) return;
      const pixels = this.settleTimer ? 850_000 : 2_500_000;
      const ratio = Math.min(
        this.settleTimer ? 1.12 : 2,
        Math.sqrt(pixels / (this.width * this.height)),
      );
      const size = this.renderer.getSize(new THREE.Vector2());
      if (size.x !== this.width || size.y !== this.height || this.renderer.getPixelRatio() !== ratio) {
        this.renderer.setDrawingBufferSize(this.width, this.height, ratio);
      }
      this.renderFrame(this.camera);
    });
  }

  private renderFrame(camera: THREE.PerspectiveCamera) {
    this.renderer.render(this.scene, camera);
    const distance =
      camera === this.exportCamera && !this.detail
        ? DISTANCE
        : camera.position.distanceTo(this.controls.target);
    const focus = distance - (this.detail ? 0.055 : 0.46);
    this.lens.apply(this.renderer, this.scene, camera, focus, this.focused);
  }

  private centerY() {
    return this.height < 410 || this.width / this.height < 0.84 ? 1.33 : 1.43;
  }

  get focused() {
    return this.detail !== null;
  }

  // The offline Cycles workflow needs only the physical arrangement, without
  // the real-time shadow receiver, camera-relative backdrop or lighting.
  get stillLife() {
    return this.vase ? [this.bouquet, this.vase, this.room.petals] : [];
  }

  focus(id: string | null) {
    if (id && this.stems.has(id)) {
      if (this.detail?.id === id) return;
      this.detail ??= {
        id,
        offset: this.camera.position.clone().sub(this.controls.target),
        zoom: this.camera.zoom,
      };
      this.detail.id = id;
      this.camera.position.sub(this.controls.target).setLength(DISTANCE).add(this.controls.target);
      this.centerDetail(true);
    } else if (this.detail) {
      this.controls.target.set(0, this.centerY(), 0);
      this.camera.position.copy(this.controls.target).add(this.detail.offset);
      this.camera.zoom = this.detail.zoom;
      this.detail = null;
      this.camera.updateProjectionMatrix();
      this.controls.update();
      this.requestRender();
    }
  }

  private centerDetail(enter = false) {
    if (!this.detail || this.drag?.active) return;
    const plant = this.stems.get(this.detail.id)?.object;
    if (!plant) return this.focus(null);
    const target = plant.head.getWorldPosition(new THREE.Vector3());
    if (plant.name === "eucalyptus") target.lerp(plant.position, 0.235);
    if (plant.name === "chamomile" || plant.name === "gypsophila") target.y -= 0.09;
    this.camera.position.add(target).sub(this.controls.target);
    this.controls.target.copy(target);
    if (enter) {
      const half = {
        eucalyptus: 0.79,
        chamomile: 0.535,
        gypsophila: 0.569,
        hydrangea: 0.58,
        cosmos: 0.407,
        anemone: 0.402,
        tulip: 0.392,
        rose: 0.475,
      }[plant.name as FlowerKind];
      const base = DISTANCE * Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
      this.camera.zoom = (base * Math.min(this.camera.aspect, 1)) / half;
      this.camera.updateProjectionMatrix();
    }
    this.controls.update();
    this.requestRender();
  }

  resetCamera() {
    this.detail = null;
    const targetY = this.centerY();
    this.camera.position.set(0, 2.37 + targetY, 7.7);
    this.camera.zoom = 1;
    this.controls.target.set(0, targetY, 0);
    this.camera.updateProjectionMatrix();
    this.controls.update();
    this.requestRender();
  }

  setOrbit(enabled: boolean) {
    this.interactionEnabled = enabled;
    this.controls.enabled = enabled;
    this.renderer.domElement.style.cursor = enabled ? "grab" : "default";
  }

  setArrangement(arrangement: Arrangement, selectedId?: string | null, moving = false) {
    const ids = new Set(arrangement.stems.map((stem) => stem.id));
    for (const [id, entry] of this.stems) {
      if (!ids.has(id)) {
        this.bouquet.remove(entry.object);
        disposeObject(entry.object);
        this.stems.delete(id);
      }
    }
    for (const stem of arrangement.stems) {
      const signature = `${stem.kind}:${stem.color}:${stem.seed}`;
      let entry = this.stems.get(stem.id);
      if (!entry || entry.signature !== signature) {
        if (entry) {
          this.bouquet.remove(entry.object);
          disposeObject(entry.object);
        }
        const object = createFlower(stem.kind, stem.color, stem.seed);
        object.userData.stemId = stem.id;
        entry = { object, signature };
        this.stems.set(stem.id, entry);
        this.bouquet.add(object);
      }
      entry.object.place(stem);
    }
    const vaseSignature = `${arrangement.vase}:${arrangement.vaseColor}`;
    if (vaseSignature !== this.vaseSignature) {
      if (this.vase) {
        this.scene.remove(this.vase);
        disposeObject(this.vase);
      }
      this.vase = createVase(arrangement.vase, arrangement.vaseColor);
      this.scene.add(this.vase);
      this.vaseSignature = vaseSignature;
    }
    const palette = PALETTES[arrangement.background];
    (this.scene.background as THREE.Color).set(palette.background);
    this.room.update(arrangement);
    this.renderer.shadowMap.needsUpdate = true;
    if (this.detail && selectedId !== undefined && selectedId !== this.detail.id)
      this.focus(selectedId);
    else this.centerDetail();
    this.requestRender(moving);
  }

  placement(kind: FlowerKind, seed: number, stems: Stem[], drop?: DragEvent) {
    if (drop) this.pointerRay(drop);
    return positionFlower(kind, seed, stems, this.camera, drop ? this.raycaster.ray : undefined);
  }

  private pointerRay(event: { clientX: number; clientY: number }) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      (-(event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.pointer, this.camera);
  }

  private pick(event: PointerEvent): string | null {
    this.pointerRay(event);
    const roots: THREE.Object3D[] = [this.bouquet];
    if (this.vase) roots.push(this.vase);
    const hit = this.raycaster.intersectObjects(roots, true)[0];
    let object: THREE.Object3D | null = hit?.object ?? null;
    while (object) {
      if (object.userData.stemId) return object.userData.stemId;
      object = object.parent;
    }
    return null;
  }

  private bindPointers() {
    const canvas = this.renderer.domElement;
    const options = { signal: this.abort.signal };
    let hover: PointerEvent;
    canvas.addEventListener(
      "pointerdown",
      (event) => {
        cancelAnimationFrame(this.hoverFrame);
        this.hoverFrame = 0;
        if (event.pointerType === "touch" && !event.isPrimary) {
          // A second finger always takes over for the camera, including
          // when the first one landed on a petal instead of the backdrop.
          const previous = this.drag;
          this.drag = null;
          if (previous?.id && previous.active) {
            this.onTransform(previous.id, {}, "end");
            this.centerDetail();
          }
          this.controls.enableRotate = true;
          return;
        }
        if (event.button !== 0 || this.drag) return;
        const id = this.pick(event);
        const plane = new THREE.Plane();
        const offset = new THREE.Vector3();
        if (id) {
          // Keep the touch pointer registered with OrbitControls for pinch.
          if (event.pointerType === "touch") this.controls.enableRotate = false;
          else this.controls.enabled = false;
          const object = this.stems.get(id)!.object;
          const head = object.head.getWorldPosition(new THREE.Vector3());
          plane.setFromNormalAndCoplanarPoint(this.camera.getWorldDirection(new THREE.Vector3()), head);
          const intersection = this.raycaster.ray.intersectPlane(plane, new THREE.Vector3());
          if (intersection) offset.copy(head).sub(intersection);
        }
        // OrbitControls captures empty-space drags only when enabled.
        // A locked-view press may still end outside the canvas.
        if (id || !this.interactionEnabled) canvas.setPointerCapture(event.pointerId);
        this.drag = {
          id,
          x: event.clientX,
          y: event.clientY,
          active: false,
          plane,
          offset,
          pointerId: event.pointerId,
        };
      },
      { ...options, capture: true },
    );
    canvas.addEventListener(
      "pointermove",
      (event) => {
        const drag = this.drag;
        if (drag && drag.pointerId !== event.pointerId) return;
        if (!drag?.id) {
          // A dense bouquet can have several hundred thousand triangles.
          // Coalesce mouse hover tests, never raycast during a pinch or orbit.
          if (drag || event.pointerType === "touch" || event.buttons) return;
          hover = event;
          if (!this.hoverFrame)
            this.hoverFrame = requestAnimationFrame(() => {
              this.hoverFrame = 0;
              canvas.style.cursor = this.pick(hover)
                ? "pointer"
                : this.interactionEnabled
                  ? "grab"
                  : "default";
            });
          return;
        }
        if (!drag.active && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 5) return;
        if (!drag.active) {
          drag.active = true;
          this.onSelect(drag.id);
          this.onTransform(drag.id, {}, "start");
        }
        canvas.style.cursor = "grabbing";
        this.pointerRay(event);
        const intersection = this.raycaster.ray.intersectPlane(drag.plane, new THREE.Vector3());
        if (!intersection) return;
        const root = this.stems.get(drag.id)?.object.position;
        // Delete or undo can remove a flower during a held drag.
        if (!root) return;
        const direction = intersection.add(drag.offset).sub(root);
        if (direction.lengthSq() > 0.01) this.onTransform(drag.id, poseFromVector(direction), "move");
      },
      options,
    );
    const finish = (event: PointerEvent) => {
      if (!this.drag || this.drag.pointerId !== event.pointerId) return;
      const drag = this.drag;
      this.drag = null;
      if (drag.active && drag.id) {
        this.onTransform(drag.id, {}, "end");
        this.centerDetail();
      } else if (
        event.type === "pointerup" &&
        Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 5
      )
        this.onSelect(drag.id);
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
      this.controls.enableRotate = true;
      this.controls.enabled = this.interactionEnabled;
      canvas.style.cursor = this.interactionEnabled ? "grab" : "default";
    };
    canvas.addEventListener("pointerup", finish, options);
    canvas.addEventListener("pointercancel", finish, options);
    canvas.addEventListener(
      "lostpointercapture",
      (event) => {
        if (this.drag?.pointerId === event.pointerId) finish(event);
      },
      options,
    );
    canvas.addEventListener(
      "webglcontextlost",
      (event) => {
        event.preventDefault();
        this.scene.environment = null;
        // Remove disposal listeners tied to the old WebGL context before
        // the renderer replaces it. The CPU geometry and images stay intact.
        this.releaseGraphics();
        this.container.dispatchEvent(new CustomEvent("studio-context-lost", { bubbles: true }));
      },
      options,
    );
    canvas.addEventListener(
      "webglcontextrestored",
      () => {
        // The procedural environment has no CPU copy for Three to upload.
        this.environment = reflections(this.renderer);
        this.scene.environment = this.environment.texture;
        this.renderer.shadowMap.needsUpdate = true;
        this.requestRender();
      },
      options,
    );
  }

  private image(
    scene: THREE.Scene,
    camera: THREE.OrthographicCamera | THREE.PerspectiveCamera,
    size: number,
    transparent: boolean,
    mime: ImageFormat,
  ) {
    // Use the screen pipeline: ordinary render targets omit renderer tone mapping.
    const previousSize = this.renderer.getSize(new THREE.Vector2());
    const previousRatio = this.renderer.getPixelRatio();
    const previousColor = this.renderer.getClearColor(new THREE.Color());
    const previousAlpha = this.renderer.getClearAlpha();
    const pendingShadow = this.renderer.shadowMap.needsUpdate;
    try {
      this.renderer.setDrawingBufferSize(size, size, 1);
      this.renderer.setClearColor(0xffffff, transparent ? 0 : 1);
      if (camera instanceof THREE.PerspectiveCamera) this.renderFrame(camera);
      else this.renderer.render(scene, camera);
      return this.renderer.domElement.toDataURL(mime, 0.89);
    } finally {
      this.renderer.setDrawingBufferSize(previousSize.x, previousSize.y, previousRatio);
      this.renderer.setClearColor(previousColor, previousAlpha);
      if (scene === this.scene) this.renderFrame(this.camera);
      else {
        this.renderer.shadowMap.needsUpdate = pendingShadow;
        this.requestRender();
      }
    }
  }

  thumbnail(
    kind: FlowerKind | VaseKind,
    color: string,
    isVase = false,
    seed = SAMPLE_SEEDS[kind as FlowerKind],
  ): string {
    const key = `${kind}:${color}:${seed}`;
    const cached = this.thumbnails.get(key);
    if (cached) return cached;
    const scene = new THREE.Scene();
    scene.environment = this.environment.texture;
    scene.environmentIntensity = 0.42;
    lights(scene, false);
    const model = isVase
      ? createVase(kind as VaseKind, color)
      : createFlower(kind as FlowerKind, color, seed);
    if (model instanceof Flower) {
      model.place({ x: 0, z: 0, height: 1, rotation: 0, tilt: 0 });
      model.position.y = 0;
    }
    scene.add(model);
    const [half, targetY] = isVase
      ? [0.695, 0.58]
      : {
          eucalyptus: [0.716, 1.02],
          cosmos: [0.354, 1.414],
          rose: [0.444, 1.445],
          tulip: [0.431, 1.401],
          anemone: [0.382, 1.417],
          hydrangea: [0.441, 1.47],
          chamomile: [0.415, 1.347],
          gypsophila: [0.489, 1.334],
        }[kind as FlowerKind];
    const camera = this.sampleCamera;
    camera.left = camera.bottom = -half;
    camera.right = camera.top = half;
    camera.zoom = 1;
    camera.updateProjectionMatrix();
    camera.position.set(-0.37, targetY + (isVase ? 0.97 : 1.89), 4);
    camera.lookAt(0, targetY, 0);
    try {
      const image = this.image(scene, camera, 256, true, "image/webp");
      if (this.thumbnails.size >= 48) this.thumbnails.delete(this.thumbnails.keys().next().value!);
      this.thumbnails.set(key, image);
      return image;
    } finally {
      disposeObject(model);
    }
  }

  private portraitSize(camera: THREE.PerspectiveCamera) {
    // A square print has the same composition on phones and wide displays.
    // The full bouquet gets a margin even for unusually long or tilted stems.
    camera.position.sub(this.controls.target).setLength(DISTANCE);
    camera.position.y += 1.435;
    camera.updateMatrixWorld();
    this.bouquet.updateMatrixWorld(true);
    let half = 1.835;
    const transform = new THREE.Matrix4();
    const box = new THREE.Box3();
    this.bouquet.traverseVisible((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const shape = child.geometry;
      if (!shape.boundingBox) shape.computeBoundingBox();
      transform.multiplyMatrices(camera.matrixWorldInverse, child.matrixWorld);
      box.copy(shape.boundingBox).applyMatrix4(transform);
      const extent = Math.max(box.max.x, box.max.y, -box.min.x, -box.min.y);
      if ((extent * DISTANCE) / -box.max.z + 0.12 < half) return;
      // Check the actual contour only when the conservative box might clip.
      const point = new THREE.Vector3();
      const vertices = shape.getAttribute("position");
      for (let i = 0; i < vertices.count; i++) {
        point.fromBufferAttribute(vertices, i).applyMatrix4(transform);
        const radius = Math.max(Math.abs(point.x), Math.abs(point.y));
        half = Math.max(half, (radius * DISTANCE) / -point.z + 0.12);
      }
    });
    return half;
  }

  capture(size = 900, mime: ImageFormat = "image/jpeg"): string {
    const camera = this.exportCamera.copy(this.camera);
    const half = this.detail
      ? DISTANCE * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * Math.min(camera.aspect, 1)
      : this.portraitSize(camera);
    camera.aspect = 1;
    camera.fov = fieldOfView(half);
    camera.updateProjectionMatrix();
    return this.image(this.scene, camera, size, false, mime);
  }

  private releaseGraphics() {
    this.room.dispose();
    this.lens.dispose();
    disposeObject(this.scene);
    this.environment.dispose();
  }

  dispose() {
    this.abort.abort();
    window.clearTimeout(this.settleTimer);
    this.resizeObserver.disconnect();
    cancelAnimationFrame(this.pendingFrame);
    cancelAnimationFrame(this.hoverFrame);
    this.controls.dispose();
    this.releaseGraphics();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.thumbnails.clear();
  }
}
