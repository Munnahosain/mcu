"use client";

// The temperature of the PC: flowing light, a glass fan and glass spheres, icy blue when
// clean and ember red when full. One shared WebGL context draws them all (browsers only
// allow a handful) and copies each picture into the canvas that asked for it.
import { useEffect, useRef } from "react";
import { Frost } from "./frost";
import { playSound } from "@/lib/sounds";

const VERTEX = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAGMENT = `
precision highp float;
uniform vec2 res;
uniform float time, heat, mode, angle, spin, pulse, mid, seed;

float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
}
float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ v += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return v; }
// Ice blue, then gold, orange and red. It passes through pale light, never green.
vec3 temp(float x){
  vec3 c = mix(vec3(0.16, 0.52, 1.0), vec3(0.42, 0.82, 1.0), smoothstep(0.0, 0.26, x));
  c = mix(c, vec3(1.0, 0.9, 0.72), smoothstep(0.3, 0.42, x));
  c = mix(c, vec3(1.0, 0.66, 0.08), smoothstep(0.42, 0.55, x));
  c = mix(c, vec3(1.0, 0.38, 0.02), smoothstep(0.58, 0.74, x));
  return mix(c, vec3(1.0, 0.11, 0.05), smoothstep(0.76, 0.94, x));
}
// The bright part of the same light: white frost when cold, yellow flame when hot.
vec3 glint(float x){ return mix(vec3(0.9, 0.98, 1.0), vec3(1.0, 0.86, 0.3), smoothstep(0.34, 0.6, x)); }
void over(inout vec4 base, vec3 c, float a){ a = clamp(a, 0.0, 1.0); base = vec4(c * a, a) + base * (1.0 - a); }

// Ribbons of light drifting across a card.
vec4 field(vec2 uv){
  float aspect = res.x / res.y;
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - mid);
  vec4 col = vec4(0.0);
  float edge = smoothstep(0.0, 0.3, uv.x) * smoothstep(1.0, 0.7, uv.x);
  over(col, temp(heat), (1.0 - smoothstep(0.0, 0.75, length(p * vec2(0.75, 1.0)))) * (0.09 + 0.1 * heat));
  for (int i = 0; i < 6; i++){
    float k = float(i);
    float y = (k - 2.5) * 0.04 + sin(p.x * (1.7 + k * 0.33) + angle * 1.3 + k * 1.9) * (0.06 + 0.1 * heat)
      + (fbm(vec2(p.x * 2.0 - angle * 0.6, k)) - 0.5) * (0.16 + 0.14 * heat);
    float d = abs(p.y - y);
    float w = 0.012 + 0.01 * sin(p.x * 3.0 + k + angle);
    float x = clamp(heat + (k - 2.5) * 0.045, 0.0, 1.0);
    float core = smoothstep(0.004, 0.0, d);
    over(col, mix(temp(x), glint(heat), core * 0.6), (exp(-d / w) * 0.26 + core * 0.5) * edge);
  }
  // Sparks rise when hot; slow frost motes drift down when cold.
  float hot = smoothstep(0.45, 0.8, heat), cold = 1.0 - smoothstep(0.1, 0.32, heat);
  vec2 g = vec2(uv.x * aspect, uv.y) * 22.0; g.y += (cold > 0.0 ? angle * 1.5 : -angle * 2.4);
  vec2 id = floor(g), o = fract(g) - 0.5 - (vec2(hash(id), hash(id + 7.0)) - 0.5) * 0.6;
  float dotShape = step(0.93, hash(id + 3.0)) * smoothstep(0.09, 0.0, length(o * vec2(1.3, 1.0)));
  over(col, glint(heat), dotShape * (hot * (1.0 - uv.y * 0.6) + cold * 0.8));
  if (pulse > 0.0 && pulse < 1.0){
    float ring = exp(-abs(length(p) - 0.15 - pulse * 1.1) * (30.0 - pulse * 18.0));
    over(col, vec3(0.75, 0.93, 1.0), ring * (1.0 - pulse));
  }
  return col;
}

// Glass blades, curved and motion blurred.
float rotor(vec2 p, float ang){
  float r = length(p), a = atan(p.y, p.x), v = 0.0;
  for (int i = 0; i < 10; i++){
    float f = fract((a + ang - float(i) * (0.004 + 0.022 * spin)) * 11.0 / 6.28318 + r * r * 2.1);
    v += smoothstep(0.0, 0.55, f) * smoothstep(0.86, 0.8, f) * f;
  }
  return v / 10.0 * smoothstep(0.2, 0.3, r) * smoothstep(1.0, 0.9, r);
}

// The fan. Its rim is 1/1.3 of the half width, so the glow has room around it.
vec4 fan(vec2 uv){
  vec2 p = (uv * 2.0 - 1.0) * 1.3; float r = length(p), a = atan(p.y, p.x);
  vec3 hue = temp(heat), hi = glint(heat);
  vec4 col = vec4(0.0);
  over(col, hue, step(1.0, r) * exp(-(r - 1.0) * 9.0) * (0.3 + 0.25 * heat + 0.2 * spin) * smoothstep(1.3, 1.12, r));
  over(col, vec3(0.025, 0.04, 0.06) + hue * 0.07, smoothstep(1.0, 0.985, r) * 0.92);
  float b = rotor(p / 0.93, angle);
  over(col, mix(hue, hi, pow(b, 2.2) * 0.8), b * (1.15 + spin * 0.6) * step(r, 1.0));
  over(col, mix(hue, hi, 0.45), exp(-abs(r - 1.0) * 46.0) * 0.95);
  over(col, hue, exp(-abs(r - 1.14) * 120.0) * 0.45 * step(0.5, fract(a / 6.28318 * 88.0 + angle * 0.4)));
  over(col, mix(hue, hi, 0.5), exp(-r * r * 9.0) * (0.12 + spin * 0.55));
  return col;
}

// Glowing metal: white hot at the bottom, through orange, to deep red at the top.
vec3 ember(float x){
  vec3 c = mix(vec3(0.62, 0.03, 0.0), vec3(1.0, 0.22, 0.0), smoothstep(0.0, 0.38, x));
  c = mix(c, vec3(1.0, 0.52, 0.0), smoothstep(0.32, 0.66, x));
  c = mix(c, vec3(1.0, 0.82, 0.14), smoothstep(0.6, 0.86, x));
  return mix(c, vec3(1.0, 0.97, 0.76), smoothstep(0.84, 1.0, x));
}

// A space-map bubble: cool glass when there is room, a glowing ball of heat when full.
vec4 orb(vec2 uv){
  vec2 q = (uv * 2.0 - 1.0) * 1.44; float r = length(q), a = atan(q.y, q.x);
  vec3 hue = temp(heat), hi = glint(heat);
  float burn = smoothstep(0.42, 0.7, heat);
  vec4 col = vec4(0.0);
  float fade = smoothstep(1.44, 1.2, r);
  over(col, mix(hue, vec3(1.0, 0.42, 0.0), burn), step(1.0, r) * exp(-(r - 1.0) * mix(11.0, 5.0, burn)) * (0.3 + 0.45 * burn) * fade);
  if (burn > 0.0 && r > 0.97){
    // Tongues of heat licking upwards, and a few sparks.
    float up = smoothstep(-0.35, 0.8, q.y / r);
    float n = fbm(vec2(q.x * 4.5 + seed * 7.0, q.y * 3.0 - time * 2.2));
    float tongue = smoothstep(0.12, 0.5, n - (r - 1.0) * 1.5 - 0.22);
    over(col, ember(0.75 - (r - 1.0) * 1.6), tongue * up * burn * fade);
    vec2 g = vec2(q.x * 9.0 + seed * 3.0, q.y * 9.0 - time * 5.0), id = floor(g);
    vec2 o = fract(g) - 0.5 - (vec2(hash(id), hash(id + 7.0)) - 0.5) * 0.5;
    over(col, vec3(1.0, 0.85, 0.35), step(0.9, hash(id + 2.0)) * smoothstep(0.16, 0.0, length(o)) * up * burn * fade);
  }
  if (r > 1.02) return col;
  float z = sqrt(max(0.0, 1.0 - r * r));
  vec2 s = q / (z * 0.8 + 0.6) * (1.3 + heat * 0.5) + seed * 9.0;
  vec2 w = vec2(fbm(s + vec2(0.0, angle * 0.25)), fbm(s + vec2(5.2, -angle * 0.25)));
  float f = fbm(s + 2.2 * vec2(fbm(s + 2.4 * w + vec2(1.7, angle * 0.18)), fbm(s + 2.4 * w + vec2(8.3, 2.8))));
  float fill = 0.3 + 0.68 * heat;
  float surface = q.y - (fill * 2.0 - 1.0) - 0.04 * sin(q.x * 5.0 + time * 1.7 + seed * 6.0) - 0.02 * sin(q.x * 11.0 - time * 2.3);
  float wet = smoothstep(0.03, -0.03, surface);
  vec3 liquid = hue * (0.12 + pow(f, 2.2) * 2.1) + hi * pow(max(f - 0.5, 0.0) * 2.6, 3.0);
  vec3 c = mix(hue * 0.07 + vec3(0.02, 0.03, 0.05), liquid, wet) * (0.6 + 0.4 * z);
  c += hue * smoothstep(0.05, 0.0, abs(surface)) * 0.5;
  // Heat rises through the ball in slow rolls.
  float roll = fbm(vec2(q.x * 2.2 + seed * 5.0, q.y * 2.2 - time * 0.7) + w * 1.6);
  vec3 glow = ember(clamp(0.52 - q.y * 0.4 + (roll - 0.5) * 1.1 + 0.05 * sin(time * 2.3 + seed * 9.0), 0.0, 1.0));
  c = mix(c, glow, burn);
  c += mix(mix(hue, vec3(1.0), 0.4), vec3(1.0, 0.55, 0.05), burn) * pow(1.0 - z, 3.0) * 0.8;
  vec2 g = mat2(0.8, 0.6, -0.6, 0.8) * (q - vec2(-0.38, 0.47)) / vec2(0.3, 0.13);
  c += vec3(1.0) * exp(-pow(dot(g, g), 2.0)) * mix(0.55, 0.3, burn);
  c += vec3(1.0) * smoothstep(0.035, 0.0, abs(r - 0.97)) * 0.3 * (1.0 - burn);
  over(col, c, smoothstep(1.0, 1.0 - 4.0 / res.x, r));
  return col;
}

void main(){
  vec2 uv = gl_FragCoord.xy / res;
  gl_FragColor = mode < 0.5 ? field(uv) : mode < 1.5 ? orb(uv) : fan(uv);
}`;

