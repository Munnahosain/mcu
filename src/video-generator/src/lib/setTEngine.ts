import type {
  AspectRatio,
  AssetSummary,
  ProceduralParams,
  VectorShape,
  VideoResolution,
} from '../types/studio';

// Deterministic Mulberry32 PRNG keyed by variationSeed
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function applyMotionCurve(t: number, curve: ProceduralParams['motionCurve']): number {
  const x = clamp01(t);
  switch (curve) {
    case 'linearLoop':
      return x;
    case 'easeOutExpo':
      return x === 1 ? 1 : 1 - Math.pow(2, -10 * x);
    case 'springSoft': {
      if (x === 0 || x === 1) return x;
      const c4 = (2 * Math.PI) / 3.4;
      return Math.min(1.06, Math.pow(2, -9 * x) * Math.sin((x * 10 - 0.75) * c4) + 1);
    }
    case 'easeInOutCubic':
    default:
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  }
}

function hexToRgbNorm(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean.length === 6 ? clean : '4F6BFF', 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function shiftHexColor(hex: string, hueShiftDeg: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const n = parseInt(clean, 16);
  let r = ((n >> 16) & 255) / 255;
  let g = ((n >> 8) & 255) / 255;
  let b = (n & 255) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }
  h = (((h * 360 + hueShiftDeg) % 360) + 360) % 360;
  h /= 360;

  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };

  if (s === 0) {
    r = g = b = l;
  } else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v * 255))).toString(16).padStart(2, '0'))
      .join('')
  );
}

export function resolveOutputDimensions(
  aspectRatio: AspectRatio,
  resolution: VideoResolution
): { width: number; height: number } {
  const longSideMap: Record<VideoResolution, number> = {
    '480p': 854,
    '540p': 960,
    '720p': 1280,
    '1080p': 1920,
    '4k': 2560, // Safe browser canvas capture resolution upscalable cleanly in FFmpeg
  };
  const longSide = longSideMap[resolution] ?? 1280;
  let w = 1280;
  let h = 720;
  switch (aspectRatio) {
    case '16:9':
      w = longSide;
      h = Math.round((longSide * 9) / 16);
      break;
    case '9:16':
      h = longSide;
      w = Math.round((longSide * 9) / 16);
      break;
    case '1:1':
      w = Math.min(longSide, 1440);
      h = w;
      break;
    case '4:3':
      w = longSide;
      h = Math.round((longSide * 3) / 4);
      break;
  }
  // Ensure even dimensions for H.264 yuv420p
  return { width: w - (w % 2), height: h - (h % 2) };
}

// ---------------- WEBGL2 VOLUMETRIC SHADER ENGINE ----------------

interface WebGLStage {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  program: WebGLProgram;
  uniforms: Record<string, WebGLUniformLocation | null>;
}

let cachedWebGLStage: WebGLStage | null = null;

const VERTEX_SHADER_SRC = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAGMENT_SHADER_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform vec2 uRes;
uniform float uT;
uniform float uSeed;
uniform float uAngleOffset;
uniform float uPhaseOffset;
uniform float uFreqScale;
uniform float uGrain;
uniform float uGlow;
uniform int uArchetype;
uniform vec3 uBg1;
uniform vec3 uBg2;
uniform vec3 uCol1;
uniform vec3 uCol2;
uniform vec3 uCol3;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = rot * p * 2.04 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

