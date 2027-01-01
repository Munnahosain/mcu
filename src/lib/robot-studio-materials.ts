import type * as Three from "three";

/** Fine moulded-plastic grain and brushed trim maps for the robot's shell. */
export function createRobotStudio(THREE: typeof Three, renderer: Three.WebGLRenderer) {
  const size = 64;
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const hash = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    const grain = hash - Math.floor(hash);
    const brushed = Math.sin(x * 0.18 + y * 0.035) * 0.48 + Math.sin(x * 0.43 - y * 0.11) * 0.22;
    height[y * size + x] = 0.5 + brushed * 0.12 + (grain - 0.5) * 0.08;
  }
  const normal = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const ao = new Uint8Array(size * size * 4);
  const at = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4;
    const nx = (at(x - 1, y) - at(x + 1, y)) * 0.1;
    const ny = (at(x, y - 1) - at(x, y + 1)) * 0.1;
    const length = Math.hypot(nx, ny, 1);
    normal.set([Math.round((nx / length * .5 + .5) * 255), Math.round((ny / length * .5 + .5) * 255), Math.round((1 / length * .5 + .5) * 255), 255], i);
    const r = Math.round(166 + height[y * size + x] * 62);
    rough.set([r, r, r, 255], i);
    const a = Math.round(224 + height[y * size + x] * 30);
    ao.set([a, a, a, 255], i);
  }
  const texture = (data: Uint8Array) => {
    const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipMapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  };
  const normalMap = texture(normal), roughnessMap = texture(rough), aoMap = texture(ao);

  // A generated HDR studio environment with broad softboxes for glossy surfaces.
  const w = 128, h = 64, pixels = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / w, v = y / h;
    const panel = (cx: number, cy: number, sx: number, sy: number) =>
      Math.exp(-Math.pow((u - cx) / sx, 4) - Math.pow((v - cy) / sy, 4));
    const key = panel(.22, .36, .09, .19) * 3.5;
    const rim = panel(.72, .4, .06, .16) * 2.2;
    const base = .18 + .24 * (1 - v);
    pixels.set([base + key + rim * .45, base + key * .95 + rim * .65, base + key * .9 + rim, 1], (y * w + x) * 4);
  }
  const hdr = new THREE.DataTexture(pixels, w, h, THREE.RGBAFormat, THREE.FloatType);
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  hdr.needsUpdate = true;
  let environment: Three.WebGLRenderTarget | null = null;
  let pmrem: Three.PMREMGenerator | null = null;
  try {
    pmrem = new THREE.PMREMGenerator(renderer);
    environment = pmrem.fromEquirectangular(hdr);
  } catch {
    // Direct lighting remains available on devices without HDR rendering support.
  } finally {
    hdr.dispose();
    pmrem?.dispose();
  }
  return {
    normalMap, roughnessMap, aoMap, environment: environment?.texture ?? null,
    dispose() { normalMap.dispose(); roughnessMap.dispose(); aoMap.dispose(); environment?.dispose(); },
  };
}