export type HeatMode = "field" | "orb" | "fan";
type Frame = { heat: number; angle: number; spin?: number; pulse?: number };
type Surface = { canvas: HTMLCanvasElement; mode: HeatMode; seed: number; mid: number; read: (time: number, dt: number) => Frame };

const MODES: Record<HeatMode, number> = { field: 0, orb: 1, fan: 2 };
// Soft things are drawn small and stretched, which keeps the graphics card cool.
const SCALE: Record<HeatMode, number> = { field: 0.75, orb: 1, fan: 1 };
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
    gl.uniform1f(uniform("angle"), state.angle);
    gl.uniform1f(uniform("spin"), state.spin ?? 0);
    gl.uniform1f(uniform("pulse"), state.pulse ?? 0);
    gl.uniform1f(uniform("mid"), surface.mid);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const context = target.getContext("2d");
    context?.clearRect(0, 0, width, height);
    context?.drawImage(canvas, 0, canvas.height - height, width, height, 0, 0, width, height);
  }
}

function loop(now: number) {
  frame = surfaces.size ? requestAnimationFrame(loop) : 0;
  const fast = [...surfaces].some((s) => s.mode === "fan");
  if (now - last >= (fast ? 14 : 31)) draw(now, false);
}

/** A live picture of the temperature. `heat` runs from 0 (icy) to 1 (red hot). */
export function Heat({ mode, heat = 0, seed = 0, mid = 0.5, read, className }: { mode: HeatMode; heat?: number; seed?: number; mid?: number; read?: Surface["read"]; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef({ heat, read });
  useEffect(() => { live.current = { heat, read }; }, [heat, read]);
  useEffect(() => {
    // The shown temperature glides towards the real one; hotter things move faster.
    let shown: number | null = null;
    let phase = seed * 10;
    const surface: Surface = {
      canvas: canvas.current!,
      mode,
      seed,
      mid,
      read: (time, dt) => {
        if (live.current.read) return live.current.read(time, dt);
        shown = shown === null ? live.current.heat : shown + (live.current.heat - shown) * Math.min(1, dt * 2);
        phase += dt * (0.25 + shown * 0.9);
        return { heat: shown, angle: phase };
      },
    };
    surfaces.add(surface);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches && !frame) frame = requestAnimationFrame(loop);
    return () => { surfaces.delete(surface); };
  }, [mode, seed, mid]);
  // With motion turned off there is no loop, so redraw when the temperature changes.
  useEffect(() => {
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const once = window.setTimeout(() => draw(performance.now(), true), 80);
    return () => window.clearTimeout(once);
  }, [heat]);
  return <canvas ref={canvas} aria-hidden className={className} />;
}