vec3 acesFilm(vec3 x) {
  float a = 2.51;
  float b = 0.03;
  float c = 2.43;
  float d = 0.59;
  float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y);
  float ca = cos(uAngleOffset);
  float sa = sin(uAngleOffset);
  uv = mat2(ca, -sa, sa, ca) * uv;

  // Periodic loop angle so t=0 and t=1 wrap seamlessly
  float theta = uT * 6.2831853 + uPhaseOffset;
  vec2 loopVec = vec2(cos(theta), sin(theta)) * 0.65;
  vec2 p = uv * (1.8 * uFreqScale) + vec2(sin(uSeed * 0.013), cos(uSeed * 0.017)) * 3.1;

  vec3 col = mix(uBg1, uBg2, clamp(vUv.y * 0.85 + 0.1, 0.0, 1.0));

  if (uArchetype == 1) {
    // liquid_chrome: glossy metallic specular contours
    float q = fbm(p + loopVec * 0.9);
    float r = fbm(p + vec2(q * 2.1, fbm(p * 1.4 - loopVec)) + loopVec * 0.5);
    float eps = 0.012;
    float rx = fbm(p + vec2(eps, 0.0) + vec2(q * 2.1, r) + loopVec * 0.5);
    float ry = fbm(p + vec2(0.0, eps) + vec2(q * 2.1, r) + loopVec * 0.5);
    vec3 norm = normalize(vec3((r - rx) * 18.0, (r - ry) * 18.0, 1.0));
    vec3 lightDir = normalize(vec3(cos(theta) * 0.7, sin(theta) * 0.6, 0.9));
    float diff = max(dot(norm, lightDir), 0.0);
    float spec = pow(max(dot(reflect(-lightDir, norm), vec3(0.0, 0.0, 1.0)), 0.0), 22.0);
    float fresnel = pow(1.0 - max(norm.z, 0.0), 3.0);
    col = mix(uBg1, uCol1 * 0.55 + uBg2 * 0.45, diff);
    col += uCol2 * fresnel * 0.85;
    col += mix(uCol3, vec3(1.0), 0.55) * spec * (0.85 + uGlow * 0.4);
  } else if (uArchetype == 2) {
    // ocean_caustics: luminous underwater refraction network
    vec2 cp = p * 1.45;
    float c1 = abs(sin(cp.x * 2.3 + fbm(cp + loopVec) * 4.5 + cos(theta)));
    float c2 = abs(sin(cp.y * 2.1 - fbm(cp * 1.2 - loopVec) * 4.2 + sin(theta)));
    float caustic = pow(1.0 - clamp(min(c1, c2), 0.0, 1.0), 5.0);
    float depthGlow = fbm(p * 0.9 + loopVec * 0.4);
    col = mix(uBg1, uCol1 * 0.45, depthGlow);
    col += (uCol2 * 0.7 + uCol3 * 0.5) * caustic * (1.1 + uGlow * 0.5);
  } else if (uArchetype == 5) {
    // bokeh_particles: dim studio gradient with soft drifting light pools
    float pools = 0.0;
    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      vec2 c = vec2(sin(theta + fi * 1.9 + uSeed * 0.01) * 0.55, cos(theta * 1.0 + fi * 2.3) * 0.38);
      float d = length(uv - c);
      pools += smoothstep(0.42 + 0.05 * fi, 0.0, d) * (0.35 + 0.08 * fi);
    }
    float haze = fbm(p * 0.5 + loopVec * 0.3);
    col = mix(uBg1, uBg2, haze);
    col += mix(uCol1, uCol2, clamp(vUv.x, 0.0, 1.0)) * pools * (0.55 + uGlow * 0.4);
    col += uCol3 * pow(pools, 2.0) * 0.25;
  } else if (uArchetype == 7) {
    // aurora_mesh: vertical luminous curtains over a dark horizon
    float curtain = 0.0;
    for (int i = 0; i < 4; i++) {
      float fi = float(i);
      float sway = sin(uv.x * (1.6 + fi * 0.5) * uFreqScale + theta + fi * 1.7) * 0.22
                 + fbm(vec2(uv.x * 1.4 + fi, loopVec.x * 0.6)) * 0.3;
      float band = smoothstep(0.5, 0.0, abs(uv.y - 0.12 - sway + fi * 0.07));
      float rays = 0.55 + 0.45 * fbm(vec2(uv.x * 9.0 + fi * 3.0, uv.y * 1.2 + loopVec.y * 0.4));
      curtain += band * rays * (0.55 - fi * 0.08);
      col += mix(uCol1, uCol2, fi / 3.0) * band * rays * 0.35 * (0.8 + uGlow * 0.5);
    }
    col += uCol3 * pow(clamp(curtain, 0.0, 1.0), 2.2) * 0.45;
    col *= smoothstep(-0.75, 0.05, uv.y + 0.5);
  } else if (uArchetype == 9) {
    // smoke_plumes: domain-warped tinted smoke rising through light
    vec2 sp = p * 0.9 + vec2(0.0, -uT * 1.0);
    float s1 = fbm(sp + loopVec * 0.5);
    float s2 = fbm(sp * 1.6 + vec2(s1 * 2.4, s1 * 1.1) - loopVec * 0.4);
    float plume = smoothstep(0.25, 0.85, s2);
    col = mix(uBg1, uBg2, s1);
    col += mix(uCol1, uCol2, s1) * plume * (0.5 + uGlow * 0.35);
    col += uCol3 * pow(plume, 3.0) * 0.4 * (0.5 + 0.5 * sin(theta + s1 * 6.0));
  } else if (uArchetype == 3 || uArchetype == 6) {
    // architectural_monoliths / geometric_prism: clean diagonal glass refraction planes
    float bands = 0.0;
    for (int i = 0; i < 4; i++) {
      float fi = float(i);
      float slant = (uArchetype == 3) ? 0.05 : 0.85;
      float w = sin((uv.x * (1.5 + fi * 0.6) + uv.y * slant) * uFreqScale + theta + fi * 1.3);
      float edge = smoothstep(0.06, 0.0, abs(w - 0.15));
      float body = smoothstep(-0.2, 0.75, w);
      col = mix(col, mix(uCol1, uCol2, fi / 3.0) * 0.55, body * 0.22);
      bands += edge * (0.45 - fi * 0.07);
    }
    col += uCol3 * bands * (0.9 + uGlow * 0.6);
  } else if (uArchetype == 4 || uArchetype == 8) {
    // silk_waves / harmonic_ribbons: flowing iridescent satin ribbons
    float acc = 0.0;
    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      float rf = (uArchetype == 8) ? 1.9 : 1.0;
      float wave = sin(uv.x * (2.1 + fi * 0.35) * uFreqScale * rf + theta + fi * 0.85) * 0.28
                 + cos(uv.x * 1.1 - theta + fi) * 0.12;
      float d = abs(uv.y - wave + (fi - 2.0) * 0.14);
      float ribbon = smoothstep(0.14, 0.005, d);
      vec3 rCol = mix(uCol1, mix(uCol2, uCol3, fi * 0.25), clamp(vUv.x, 0.0, 1.0));
      col += rCol * ribbon * (0.42 + uGlow * 0.2);
      acc += ribbon;
    }
    col += uBg2 * 0.15 * (1.0 - clamp(acc, 0.0, 1.0));
  } else {
    // volumetric_nebula / aurora_mesh / smoke_plumes / bokeh_particles
    float q1 = fbm(p + loopVec * 0.75);
    float q2 = fbm(p + vec2(q1 * 1.8, -q1 * 1.4) - loopVec * 0.65);
    float ridge = pow(clamp(1.0 - abs(q2 * 2.0 - 1.0), 0.0, 1.0), 2.2);
    float core = smoothstep(0.18, 0.88, q1);
    col = mix(uBg1, uBg2, core * 0.75);
    col += uCol1 * pow(q1, 1.6) * 0.75;
    col += uCol2 * ridge * (0.65 + uGlow * 0.45);
    col += uCol3 * pow(ridge, 2.5) * 0.55;
  }

  // Subtle radial vignette + studio film grain
  float vig = 1.0 - dot(uv * 0.62, uv * 0.62);
  col *= clamp(vig, 0.45, 1.05);
  float grain = (hash21(gl_FragCoord.xy + fract(uT * 37.0) * 100.0) - 0.5) * uGrain;
  col = acesFilm(max(col, vec3(0.0))) + grain;

  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

