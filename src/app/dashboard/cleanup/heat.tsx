"use client";

// Fire, lava, ice and the cooling turbine, all drawn live by one shared WebGL context
// (browsers only allow a handful), then copied into each canvas that asks for it.
import { useEffect, useRef } from "react";

const VERTEX = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAGMENT = `
precision highp float;
uniform vec2 res;
uniform float time, heat, mode, angle, blur, steam, seed;

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 hash2(vec2 p){ return vec2(hash(p), hash(p + 19.19)); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
}
float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ v += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; } return v; }
// Thin branching needles, like frost growing on glass.
float feather(vec2 p){
  float v = 0.0, a = 0.6;
  vec2 w = vec2(fbm(p * 0.7), fbm(p * 0.7 + 4.2)) * 2.4;
  for (int i = 0; i < 4; i++){
    vec2 q = mat2(0.8, 0.6, -0.6, 0.8) * (p + w);
    v += a * pow(1.0 - abs(2.0 * noise(q * vec2(1.0, 4.5)) - 1.0), 5.0);
    p = mat2(0.5, 0.87, -0.87, 0.5) * p * 1.9 + 7.3; a *= 0.66;
  }
  return v;
}
// Distance to the nearest border between cells: cracks in rock and in ice.
float cracks(vec2 p){
  vec2 i = floor(p), f = fract(p); float a = 8.0, b = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
    vec2 g = vec2(float(x), float(y)); float d = length(g + hash2(i + g) - f);
    if (d < a){ b = a; a = d; } else if (d < b) b = d;
  }
  return b - a;
}
vec3 fireColor(float t){
  vec3 c = mix(vec3(0.32, 0.01, 0.0), vec3(0.95, 0.16, 0.01), smoothstep(0.0, 0.42, t));
  c = mix(c, vec3(1.0, 0.56, 0.05), smoothstep(0.36, 0.72, t));
  return mix(c, vec3(1.0, 0.92, 0.62), smoothstep(0.7, 1.0, t));
}
void over(inout vec4 base, vec3 c, float a){ a = clamp(a, 0.0, 1.0); base = vec4(c * a, a) + base * (1.0 - a); }

vec4 field(vec2 uv){
  float aspect = res.x / res.y; vec2 p = vec2(uv.x * aspect, uv.y);
  vec4 col = vec4(0.0);
  float warm = smoothstep(0.2, 0.45, heat), flame = smoothstep(0.36, 0.68, heat), lava = smoothstep(0.66, 0.95, heat);
  float cold = 1.0 - smoothstep(0.08, 0.34, heat);

  if (cold > 0.0){
    float n = fbm(p * 7.0 + seed);
    float edge = min(min(uv.x, 1.0 - uv.x) * aspect, min(uv.y, 1.0 - uv.y));
    float frost = smoothstep(0.22, 0.0, edge + (n - 0.5) * 0.26);
    float needle = smoothstep(0.35, 1.3, feather(p * 17.0));
    float haze = fbm(p * 34.0);
    over(col, mix(vec3(0.5, 0.72, 0.92), vec3(0.95, 0.98, 1.0), needle), frost * (0.2 + haze * 0.34 + needle * 0.42) * cold);
    float mist = fbm(vec2(p.x * 1.7 - time * 0.09, p.y * 3.2 + time * 0.03));
    over(col, vec3(0.62, 0.84, 1.0), smoothstep(0.42, 0.95, mist) * (1.0 - uv.y) * 0.55 * cold);
    vec2 g = p * 16.0; g.y += time * 0.55; vec2 id = floor(g);
    vec2 d = fract(g) - 0.5 - (hash2(id) - 0.5) * 0.6; d.x += sin(time + hash(id) * 6.28) * 0.12;
    over(col, vec3(0.9, 0.97, 1.0), step(0.86, hash(id + 3.0)) * smoothstep(0.09, 0.0, length(d)) * 0.8 * cold);
  }
  if (warm > 0.0){
    over(col, vec3(1.0, 0.32, 0.03), pow(1.0 - uv.y, 2.2) * (0.2 + 0.28 * lava) * warm * (0.9 + 0.1 * sin(time * 2.3)));
  }
  if (lava > 0.0){
    vec2 q = p * 4.2 + vec2(fbm(p * 3.0), fbm(p * 3.0 + 7.0)) * 0.9;
    float e = cracks(q), pulse = 0.72 + 0.28 * sin(time * 1.7 + fbm(p * 2.0) * 9.0);
    float reach = smoothstep(0.62 * lava + 0.12, 0.0, uv.y + (fbm(p * 2.4) - 0.5) * 0.3);
    over(col, mix(vec3(0.09, 0.025, 0.02), vec3(0.2, 0.06, 0.03), fbm(q * 3.0)), reach * 0.88 * lava);
    over(col, fireColor(0.3 + 0.6 * pulse * smoothstep(0.12, 0.0, e)), reach * lava * (smoothstep(0.13, 0.0, e) + smoothstep(0.42, 0.0, e) * 0.3 * pulse));
  }
  if (flame > 0.0){
    vec2 q = vec2(p.x * 4.2, uv.y * 1.9 - time * 1.6);
    float warp = fbm(q * 1.4 + vec2(0.0, -time * 0.7));
    float n = fbm(q + vec2(warp * 1.3, warp * 0.6));
    float height = 0.14 + 0.24 * flame + 0.18 * lava;
    float body = clamp((n - 0.5) * 3.2 + (height - uv.y) * 1.25, 0.0, 1.0) * smoothstep(height + 0.36, 0.0, uv.y);
    over(col, fireColor(body * 0.92), smoothstep(0.04, 0.7, body) * flame * 0.9);
  }
  if (warm > 0.0){
    for (int i = 0; i < 2; i++){
      float k = float(i);
      vec2 g = p * (11.0 + k * 8.0); g.y -= time * (2.4 + k * 1.3); g.x += sin(g.y * 0.8 + k * 3.0) * 0.35;
      vec2 id = floor(g); vec2 d = fract(g) - 0.5 - (hash2(id) - 0.5) * 0.6;
      float spark = step(0.9, hash(id + 7.0 + k)) * smoothstep(0.1, 0.0, length(d * vec2(1.6, 0.8)));
      over(col, vec3(1.0, 0.66, 0.2), spark * warm * (1.0 - uv.y) * (0.6 + 0.4 * sin(time * 9.0 + hash(id) * 6.28)));
    }
  }
  if (steam > 0.0){
    float n = fbm(vec2(p.x * 2.6 + fbm(p * 2.0 - time * 0.2), uv.y * 2.4 - time * 0.75));
    over(col, vec3(0.82, 0.88, 0.93), smoothstep(0.4, 0.82, n) * steam * 0.75);
  }
  return col;
}

// A space-map bubble: a molten rock when it is big, a ball of ice when it is small.
vec4 orb(vec2 uv){
  vec2 p = (uv * 2.0 - 1.0) * 1.12; float r = length(p);
  vec4 col = vec4(0.0);
  float hot = smoothstep(0.34, 0.72, heat);
  vec3 halo = mix(vec3(0.45, 0.78, 1.0), vec3(1.0, 0.33, 0.04), hot);
  over(col, halo, smoothstep(1.12, 0.94, r) * step(0.985, r) * (0.3 + 0.35 * hot * (0.7 + 0.3 * sin(time * 2.0 + seed * 6.0))));
  if (r < 1.0){
    float z = sqrt(1.0 - r * r); vec3 n = vec3(p, z);
    vec3 light = normalize(vec3(-0.5, 0.65, 0.6));
    vec2 s = p / (z * 0.65 + 0.55) + seed * 9.0;
    vec2 warp = vec2(fbm(s * 2.2), fbm(s * 2.2 + 5.0));
    float grain = fbm(s * 5.0);
    float diff = clamp(dot(n, light), 0.0, 1.0);

    vec3 ice = mix(vec3(0.05, 0.2, 0.36), vec3(0.42, 0.72, 0.92), diff * 0.8 + grain * 0.35);
    ice += vec3(0.55, 0.72, 0.85) * smoothstep(0.08, 0.0, cracks(s * 2.6 + warp)) * 0.55;
    ice = mix(ice, vec3(0.86, 0.95, 1.0), smoothstep(0.5, 0.85, fbm(s * 3.0 - 2.0)) * 0.6);
    ice += vec3(0.6, 0.85, 1.0) * pow(1.0 - z, 2.5) * 0.7 + vec3(1.0) * pow(max(dot(reflect(-light, n), vec3(0, 0, 1)), 0.0), 40.0);

    float e = cracks(s * 2.3 + warp * 1.1 + vec2(0.0, time * 0.035));
    float flow = fbm(s * 3.0 + vec2(time * 0.22, -time * 0.16));
    float pulse = 0.7 + 0.3 * sin(time * 1.9 + flow * 8.0 + seed * 5.0);
    float vein = smoothstep(0.04 + 0.14 * hot, 0.0, e);
    vec3 rock = vec3(0.19, 0.085, 0.05) * (0.3 + grain * 1.1) * (0.35 + diff);
    rock += fireColor(clamp(0.25 + flow * pulse, 0.0, 1.0)) * (vein + smoothstep(0.4, 0.0, e) * 0.28 * pulse) * (0.45 + 0.75 * hot);
    rock += vec3(1.0, 0.24, 0.02) * pow(1.0 - z, 2.0) * (0.35 + 0.6 * hot);

    over(col, mix(ice, rock, smoothstep(0.28, 0.55, heat)), smoothstep(1.0, 1.0 - 4.0 / res.x, r));
  }
  return col;
}

// Jet engine intake seen from the front, with real motion blur and cold air around it.
vec4 turbine(vec2 uv){
  vec2 p = (uv * 2.0 - 1.0) * 1.34; float r = length(p), a = atan(p.y, p.x);
  vec4 col = vec4(0.0);
  vec3 cool = vec3(0.55, 0.8, 1.0), ember = vec3(1.0, 0.36, 0.08);
  vec3 rim = mix(cool, ember, smoothstep(0.1, 0.7, heat));
  over(col, rim, smoothstep(1.34, 1.0, r) * step(1.0, r) * 0.3);
  if (r < 1.0){
    vec3 duct = vec3(0.012, 0.016, 0.022) + rim * 0.07 * (1.0 - r);
    vec3 blades = vec3(0.0);
    for (int i = 0; i < 12; i++){
      float t = a + angle - float(i) / 12.0 * blur;
      float ph = t * 24.0 / 6.28318 + pow(r, 1.5) * 2.3;
      float f = fract(ph), id = mod(floor(ph), 24.0);
      float cover = smoothstep(0.0, 0.05, f) * smoothstep(0.86, 0.8, f);
      float face = 0.1 + 0.55 * pow(f, 1.6) + 0.55 * smoothstep(0.66, 0.84, f);
      float side = 0.55 + 0.6 * pow(max(cos(a - 2.2), 0.0), 2.0) + 0.3 * pow(max(cos(a + 0.9), 0.0), 3.0);
      vec3 metal = vec3(0.66, 0.73, 0.83) * face * side * (0.45 + 0.75 * r) * (0.92 + 0.16 * hash(vec2(id, 1.0)));
      blades += mix(duct, metal + rim * pow(f, 6.0) * 0.18, cover);
    }
    blades /= 12.0;
    over(col, blades, smoothstep(0.87, 0.855, r));
    over(col, duct, smoothstep(0.855, 0.87, r));
    // polished intake lip
    if (r > 0.87){
      float x = (r - 0.87) / 0.13, round_ = sin(x * 3.14159);
      float spec = pow(max(cos(a - 2.1), 0.0), 8.0) + 0.6 * pow(max(cos(a + 1.0), 0.0), 14.0);
      vec3 lip = vec3(0.2, 0.23, 0.28) * (0.35 + round_) + vec3(0.9, 0.95, 1.0) * spec * round_ * 0.8 + rim * (1.0 - x) * 0.22;
      lip *= 0.94 + 0.12 * noise(vec2(r * 260.0, a * 3.0));
      col = vec4(lip, 1.0) * smoothstep(1.0, 0.992, r);
    }
    // spinner cone with its white swirl
    if (r < 0.3){
      float h = sqrt(max(0.0, 1.0 - pow(r / 0.3, 2.0)));
      vec3 n = normalize(vec3(p / 0.3, h + 0.35));
      vec3 cone = vec3(0.07, 0.08, 0.1) + vec3(0.5, 0.55, 0.62) * pow(max(dot(n, normalize(vec3(-0.5, 0.6, 0.6))), 0.0), 5.0);
      float swirl = 0.0;
      for (int i = 0; i < 8; i++){
        float s = fract((a + angle - float(i) / 8.0 * blur) / 6.28318 + r * 3.3);
        swirl += smoothstep(0.0, 0.03, s) * smoothstep(0.13, 0.08, s) * smoothstep(0.02, 0.07, r) * smoothstep(0.25, 0.18, r);
      }
      cone = mix(cone, vec3(0.86, 0.9, 0.95), swirl / 8.0);
      over(col, cone, smoothstep(0.3, 0.29, r));
    }
  }
  float speed = clamp(blur * 4.5, 0.0, 1.0);
  float wind = noise(vec2(a * 17.0 + r * 2.0, r * 3.0 - time * 7.0)) * noise(vec2(a * 41.0, r * 5.0 - time * 11.0));
  over(col, mix(cool, vec3(1.0), 0.45), smoothstep(0.34, 0.8, wind) * speed * (1.0 - heat * 0.7) * smoothstep(1.34, 0.7, r) * smoothstep(0.25, 0.75, r));
  return col;
}

void main(){
  vec2 uv = gl_FragCoord.xy / res;
  gl_FragColor = mode < 0.5 ? field(uv) : mode < 1.5 ? orb(uv) : turbine(uv);
}`;

