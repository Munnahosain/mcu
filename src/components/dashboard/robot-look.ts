// How the little robot is lit and finished: surface maps, a studio sky, soft shadows, light beams,
// particles and motion blur. Everything is drawn in code, so there are no files to load.
import type * as Three from "three";

type THREE = typeof Three;
const SIZE = 128;

/** Smooth noise that tiles, used for the grain of the shell and metal. */
function noise() {
  const grid = 32;
  const values = Array.from({ length: grid * grid }, () => Math.random());
  const at = (x: number, y: number) => values[(y % grid) * grid + (x % grid)];
  const smooth = (x: number, y: number) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = (x - ix) ** 2 * (3 - 2 * (x - ix));
    const fy = (y - iy) ** 2 * (3 - 2 * (y - iy));
    const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * fx;
    const bottom = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * fx;
    return top + (bottom - top) * fy;
  };
  return (x: number, y: number) => smooth((x / SIZE) * grid, (y / SIZE) * grid);
}

export function surfaceMaps(T: THREE) {
  const height = noise();
  const normal = new Uint8Array(SIZE * SIZE * 4);
  const rough = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = (y * SIZE + x) * 4;
      const dx = height(x + 1, y) - height(x - 1 + SIZE, y);
      const dy = height(x, y + 1) - height(x, y - 1 + SIZE);
      normal.set([128 - dx * 127, 128 - dy * 127, 255, 255], i);
      const r = 190 + height((x * 3) % SIZE, (y * 3) % SIZE) * 65;
      rough.set([r, r, r, 255], i);
    }
  }
  const map = (data: Uint8Array) => {
    const texture = new T.DataTexture(data, SIZE, SIZE);
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.repeat.set(2, 2);
    texture.generateMipmaps = true;
    texture.minFilter = T.LinearMipmapLinearFilter;
    texture.magFilter = T.LinearFilter;
    texture.needsUpdate = true;
    return texture;
  };
  return { normalMap: map(normal), roughnessMap: map(rough) };
}

function canvas(width: number, height: number, paint: (context: CanvasRenderingContext2D) => void) {
  const element = document.createElement("canvas");
  element.width = width;
  element.height = height;
  paint(element.getContext("2d")!);
  return element;
}

/** A high-range studio sky: soft boxes brighter than white, which is what makes reflections read. */
export function studioSky(T: THREE, renderer: Three.WebGLRenderer) {
  const sky = new T.Scene();
  const dome = new T.Mesh(
    new T.SphereGeometry(10, 32, 16),
    new T.ShaderMaterial({
      side: T.BackSide,
      vertexShader: "varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "varying vec3 p; void main(){ float h = normalize(p).y; vec3 c = mix(vec3(0.07, 0.06, 0.12), vec3(0.35, 0.4, 0.55), smoothstep(-0.5, 0.15, h)); gl_FragColor = vec4(mix(c, vec3(0.9, 0.95, 1.1), smoothstep(0.15, 0.95, h)), 1.0); }",
    }),
  );
  sky.add(dome);
  const box = (x: number, y: number, z: number, w: number, h: number, color: number, power: number) => {
    const panel = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power), side: T.DoubleSide }));
    panel.position.set(x, y, z);
    panel.lookAt(0, 0, 0);
    sky.add(panel);
  };
  box(-5, 4, 5, 5, 3, 0xffffff, 5);
  box(7, 1, 2, 1.2, 6, 0x8fd8ff, 3);
  box(-6, -1, -4, 2, 5, 0xff9ad5, 2.5);
  const pmrem = new T.PMREMGenerator(renderer);
  const target = pmrem.fromScene(sky, 0.03);
  pmrem.dispose();
  sky.traverse((item) => {
    if (item instanceof T.Mesh) { item.geometry.dispose(); (item.material as Three.Material).dispose(); }
  });
  return target;
}

/** A soft round spot of light or shade. */
export function spot(T: THREE) {
  return new T.CanvasTexture(canvas(64, 64, (context) => {
    const fade = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    fade.addColorStop(0, "rgba(255,255,255,1)");
    fade.addColorStop(0.35, "rgba(255,255,255,0.6)");
    fade.addColorStop(1, "rgba(255,255,255,0)");
    context.fillStyle = fade;
    context.fillRect(0, 0, 64, 64);
  }));
}