function getOrCreateWebGLStage(width: number, height: number): WebGLStage | null {
  try {
    if (!cachedWebGLStage) {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const gl = canvas.getContext('webgl2', {
        antialias: true,
        preserveDrawingBuffer: true,
      });
      if (!gl) return null;

      const compile = (type: number, src: string) => {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
          throw new Error(gl.getShaderInfoLog(s) || 'Shader error');
        }
        return s;
      };
      const vs = compile(gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
      const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
      const program = gl.createProgram()!;
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(program) || 'Program link error');
      }

      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
        gl.STATIC_DRAW
      );
      const loc = gl.getAttribLocation(program, 'aPos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      const uniformNames = [
        'uRes',
        'uT',
        'uSeed',
        'uAngleOffset',
        'uPhaseOffset',
        'uFreqScale',
        'uGrain',
        'uGlow',
        'uArchetype',
        'uBg1',
        'uBg2',
        'uCol1',
        'uCol2',
        'uCol3',
      ];
      const uniforms: Record<string, WebGLUniformLocation | null> = {};
      for (const name of uniformNames) {
        uniforms[name] = gl.getUniformLocation(program, name);
      }
      cachedWebGLStage = { canvas, gl, program, uniforms };
    }

    if (cachedWebGLStage.canvas.width !== width || cachedWebGLStage.canvas.height !== height) {
      cachedWebGLStage.canvas.width = width;
      cachedWebGLStage.canvas.height = height;
    }
    return cachedWebGLStage;
  } catch {
    return null;
  }
}

const ARCHETYPE_INDEX: Record<ProceduralParams['backdropArchetype'], number> = {
  volumetric_nebula: 0,
  liquid_chrome: 1,
  ocean_caustics: 2,
  architectural_monoliths: 3,
  silk_waves: 4,
  bokeh_particles: 5,
  geometric_prism: 6,
  aurora_mesh: 7,
  harmonic_ribbons: 8,
  smoke_plumes: 9,
};

function drawBackgroundLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  t: number,
  params: ProceduralParams,
  hasAsset: boolean
): void {
  const { backgroundStyle, variationMutation, palette } = params;
  const hue = variationMutation.hueShiftDeg;

  const bg1 = shiftHexColor(backgroundStyle.bgPrimary, hue * 0.5);
  const bg2 = shiftHexColor(backgroundStyle.bgSecondary, hue * 0.6);
  const c1 = shiftHexColor(palette[0] || backgroundStyle.accentColor, hue);
  const c2 = shiftHexColor(palette[1] || backgroundStyle.secondaryColor, hue);
  const c3 = shiftHexColor(palette[2] || '#FFFFFF', hue);

  // Use rich WebGL2 volumetric shader when rendering motion backgrounds or dark volumetric stages
  if (!hasAsset || backgroundStyle.mode === 'volumetric_mesh') {
    const stage = getOrCreateWebGLStage(width, height);
    if (stage) {
      const { gl, program, uniforms, canvas } = stage;
      gl.viewport(0, 0, width, height);
      gl.useProgram(program);
      gl.uniform2f(uniforms.uRes, width, height);
      gl.uniform1f(uniforms.uT, t);
      gl.uniform1f(uniforms.uSeed, params.variationSeed % 10000);
      gl.uniform1f(uniforms.uAngleOffset, (variationMutation.angleOffsetDeg * Math.PI) / 180);
      gl.uniform1f(uniforms.uPhaseOffset, variationMutation.phaseOffset);
      gl.uniform1f(uniforms.uFreqScale, variationMutation.frequencyScale);
      gl.uniform1f(uniforms.uGrain, backgroundStyle.grainAmount);
      gl.uniform1f(uniforms.uGlow, params.glowIntensity);
      gl.uniform1i(uniforms.uArchetype, ARCHETYPE_INDEX[params.backdropArchetype] ?? 0);
      gl.uniform3fv(uniforms.uBg1, hexToRgbNorm(bg1));
      gl.uniform3fv(uniforms.uBg2, hexToRgbNorm(bg2));
      gl.uniform3fv(uniforms.uCol1, hexToRgbNorm(c1));
      gl.uniform3fv(uniforms.uCol2, hexToRgbNorm(c2));
      gl.uniform3fv(uniforms.uCol3, hexToRgbNorm(c3));
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      ctx.drawImage(canvas, 0, 0, width, height);
      return;
    }
  }

  // Crisp studio gradient backdrop fallback / light_clean stage
  const angleRad = ((params.fillAngleDeg + variationMutation.angleOffsetDeg) * Math.PI) / 180;
  const cx = width / 2;
  const cy = height / 2;
  const rad = Math.max(width, height) * 0.7;
  const grad = ctx.createLinearGradient(
    cx - Math.cos(angleRad) * rad,
    cy - Math.sin(angleRad) * rad,
    cx + Math.cos(angleRad) * rad,
    cy + Math.sin(angleRad) * rad
  );
  grad.addColorStop(0, bg1);
  grad.addColorStop(1, bg2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle ambient rim glow behind asset
  if (backgroundStyle.mode !== 'light_clean') {
    const theta = t * Math.PI * 2;
    const gx = cx + Math.cos(theta + variationMutation.phaseOffset) * width * 0.08;
    const gy = cy + Math.sin(theta + variationMutation.phaseOffset) * height * 0.08;
    const radial = ctx.createRadialGradient(gx, gy, width * 0.02, gx, gy, width * 0.55);
    radial.addColorStop(0, `${c1}24`);
    radial.addColorStop(0.55, `${c2}0F`);
    radial.addColorStop(1, 'transparent');
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, width, height);
  }
}

function drawBokehOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  t: number,
  params: ProceduralParams
): void {
  const count = Math.min(90, Math.max(12, Math.round(params.particleDensity * 0.6)));
  const rng = mulberry32(params.variationSeed ^ 0x9e3779b9);
  const theta = t * Math.PI * 2;

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < count; i++) {
    const bx = rng() * width;
    const by = rng() * height;
    const radius = (0.004 + rng() * 0.022) * Math.min(width, height);
    const orbitR = (0.015 + rng() * 0.04) * Math.min(width, height);
    const phase = rng() * Math.PI * 2;
    const px = bx + Math.cos(theta + phase) * orbitR;
    const py = by + Math.sin(theta * 2 + phase) * orbitR * 0.65;
    const col = params.palette[i % params.palette.length] || params.backgroundStyle.accentColor;
    const alpha = 0.08 + 0.14 * (0.5 + 0.5 * Math.sin(theta + phase));

    const grad = ctx.createRadialGradient(px, py, 0, px, py, radius);
    grad.addColorStop(0, `${col}${Math.round(alpha * 255).toString(16).padStart(2, '0')}`);
    grad.addColorStop(1, 'transparent');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function getCameraTransform(
  width: number,
  height: number,
  t: number,
  params: ProceduralParams,
  viewBox: AssetSummary['viewBox']
): { scale: number; tx: number; ty: number; rot: number } {
  const margin = 0.72; // 14% breathing room on every side so logos NEVER clip
  const fitScale = Math.min(
    (width * margin) / Math.max(1, viewBox.width),
    (height * margin) / Math.max(1, viewBox.height)
  );
  const eased = applyMotionCurve(t, params.motionCurve);
  let driftScale = 1;
  let dx = 0;
  let dy = 0;
  let rot = 0;

  switch (params.cameraDrift) {
    case 'slow_push':
      driftScale = 0.94 + 0.07 * eased;
      break;
    case 'gentle_orbit':
      dx = Math.sin(t * Math.PI * 2) * width * 0.012;
      dy = Math.cos(t * Math.PI * 2) * height * 0.008;
      rot = Math.sin(t * Math.PI * 2) * 0.018;
      break;
    case 'parallax_float':
      dy = Math.sin(t * Math.PI * 2 + params.variationMutation.phaseOffset) * height * 0.014;
      break;
    case 'micro_drift':
      dx = (eased - 0.5) * width * 0.016;
      break;
    case 'none':
    default:
      break;
  }

  return {
    scale: fitScale * driftScale,
    tx: width / 2 + dx - (viewBox.x + viewBox.width / 2) * fitScale * driftScale,
    ty: height / 2 + dy - (viewBox.y + viewBox.height / 2) * fitScale * driftScale,
    rot,
  };
}

function shapeLocalProgress(
  t: number,
  index: number,
  total: number,
  staggerRatio: number
): number {
  if (total <= 1) return clamp01(t);
  const window = Math.max(0.2, 1 - staggerRatio);
  const start = (index / (total - 1)) * staggerRatio;
  return clamp01((t - start) / window);
}


// ---------- AI scene code (code mode) ----------
type SceneFn = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number, d: number, p: number, rand: () => number, noise: (x: number, y: number, z: number) => number, palette: string[], shapes: VectorShape[]) => void;
const sceneCache = new Map<string, SceneFn>();

function hash3(x: number, y: number, z: number): number {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 2147483647);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295 * 2 - 1;
}
function sceneNoise(x: number, y: number, z: number): number {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), k = zf * zf * (3 - 2 * zf);
  const l = (a: number, b: number, c: number) => a + (b - a) * c;
  return l(
    l(l(hash3(xi, yi, zi), hash3(xi + 1, yi, zi), u), l(hash3(xi, yi + 1, zi), hash3(xi + 1, yi + 1, zi), u), v),
    l(l(hash3(xi, yi, zi + 1), hash3(xi + 1, yi, zi + 1), u), l(hash3(xi, yi + 1, zi + 1), hash3(xi + 1, yi + 1, zi + 1), u), v),
    k
  );
}