export type HeatMode = "field" | "orb" | "turbine";
type Frame = { heat: number; angle?: number; blur?: number; steam?: number };
type Surface = { canvas: HTMLCanvasElement; mode: HeatMode; seed: number; read: (time: number, dt: number) => Frame };

const MODES: Record<HeatMode, number> = { field: 0, orb: 1, turbine: 2 };
// Soft things are drawn small and stretched, which keeps the graphics card cool.
const SCALE: Record<HeatMode, number> = { field: 0.6, orb: 1, turbine: 1 };
const surfaces = new Set<Surface>();
let renderer: { canvas: HTMLCanvasElement; gl: WebGLRenderingContext; uniform: (name: string) => WebGLUniformLocation | null } | null | undefined;
let frame = 0;
let last = 0;

function createRenderer() {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl", { premultipliedAlpha: true });
  if (!gl) return null;
  const program = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.warn("heat shader:", gl.getShaderInfoLog(shader));
      return null;
    }
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "p");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const cache = new Map<string, WebGLUniformLocation | null>();
  const uniform = (name: string) => cache.get(name) ?? cache.set(name, gl.getUniformLocation(program, name)).get(name)!;
  canvas.addEventListener("webglcontextlost", () => { renderer = undefined; });
  return { canvas, gl, uniform };
}

