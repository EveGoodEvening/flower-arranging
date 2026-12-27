import * as THREE from "three";

const coordinates = `
  varying vec2 vUv;
  uniform sampler2D zBuffer;
  uniform vec3 range;
  uniform vec2 viewSize;
  uniform bool perspective, macro;
  uniform vec2 aperture;
  uniform sampler2D image;
  float defocus(float distance) {
    return macro ? smoothstep(.08, 1.53, abs(distance)) : smoothstep(.18, 2.45, abs(distance));
  }
  const mat2 spiral = mat2(-.73737, .67549, -.67549, -.73737);
  float distanceFromFocus(vec2 uv) {
    float z = texture2D(zBuffer, uv).x;
    float depth = perspective ? range.x * range.y / mix(range.y, range.x, z)
                              : mix(range.x, range.y, z);
    return depth - range.z;
  }
  float noise() {
    return fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .005837))));
  }
`;

// One extra geometry pass supplies the depth for both petal occlusion and
// depth of field. The colour comes from the already tone-mapped framebuffer.
export class Lens {
  private readonly depthMaterial = new THREE.MeshDepthMaterial({
    side: THREE.DoubleSide,
    colorWrite: false,
  });
  private readonly depth = new THREE.WebGLRenderTarget(1, 1, {
    depthTexture: new THREE.DepthTexture(1, 1),
  });
  private readonly shade = new THREE.WebGLRenderTarget(1, 1, {
    depthBuffer: false,
  });
  private readonly screen = new THREE.FramebufferTexture(1, 1);
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly plane = new THREE.PlaneGeometry(2, 2);
  private readonly optics = {
    zBuffer: { value: this.depth.depthTexture },
    range: { value: new THREE.Vector3() },
    viewSize: { value: new THREE.Vector2() },
    perspective: { value: false },
    aperture: { value: new THREE.Vector2() },
    macro: { value: false },
    image: { value: this.screen },
  };

  private pass(fragment: string, uniforms = {}) {
    return new THREE.Mesh(
      this.plane,
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        uniforms: { ...this.optics, ...uniforms },
        vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }`,
        fragmentShader: coordinates + fragment,
      }),
    );
  }

  // Evaluate the circular aperture together with occlusion at lower
  // resolution. A foreground petal can only veil the background within
  // its own blur radius. In-focus edges keep the original MSAA colour.
  private readonly occlusion = this.pass(`
    vec3 bokeh(float center, float grain) {
      vec3 color = texture2D(image, vUv).rgb;
      float blur = defocus(center);
      if (blur < .016) return color;
      vec2 dir = vec2(cos(2.4 * grain), sin(2.4 * grain));
      vec3 sum = color * color;
      float total = 1.0;
      int count = macro ? 48 : 24;
      for (int i = 0; i < count; ++i) {
        float r = sqrt((float(i) + .5) / float(count)) * blur;
        vec2 uv = vUv + aperture * dir * r;
        float tap = distanceFromFocus(uv);
        float weight = tap + .033 < center ? smoothstep(-.075, .045, defocus(tap) - r) : 1.;
        vec3 value = texture2D(image, uv).rgb;
        sum += weight * value * value;
        total += weight;
        dir = spiral * dir;
      }
      return sqrt(sum / total);
    }
    void main() {
      float center = distanceFromFocus(vUv);
      vec2 size = viewSize * (perspective ? center + range.z : 1.);
      vec3 point = vec3((vUv - .5) * size, -center);
      vec3 normal = normalize(cross(dFdx(point), dFdy(point)));
      float angle = 6.283 * noise();
      vec2 dir = vec2(cos(angle), sin(angle));
      float ao = 0.0;
      for (int i = 0; i < 24; i++) {
        float f = (float(i) + .5) / 24.;
        vec2 offset = dir * (.008 + .224 * f * f);
        float tap = distanceFromFocus(vUv + offset / size);
        vec3 delta = vec3(offset, center - tap);
        float d = length(delta);
        float proximity = max(0., dot(delta, normal) / d - .087);
        ao += proximity * (1. - smoothstep(.015, .35, d));
        dir = spiral * dir;
      }
      gl_FragColor = vec4(bokeh(center, noise()), min(.416, 1.47 * ao / 24.));
    }`);

  private readonly composite = this.pass(
    `
    uniform sampler2D shadows;
    uniform vec2 pixel;
    float shade(float center) {
      // Smooth the sparse samples only across nearby surfaces. Do not copy
      // occlusion from a leaf edge to the wall behind it.
      float shade = 0., total = 0.;
      for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
          vec2 uv = vUv + pixel * vec2(float(x), float(y));
          float delta = abs(distanceFromFocus(uv) - center);
          float weight = 1. - smoothstep(.012, .085, delta);
          shade += texture2D(shadows, uv).a * weight;
          total += weight;
        }
      }
      return 1. - shade / max(total, 1.);
    }
    void main() {
      float center = distanceFromFocus(vUv);
      float blur = defocus(center);
      float grain = noise();
      vec3 color = mix(texture2D(image, vUv).rgb, texture2D(shadows, vUv).rgb,
        smoothstep(.007, .138, blur));
      color *= mix(shade(center), 1., .78 * blur);
      color *= 1. - .096 * smoothstep(.21, .78, length(vUv - .5));
      gl_FragColor = vec4(color + .006 * (grain - .5), 1.0);
    }`,
    {
      shadows: { value: this.shade.texture },
      pixel: { value: new THREE.Vector2() },
    },
  );

  apply(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.OrthographicCamera | THREE.PerspectiveCamera,
    focus: number,
    close: boolean,
  ) {
    const { width, height } = renderer.getDrawingBufferSize(new THREE.Vector2());
    if (this.depth.width !== width || this.depth.height !== height) {
      this.screen.dispose();
      this.screen.image.width = width;
      this.screen.image.height = height;
      this.screen.magFilter = this.screen.minFilter = THREE.LinearFilter;
      this.screen.needsUpdate = true;
      this.depth.setSize(width, height);
      this.shade.setSize(Math.ceil(width * 0.65), Math.ceil(height * 0.65));
    }
    const { viewSize, range, perspective } = this.optics;
    const projection = camera.projectionMatrix.elements;
    viewSize.value.set(2 / projection[0], 2 / projection[5]);
    perspective.value = camera instanceof THREE.PerspectiveCamera;
    range.value.set(camera.near, camera.far, focus);
    this.optics.macro.value = close;
    const radius = Math.min(width, height) * (close ? 0.015 : 0.0078);
    this.optics.aperture.value.set(radius / width, radius / height);
    renderer.copyFramebufferToTexture(this.screen);
    const previous = scene.overrideMaterial;
    const target = renderer.getRenderTarget();
    try {
      scene.overrideMaterial = this.depthMaterial;
      renderer.setRenderTarget(this.depth);
      renderer.render(scene, camera);
      renderer.setRenderTarget(this.shade);
      renderer.render(this.occlusion, this.camera);
    } finally {
      renderer.setRenderTarget(target);
      scene.overrideMaterial = previous;
    }
    this.composite.material.uniforms.pixel.value.set(1 / this.shade.width, 1 / this.shade.height);
    renderer.render(this.composite, this.camera);
  }

  dispose() {
    this.depth.dispose();
    this.shade.dispose();
    this.screen.dispose();
    this.depthMaterial.dispose();
    this.plane.dispose();
    this.occlusion.material.dispose();
    this.composite.material.dispose();
  }
}