/** Compiles AI scene code with browser globals shadowed. Throws on syntax errors. */
export function compileSceneCode(code: string): SceneFn {
  let fn = sceneCache.get(code);
  if (!fn) {
    const raw = new Function(
      'ctx', 'w', 'h', 't', 'd', 'p', 'rand', 'noise', 'palette', 'shapes',
      'window', 'document', 'globalThis', 'self', 'fetch', 'localStorage', 'sessionStorage', 'XMLHttpRequest', 'WebSocket', 'Function',
      `"use strict";\n${code}`
    );
    fn = (ctx, w, h, t, d, p, rand, noise, palette, shapes) =>
      raw(ctx, w, h, t, d, p, rand, noise, palette, shapes);
    sceneCache.set(code, fn);
    if (sceneCache.size > 8) sceneCache.delete(sceneCache.keys().next().value as string);
  }
  return fn;
}

/** Draws one frame of AI scene code; throws if the code errors. */
export function drawSceneCode(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  t01: number,
  params: ProceduralParams,
  shapes: VectorShape[]
): void {
  const fn = compileSceneCode(params.sceneCode || '');
  const d = Math.max(0.1, params.durationSec);
  const rand = mulberry32(params.variationSeed);
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  fn(ctx, width, height, t01 * d, d, t01, rand, sceneNoise, params.palette, shapes);
  ctx.restore();
}

/** Runs the scene at a few moments; returns an error message, or null when it draws something real. */
export function testSceneCode(
  params: ProceduralParams,
  shapes: VectorShape[]
): string | null {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 180;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const sums: number[] = [];
  try {
    for (const t of [0, 0.35, 0.7, 1]) {
      ctx.clearRect(0, 0, 320, 180);
      const start = performance.now();
      drawSceneCode(ctx, 320, 180, t, params, shapes);
      if (performance.now() - start > 400) return 'A frame took too long to draw; simplify the loops.';
      const px = ctx.getImageData(0, 0, 320, 180).data;
      let sum = 0, min = 255, max = 0;
      for (let i = 0; i < px.length; i += 16) {
        const v = px[i] + px[i + 1] + px[i + 2];
        sum += v;
        if (v < min) min = v;
        if (v > max) max = v;
      }
      if (max - min < 12) return 'The frame is blank or a single flat color.';
      sums.push(sum);
    }
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
  if (Math.max(...sums) - Math.min(...sums) < 1) return 'The animation does not change over time.';
  return null;
}

/**
 * Step 4 Unified Contract: setT(t) renders ANY effect deterministically at t ∈ [0, 1].
 */
/** Path2D for a shape, with its baked SVG transform applied. */
function buildShapePath(sh: VectorShape): Path2D {
  const base = new Path2D(sh.d);
  const m = sh.transform?.match(/matrix\(([^)]*)\)/);
  if (!m) return base;
  const [a, b, c, d, e, f] = m[1].trim().split(/\s+/).map(Number);
  const moved = new Path2D();
  moved.addPath(base, { a, b, c, d, e, f } as DOMMatrix2DInit);
  return moved;
}