const GB = 1024 ** 3;
/** How hot a pile of junk looks: icy under 5 GB, yellow near 8 GB, red beyond 20 GB. */
export function junkHeat(bytes: number) {
  return along([[0, 0], [3, 0.18], [5, 0.3], [8, 0.5], [12, 0.7], [20, 0.92], [30, 1]], bytes / GB);
}

/** How hot a drive looks by the share of it in use: cold while there is room, fire when nearly full. */
export const driveHeat = (used: number) => along([[0, 0], [0.6, 0.18], [0.7, 0.34], [0.8, 0.52], [0.85, 0.68], [0.92, 0.86], [1, 1]], used);

function along(steps: number[][], value: number) {
  for (let i = 1; i < steps.length; i++) {
    const [a, x] = steps[i - 1];
    const [b, y] = steps[i];
    if (value <= b) return x + ((value - a) / (b - a)) * (y - x);
  }
  return 1;
}

/** The same scale for things drawn with CSS. */
export const heatColor = (heat: number) => (heat >= 0.76 ? "#ff3b26" : heat >= 0.58 ? "#ff7a12" : heat >= 0.36 ? "#ffb31f" : "#4cb8ff");

const ease = (from: number, to: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Full-screen cooling down: the fan spins up, the light turns icy and a cold wave goes out. */
export function Cooling({ from, bytes, format, onCancel }: { from: number; bytes: number; format: (n: number) => string; onCancel: (() => void) | null }) {
  const clock = useRef({ start: 0, fan: 0, flow: 0 });
  const count = useRef<HTMLSpanElement>(null);
  const elapsed = (time: number) => {
    if (!clock.current.start) clock.current.start = time;
    return time - clock.current.start;
  };
  const temperature = (t: number) => from * (1 - ease(0.8, 3.6, t));
  // Ice is heard as it starts to grow.
  useEffect(() => {
    const timer = window.setTimeout(() => playSound("freeze"), 3100);
    return () => window.clearTimeout(timer);
  }, []);
  const room = (time: number, dt: number) => {
    const t = elapsed(time);
    clock.current.flow += dt * (0.4 + 2.2 * ease(0, 1.6, t) * (1 - ease(3.4, 4.6, t)));
    return { heat: temperature(t), angle: clock.current.flow, pulse: (t - 3.5) / 1.1 };
  };
  const rotorFrame = (time: number, dt: number) => {
    const t = elapsed(time);
    const speed = ease(0, 1.8, t) * (1 - 0.75 * ease(3.6, 4.6, t));
    clock.current.fan += dt * (0.5 + speed * 11);
    if (count.current) count.current.textContent = format(bytes * (1 - ease(0.8, 3.6, t)));
    return { heat: temperature(t), angle: clock.current.fan, spin: speed };
  };
  return (
    <div role="status" aria-label="Cleaning" className="cl-cooling fixed inset-0 z-50">
      <Heat mode="field" read={room} className="absolute inset-0 h-full w-full" />
      <div className="relative flex h-full flex-col items-center justify-center gap-4">
        <div className="relative flex aspect-square w-[min(66vh,76vw,500px)] items-center justify-center">
          <Heat mode="fan" read={rotorFrame} className="absolute inset-0 h-full w-full" />
          <span ref={count} className="relative flex aspect-square w-[42%] items-center justify-center rounded-full bg-black/60 text-4xl font-extrabold tabular-nums text-white">{format(bytes)}</span>
        </div>
      </div>
      <Frost delay={3.1} />
      <div className="pointer-events-none !absolute inset-x-0 bottom-8 flex justify-center">
        {onCancel && <button type="button" onClick={onCancel} className="pointer-events-auto rounded-full border border-white/25 bg-black/50 px-6 py-2 text-sm font-semibold text-white">Cancel</button>}
      </div>
    </div>
  );
}