function draw(now: number, still: boolean) {
  if (renderer === undefined) renderer = createRenderer();
  if (!renderer) return;
  const { canvas, gl, uniform } = renderer;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const time = still ? 12 : now / 1000;
  const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
  for (const surface of surfaces) {
    const target = surface.canvas;
    const width = Math.round(target.clientWidth * ratio * SCALE[surface.mode]);
    const height = Math.round(target.clientHeight * ratio * SCALE[surface.mode]);
    if (!width || !height) continue;
    if (target.width !== width || target.height !== height) { target.width = width; target.height = height; }
    // Grow only: resizing a WebGL canvas for every surface is slow.
    if (canvas.width < width) canvas.width = width;
    if (canvas.height < height) canvas.height = height;
    const state = surface.read(time, dt);
    gl.viewport(0, 0, width, height);
    gl.uniform2f(uniform("res"), width, height);
    gl.uniform1f(uniform("time"), time);
    gl.uniform1f(uniform("mode"), MODES[surface.mode]);
    gl.uniform1f(uniform("seed"), surface.seed);
    gl.uniform1f(uniform("heat"), state.heat);
    gl.uniform1f(uniform("angle"), state.angle ?? 0);
    gl.uniform1f(uniform("blur"), state.blur ?? 0);
    gl.uniform1f(uniform("steam"), state.steam ?? 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const context = target.getContext("2d");
    context?.clearRect(0, 0, width, height);
    context?.drawImage(canvas, 0, canvas.height - height, width, height, 0, 0, width, height);
  }
}

function loop(now: number) {
  frame = surfaces.size ? requestAnimationFrame(loop) : 0;
  const fast = [...surfaces].some((s) => s.mode === "turbine");
  if (now - last >= (fast ? 14 : 31)) draw(now, false);
}

/** A live canvas of fire, ice or turbine. `heat` runs from 0 (frozen) to 1 (erupting). */
export function Heat({ mode, heat = 0, seed = 0, read, className }: { mode: HeatMode; heat?: number; seed?: number; read?: Surface["read"]; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef({ heat, read });
  useEffect(() => { live.current = { heat, read }; }, [heat, read]);
  useEffect(() => {
    // The shown temperature glides towards the real one.
    let shown: number | null = null;
    const surface: Surface = {
      canvas: canvas.current!,
      mode,
      seed,
      read: (time, dt) => {
        if (live.current.read) return live.current.read(time, dt);
        shown = shown === null ? live.current.heat : shown + (live.current.heat - shown) * Math.min(1, dt * 2);
        return { heat: shown };
      },
    };
    surfaces.add(surface);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!still && !frame) frame = requestAnimationFrame(loop);
    return () => { surfaces.delete(surface); };
  }, [mode, seed]);
  // With motion turned off there is no loop, so redraw when the temperature changes.
  useEffect(() => {
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const once = window.setTimeout(() => draw(performance.now(), true), 80);
    return () => window.clearTimeout(once);
  }, [heat]);
  return <canvas ref={canvas} aria-hidden className={className} />;
}

const GB = 1024 ** 3;
/** How hot a pile of junk looks: ice under 2 GB, lava beyond 10 GB. */
export function junkHeat(bytes: number) {
  const steps = [[0, 0], [2, 0.3], [5, 0.62], [10, 0.86], [20, 1]];
  const gb = bytes / GB;
  for (let i = 1; i < steps.length; i++) {
    const [a, x] = steps[i - 1];
    const [b, y] = steps[i];
    if (gb <= b) return x + ((gb - a) / (b - a)) * (y - x);
  }
  return 1;
}

const ease = (from: number, to: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Full-screen cooling down: the turbine spins up, blows the fire out and frosts the screen. */
export function Cooling({ from, onCancel }: { from: number; onCancel: (() => void) | null }) {
  const clock = useRef({ start: 0, angle: 0 });
  const elapsed = (time: number) => {
    if (!clock.current.start) clock.current.start = time;
    return time - clock.current.start;
  };
  const room = (time: number) => {
    const t = elapsed(time);
    return { heat: Math.max(from, 0.45) * (1 - ease(0.7, 3.6, t)), steam: ease(0.9, 2, t) * (1 - ease(2.8, 4.4, t)) };
  };
  const fan = (time: number, dt: number) => {
    const t = elapsed(time);
    const speed = ease(0, 2.2, t);
    clock.current.angle = (clock.current.angle + speed * 15 * dt) % (Math.PI * 2);
    return { heat: room(time).heat, angle: clock.current.angle, blur: speed * 0.22 };
  };
  return (
    <div role="status" aria-label="Cleaning" className="cl-cooling fixed inset-0 z-50">
      <Heat mode="field" read={room} className="absolute inset-0 h-full w-full" />
      <div className="relative flex h-full flex-col items-center justify-center gap-6">
        <Heat mode="turbine" read={fan} className="aspect-square w-[min(68vh,78vw,520px)]" />
        {onCancel && <button type="button" onClick={onCancel} className="rounded-full border border-white/30 bg-black/50 px-6 py-2 text-sm font-semibold text-white">Cancel</button>}
      </div>
    </div>
  );
}