export function renderFrameAtT(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  rawT: number,
  params: ProceduralParams,
  shapes: VectorShape[],
  viewBox: AssetSummary['viewBox']
): void {
  const t = clamp01(rawT);
  const hasAsset = shapes.length > 0;

  ctx.clearRect(0, 0, width, height);
  if (params.sceneCode) {
    try {
      drawSceneCode(ctx, width, height, t, params, shapes);
    } catch {
      ctx.fillStyle = params.backgroundStyle.bgPrimary;
      ctx.fillRect(0, 0, width, height);
    }
    return;
  }
  drawBackgroundLayer(ctx, width, height, t, params, hasAsset);

  if (!hasAsset && (params.effect === 'volumetric_backdrop' || params.backdropArchetype === 'bokeh_particles')) {
    drawBokehOverlay(ctx, width, height, t, params);
    return;
  }

  // Free-form custom LLM code execution with strict Safe Fallback
  if (params.effect === 'free_form' && params.freeFormCanvasCode) {
    try {
      const fn = new Function('ctx', 'w', 'h', 't', 'params', 'shapes', params.freeFormCanvasCode);
      ctx.save();
      fn(ctx, width, height, t, params, shapes);
      ctx.restore();
      return;
    } catch {
      // Step 6 Safe fallback inside runtime
    }
  }

  if (!hasAsset) {
    // Procedural geometric motion showcase when no SVG/logo uploaded
    drawBokehOverlay(ctx, width, height, t, params);
    return;
  }

  const cam = getCameraTransform(width, height, t, params, viewBox);
  const rng = mulberry32(params.variationSeed);
  const strokeNorm = params.strokeWidth / Math.max(0.15, cam.scale);

  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate(cam.rot);
  ctx.translate(-width / 2, -height / 2);
  ctx.translate(cam.tx, cam.ty);
  ctx.scale(cam.scale, cam.scale);

  const count = shapes.length;

  for (let i = 0; i < count; i++) {
    const sh = shapes[i];
    const localT = applyMotionCurve(
      shapeLocalProgress(t, i, count, params.staggerRatio),
      params.motionCurve
    );
    const fillColor = sh.fill === 'none' ? 'transparent' : sh.fill;
    const strokeColor =
      sh.stroke === 'none'
        ? sh.fill !== 'none'
          ? sh.fill
          : params.backgroundStyle.accentColor
        : sh.stroke;

    // Handle SVG <text> cleanly
    if (sh.tag === 'text' && sh.textContent) {
      ctx.save();
      ctx.globalAlpha = sh.opacity * clamp01(localT * 1.4);
      ctx.font = `600 ${sh.fontSize || 36}px Inter, system-ui, sans-serif`;
      ctx.fillStyle = fillColor === 'transparent' ? '#FFFFFF' : fillColor;
      ctx.textAlign = 'center';
      ctx.fillText(sh.textContent, sh.cx, sh.cy);
      ctx.restore();
      continue;
    }

    if (!sh.d) continue;
    const p2d = buildShapePath(sh);

    switch (params.effect) {
      case 'sketch_reveal': {
        const drawEnd = params.drawPhaseRatio;
        const outlineP = clamp01(localT / drawEnd);
        const hatchP = clamp01((localT - 0.15) / (drawEnd * 0.9));
        const fillP = clamp01((localT - drawEnd * 0.72) / (1 - drawEnd * 0.72));
        const len = Math.max(40, sh.approxLength);

        // 1. Progressive pencil/ink outline
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(sh.strokeWidth, strokeNorm * 0.95);
        ctx.strokeStyle = strokeColor;
        ctx.globalAlpha = sh.opacity * Math.min(1, outlineP * 1.2) * (1 - fillP * 0.45);
        ctx.setLineDash([len * outlineP, len + 20]);
        ctx.stroke(p2d);
        ctx.restore();

        // 2. Clipped architectural cross-hatching
        if (hatchP > 0 && fillP < 0.98) {
          ctx.save();
          ctx.clip(p2d);
          ctx.globalAlpha = sh.opacity * 0.45 * (1 - fillP);
          ctx.strokeStyle = strokeColor;
          ctx.lineWidth = strokeNorm * 0.45;
          const angle = ((params.hatchAngleDeg + params.variationMutation.angleOffsetDeg * 0.2) * Math.PI) / 180;
          const gap = Math.max(4, params.hatchGap / Math.max(0.25, cam.scale));
          ctx.translate(sh.cx, sh.cy);
          ctx.rotate(angle);
          const span = Math.hypot(sh.bbox.width, sh.bbox.height) * 0.75;
          const linesCount = Math.ceil((span * 2) / gap);
          const activeLines = Math.floor(linesCount * hatchP);
          ctx.beginPath();
          for (let l = -Math.floor(linesCount / 2); l <= -Math.floor(linesCount / 2) + activeLines; l++) {
            const xPos = l * gap;
            ctx.moveTo(xPos, -span);
            ctx.lineTo(xPos, span);
          }
          ctx.stroke();
          ctx.restore();
        }

        // 3. Final crisp color fill reveal
        if (fillP > 0 && fillColor !== 'transparent') {
          ctx.save();
          ctx.globalAlpha = sh.opacity * fillP;
          ctx.fillStyle = fillColor;
          ctx.fill(p2d, sh.fillRule || 'nonzero');
          ctx.restore();
        }
        break;
      }

      case 'draw_on':
      case 'neon_pulse': {
        const len = Math.max(40, sh.approxLength);
        const drawEnd = params.drawPhaseRatio;
        const strokeP = clamp01(localT / drawEnd);
        const fillP = clamp01((localT - drawEnd * 0.65) / (1 - drawEnd * 0.65));

        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        if (params.effect === 'neon_pulse' || params.glowIntensity > 0.35) {
          ctx.shadowColor = params.backgroundStyle.accentColor;
          ctx.shadowBlur = (params.effect === 'neon_pulse' ? 18 : 10) * params.glowIntensity;
        }
        ctx.strokeStyle = params.effect === 'neon_pulse' ? params.backgroundStyle.accentColor : strokeColor;
        ctx.lineWidth = Math.max(sh.strokeWidth, strokeNorm);
        ctx.setLineDash([len * strokeP, len + 30]);
        ctx.globalAlpha = sh.opacity * Math.min(1, strokeP * 1.4);
        ctx.stroke(p2d);
        ctx.restore();

        if (fillP > 0 && fillColor !== 'transparent') {
          ctx.save();
          ctx.globalAlpha = sh.opacity * fillP;
          ctx.fillStyle = fillColor;
          ctx.fill(p2d, sh.fillRule || 'nonzero');
          ctx.restore();
        }
        break;
      }

      case 'liquid_fill': {
        const outlineP = clamp01(localT / 0.35);
        const liquidP = clamp01((localT - 0.12) / 0.88);
        const len = Math.max(40, sh.approxLength);

        ctx.save();
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = Math.max(sh.strokeWidth, strokeNorm * 0.75);
        ctx.setLineDash([len * outlineP, len + 20]);
        ctx.globalAlpha = sh.opacity * 0.85;
        ctx.stroke(p2d);
        ctx.restore();

        if (liquidP > 0 && fillColor !== 'transparent') {
          ctx.save();
          ctx.clip(p2d);
          const ang = ((params.fillAngleDeg - 90) * Math.PI) / 180;
          ctx.translate(sh.cx, sh.cy);
          ctx.rotate(ang);
          const span = Math.hypot(sh.bbox.width, sh.bbox.height) * 0.75;
          const level = span - liquidP * span * 2.1;
          const waveAmp = (1 - liquidP) * span * 0.14;
          ctx.beginPath();
          ctx.moveTo(-span * 1.3, span * 1.4);
          for (let x = -span * 1.3; x <= span * 1.3; x += span * 0.12) {
            const y =
              level +
              Math.sin((x / Math.max(10, span)) * 7 + t * 14 + params.variationMutation.phaseOffset) *
                waveAmp;
            ctx.lineTo(x, y);
          }
          ctx.lineTo(span * 1.3, span * 1.4);
          ctx.closePath();
          ctx.fillStyle = fillColor;
          ctx.globalAlpha = sh.opacity;
          ctx.fill();
          ctx.restore();
        }
        break;
      }

      case 'glitch_in':
      case 'chromatic_split': {
        const settle = clamp01((localT - 0.75) / 0.25);
        const amp = (1 - settle) * sh.bbox.width * (params.effect === 'chromatic_split' ? 0.18 : 0.25);
        const jitter =
          params.effect === 'glitch_in'
            ? Math.sin(t * 62 + i * 3.1 + params.variationSeed) * amp
            : amp;

        if (amp > 0.4) {
          ctx.save();
          ctx.globalAlpha = sh.opacity * 0.55 * (1 - settle * 0.8);
          ctx.translate(-jitter, 0);
          ctx.fillStyle = '#00F5D4';
          if (fillColor !== 'transparent') ctx.fill(p2d, sh.fillRule || 'nonzero');
          ctx.restore();

          ctx.save();
          ctx.globalAlpha = sh.opacity * 0.55 * (1 - settle * 0.8);
          ctx.translate(jitter, params.effect === 'chromatic_split' ? amp * 0.25 : 0);
          ctx.fillStyle = '#FF3E7F';
          if (fillColor !== 'transparent') ctx.fill(p2d, sh.fillRule || 'nonzero');
          ctx.restore();
        }

        ctx.save();
        ctx.globalAlpha = sh.opacity * clamp01(localT * 1.25);
        if (fillColor !== 'transparent') {
          ctx.fillStyle = fillColor;
          ctx.fill(p2d, sh.fillRule || 'nonzero');
        }
        if (sh.stroke !== 'none') {
          ctx.strokeStyle = strokeColor;
          ctx.lineWidth = sh.strokeWidth;
          ctx.stroke(p2d);
        }
        ctx.restore();
        break;
      }

      case 'kinetic_shatter': {
        const angle = rng() * Math.PI * 2;
        const dist = Math.max(viewBox.width, viewBox.height) * 0.45 * (1 - localT);
        const spin = (rng() - 0.5) * 2.2 * (1 - localT);
        ctx.save();
        ctx.globalAlpha = sh.opacity * clamp01(localT * 1.35);
        ctx.translate(sh.cx + Math.cos(angle) * dist, sh.cy + Math.sin(angle) * dist);
        ctx.rotate(spin);
        ctx.scale(0.65 + 0.35 * localT, 0.65 + 0.35 * localT);
        ctx.translate(-sh.cx, -sh.cy);
        if (fillColor !== 'transparent') {
          ctx.fillStyle = fillColor;
          ctx.fill(p2d, sh.fillRule || 'nonzero');
        }
        if (sh.stroke !== 'none') {
          ctx.strokeStyle = strokeColor;
          ctx.lineWidth = sh.strokeWidth;
          ctx.stroke(p2d);
        }
        ctx.restore();
        break;
      }

      case 'extrude_orbit': {
        const layers = 8;
        const depth = (1 - clamp01((localT - 0.72) / 0.28)) * viewBox.width * 0.04;
        for (let l = layers; l >= 1; l--) {
          ctx.save();
          ctx.translate(depth * (l / layers), depth * 0.75 * (l / layers));
          ctx.globalAlpha = sh.opacity * 0.14 * clamp01(localT * 1.4);
          ctx.fillStyle = params.backgroundStyle.accentColor;
          ctx.fill(p2d, sh.fillRule || 'nonzero');
          ctx.restore();
        }
        ctx.save();
        ctx.globalAlpha = sh.opacity * clamp01(localT * 1.3);
        if (fillColor !== 'transparent') {
          ctx.fillStyle = fillColor;
          ctx.fill(p2d, sh.fillRule || 'nonzero');
        }
        ctx.restore();
        break;
      }

      case 'particles_coalesce': {
        const particleFade = 1 - clamp01((localT - 0.6) / 0.35);
        if (particleFade > 0.02) {
          const pCount = Math.max(8, Math.round(params.particleDensity / Math.max(1, count)));
          for (let p = 0; p < pCount; p++) {
            const ang = (p / pCount) * Math.PI * 2 + i * 0.7 + params.variationMutation.phaseOffset;
            const spread = (1 - localT) * Math.max(viewBox.width, viewBox.height) * 0.45;
            const px = sh.cx + Math.cos(ang + (1 - localT) * 3.0) * spread;
            const py = sh.cy + Math.sin(ang + (1 - localT) * 3.0) * spread;
            ctx.save();
            ctx.globalAlpha = particleFade * 0.85;
            ctx.fillStyle = fillColor !== 'transparent' ? fillColor : params.backgroundStyle.accentColor;
            ctx.beginPath();
            ctx.arc(px, py, strokeNorm * (1.2 - localT * 0.4), 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
        const reveal = clamp01((localT - 0.45) / 0.55);
        if (reveal > 0) {
          ctx.save();
          ctx.globalAlpha = sh.opacity * reveal;
          if (fillColor !== 'transparent') {
            ctx.fillStyle = fillColor;
            ctx.fill(p2d, sh.fillRule || 'nonzero');
          }
          ctx.restore();
        }
        break;
      }

      case 'fade_in':
      default: {
        ctx.save();
        ctx.globalAlpha = sh.opacity * localT;
        const s = 0.96 + 0.04 * localT;
        ctx.translate(sh.cx, sh.cy);
        ctx.scale(s, s);
        ctx.translate(-sh.cx, -sh.cy);
        if (fillColor !== 'transparent') {
          ctx.fillStyle = fillColor;
          ctx.fill(p2d, sh.fillRule || 'nonzero');
        }
        if (sh.stroke !== 'none') {
          ctx.strokeStyle = strokeColor;
          ctx.lineWidth = sh.strokeWidth;
          ctx.stroke(p2d);
        }
        ctx.restore();
        break;
      }
    }
  }

  ctx.restore();
}

/**
 * Step 5 Helper: Renders 6 keyframes (t = 0.0, 0.2, 0.4, 0.6, 0.8, 1.0) quickly at QA resolution.
 */
export function renderKeyframesForQA(
  params: ProceduralParams,
  shapes: VectorShape[],
  viewBox: AssetSummary['viewBox']
): string[] {
  const qaW = 512;
  const qaH = 288;
  const off = document.createElement('canvas');
  off.width = qaW;
  off.height = qaH;
  const ctx = off.getContext('2d');
  if (!ctx) return [];

  const times = [0.0, 0.2, 0.4, 0.6, 0.8, 1.0];
  return times.map((t) => {
    renderFrameAtT(ctx, qaW, qaH, t, params, shapes, viewBox);
    return off.toDataURL('image/png');
  });
}

/**
 * Step 4 Video Capture: Renders exact deterministic frames via setT(t) and captures WebM for FFmpeg H.264 transcoding.
 */
/** Frames a recording of this length contains. Shared by the recorder and the MP4 encoder. */
export function getProceduralFrameCount(durationSec: number, fps: number): number {
  return Math.max(24, Math.round(durationSec * fps));
}

// Recordings share one WebGL stage and one MediaRecorder pipeline, so they must never overlap.
let recordingQueue: Promise<unknown> = Promise.resolve();

function waitUntilVisible(): Promise<void> {
  if (typeof document === 'undefined' || document.visibilityState === 'visible') return Promise.resolve();
  return new Promise((resolve) => {
    const onChange = () => {
      if (document.visibilityState === 'visible') {
        document.removeEventListener('visibilitychange', onChange);
        resolve();
      }
    };
    document.addEventListener('visibilitychange', onChange);
  });
}

export function recordProceduralVideoToWebM(opts: {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  params: ProceduralParams;
  shapes: VectorShape[];
  viewBox: AssetSummary['viewBox'];
  fps: number;
  onProgress: (frameIndex: number, totalFrames: number) => void;
}): Promise<Blob> {
  const run = recordingQueue.then(() => recordNow(opts));
  recordingQueue = run.catch(() => undefined);
  return run;
}

async function recordNow(opts: {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  params: ProceduralParams;
  shapes: VectorShape[];
  viewBox: AssetSummary['viewBox'];
  fps: number;
  onProgress: (frameIndex: number, totalFrames: number) => void;
}): Promise<Blob> {
  const { canvas, width, height, params, shapes, viewBox, fps, onProgress } = opts;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to acquire 2D canvas context.');

  // captureStream(0) + requestFrame() records exactly one frame per rendered frame,
  // so slow rendering or a busy tab cannot add or drop frames.
  const stream = canvas.captureStream(0);
  const track = stream.getVideoTracks()[0] as (MediaStreamTrack & { requestFrame?: () => void }) | undefined;
  if (!track || typeof track.requestFrame !== 'function') {
    stream.getTracks().forEach((t) => t.stop());
    throw new Error('This browser cannot capture video frame by frame. Use a recent Chrome, Edge or Firefox.');
  }

  const mimeCandidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  const selectedMime =
    mimeCandidates.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) ||
    'video/webm';

  const recorder = new MediaRecorder(stream, {
    mimeType: selectedMime,
    videoBitsPerSecond: Math.min(40_000_000, Math.max(6_000_000, width * height * fps * 0.09)),
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const stopped = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: selectedMime });
      if (blob.size === 0) reject(new Error('The recording was empty. Try again with a lower resolution.'));
      else resolve(blob);
    };
    recorder.onerror = () => reject(new Error('MediaRecorder failed during canvas capture.'));
  });

  const totalFrames = getProceduralFrameCount(params.durationSec, fps);
  const loops = params.motionCurve === 'linearLoop';
  const frameIntervalMs = 1000 / fps;

  try {
    recorder.start(250);
    for (let i = 0; i < totalFrames; i++) {
      await waitUntilVisible();
      const frameStart = performance.now();
      // A seamless loop must not repeat its first frame at the end.
      const t = loops ? i / totalFrames : totalFrames > 1 ? i / (totalFrames - 1) : 1;
      renderFrameAtT(ctx, width, height, t, params, shapes, viewBox);
      track.requestFrame();
      if (i % 6 === 0 || i === totalFrames - 1) onProgress(i + 1, totalFrames);
      const elapsed = performance.now() - frameStart;
      await new Promise((r) => setTimeout(r, Math.max(4, frameIntervalMs - elapsed)));
    }
    if (recorder.state === 'recording') {
      recorder.requestData();
      await new Promise((r) => setTimeout(r, 120));
      recorder.stop();
    }
    return await stopped;
  } finally {
    if (recorder.state === 'recording') recorder.stop();
    stream.getTracks().forEach((t) => t.stop());
  }
}