/** Ambient occlusion baked into the corners of a shape: `shade` says how much light each point gets. */
export function occlude(T: THREE, geometry: Three.BufferGeometry, shade: (x: number, y: number, z: number) => number) {
  const at = geometry.attributes.position;
  const colors = new Float32Array(at.count * 3);
  for (let i = 0; i < at.count; i++) colors.fill(shade(at.getX(i), at.getY(i), at.getZ(i)), i * 3, i * 3 + 3);
  geometry.setAttribute("color", new T.BufferAttribute(colors, 3));
  return geometry;
}

/** A short round part with bevelled edges, standing along the y axis. */
export function bevelled(T: THREE, radius: number, height: number, bevel: number) {
  const points = [new T.Vector2(0, -height / 2)];
  for (let i = 0; i <= 4; i++) {
    const a = (i / 4) * (Math.PI / 2);
    points.push(new T.Vector2(radius - bevel + Math.sin(a) * bevel, -height / 2 + bevel - Math.cos(a) * bevel));
  }
  for (let i = 0; i <= 4; i++) {
    const a = (i / 4) * (Math.PI / 2);
    points.push(new T.Vector2(radius - bevel + Math.cos(a) * bevel, height / 2 - bevel + Math.sin(a) * bevel));
  }
  points.push(new T.Vector2(0, height / 2));
  return new T.LatheGeometry(points, 32);
}

/** A cone of light that fades towards its wide end. */
export function beam(T: THREE) {
  const geometry = new T.ConeGeometry(0.85, 2, 32, 1, true);
  geometry.translate(0, -1, 0);
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    uniforms: { power: { value: 0 } },
    vertexShader: "varying float along; varying vec3 n; varying vec3 v; void main(){ along = -position.y / 2.0; n = normalMatrix * normal; vec4 mv = modelViewMatrix * vec4(position, 1.0); v = -mv.xyz; gl_Position = projectionMatrix * mv; }",
    fragmentShader: "uniform float power; varying float along; varying vec3 n; varying vec3 v; void main(){ float edge = pow(abs(dot(normalize(n), normalize(v))), 2.0); float a = power * edge * (1.0 - along); gl_FragColor = vec4(0.35, 0.9, 1.0, a); }",
  });
  return new T.Mesh(geometry, material);
}

export type Burst = "spark" | "snow" | "glitter";

const KINDS: Record<Burst, { color: number[]; speed: number; lift: number; gravity: number; life: number }> = {
  spark: { color: [0xffd36b, 0xff9a3c, 0xffffff], speed: 1.6, lift: 0.9, gravity: 4.5, life: 0.6 },
  snow: { color: [0xffffff, 0xbfe8ff, 0x8fd8ff], speed: 0.7, lift: 0.5, gravity: 0.7, life: 2 },
  glitter: { color: [0xff5fa2, 0xffc533, 0x35c8ff], speed: 1.5, lift: 1.4, gravity: 2.6, life: 1.3 },
};

export function particles(T: THREE, map: Three.Texture, count = 90) {
  const at = new Float32Array(count * 3).fill(99);
  const colors = new Float32Array(count * 3);
  const bits = Array.from({ length: count }, () => ({ vx: 0, vy: 0, vz: 0, life: 0, gravity: 0 }));
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.BufferAttribute(at, 3));
  geometry.setAttribute("color", new T.BufferAttribute(colors, 3));
  const points = new T.Points(geometry, new T.PointsMaterial({ map, size: 0.14, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }));
  points.frustumCulled = false;
  const color = new T.Color();
  let next = 0;
  return {
    points,
    emit(kind: Burst, amount: number, x: number, y: number, z = 0.5) {
      const k = KINDS[kind];
      for (let n = 0; n < amount; n++) {
        const i = next++ % count;
        const a = Math.random() * Math.PI * 2;
        const v = k.speed * (0.4 + Math.random() * 0.6);
        bits[i] = { vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6 + k.lift * Math.random(), vz: Math.random() * 0.4, life: k.life * (0.6 + Math.random() * 0.4), gravity: k.gravity };
        at.set([x, y, z], i * 3);
        color.set(k.color[i % k.color.length]).toArray(colors, i * 3);
      }
      geometry.attributes.color.needsUpdate = true;
    },
    step(dt: number) {
      bits.forEach((bit, i) => {
        if (bit.life <= 0) return;
        bit.life -= dt;
        bit.vy -= bit.gravity * dt;
        at[i * 3] += bit.vx * dt;
        at[i * 3 + 1] += bit.vy * dt;
        at[i * 3 + 2] += bit.vz * dt;
        if (bit.life <= 0) at[i * 3] = 99;
      });
      geometry.attributes.position.needsUpdate = true;
    },
  };
}
