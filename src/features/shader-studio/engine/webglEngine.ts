import { GradientStop, MediaAsset, StackModule } from '../types/shader';
import { FULLSCREEN_VERTEX_SHADER, SHADER_SOURCES } from './shaders';

const BLEND_INDEX: Record<string, number> = {
  normal: 0, multiply: 1, screen: 2, overlay: 3, soft_light: 4,
  hard_light: 5, difference: 6, exclusion: 7, color_dodge: 8, add: 9,
};
const WRAP_INDEX: Record<string, number> = { clamp: 0, mirror: 1, repeat: 2, transparent: 3 };
const ALPHA_INDEX: Record<string, number> = { ignore: 0, preserve: 1, multiply: 2 };
const GRAD_INDEX: Record<string, number> = { linear: 0, radial: 1, conic: 2, diamond: 3 };
const AXIS_INDEX: Record<string, number> = { both: 0, horizontal: 1, vertical: 2, radial: 3 };
const NOISE_INDEX: Record<string, number> = { '2d': 0, ridge: 1, turbulence: 2, curl: 3 };
const HEIGHT_INDEX: Record<string, number> = { luma: 0, red: 1, edge: 2 };
const CONTOUR_INDEX: Record<string, number> = { linear: 0, gaussian: 1, ring: 2, double: 3 };
const COLOR_MODE_INDEX: Record<string, number> = { colored: 0, mono: 1, chrome: 2 };

function hexToRgb(hex: string): [number, number, number] {
  const clean = (hex || '#000000').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0');
  const num = parseInt(full.slice(0, 6), 16);
  if (Number.isNaN(num)) return [0, 0, 0];
  return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string, label: string): WebGLShader {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader);
    console.error(`[WebGL2 Shader Error: ${label}]`, info);
  }
  return shader;
}

interface ProgramEntry {
  program: WebGLProgram;
  uniforms: Map<string, WebGLUniformLocation | null>;
}

interface FBO {
  fbo: WebGLFramebuffer;
  tex: WebGLTexture;
}

export class WebGLShaderEngine {
  public canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private vao: WebGLVertexArrayObject;
  private vertShader: WebGLShader;
  private programs: Map<string, ProgramEntry> = new Map();
  private fbos: [FBO, FBO] | null = null;
  private fboWidth = 0;
  private fboHeight = 0;
  private mediaTextures: Map<string, { tex: WebGLTexture; isVideo: boolean; width: number; height: number }> = new Map();
  private textTextures: Map<string, { tex: WebGLTexture; key: string }> = new Map();
  private fallbackTex: WebGLTexture;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      preserveDrawingBuffer: true,
      antialias: false,
      alpha: true,
      premultipliedAlpha: false,
    });
    if (!gl) {
      throw new Error('WebGL2 is not supported in this browser.');
    }
    this.gl = gl;

    // Fullscreen quad
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    const vbo = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    // Compile the shared vertex shader once; fragment programs compile lazily on first use
    // so initial mount never stalls compiling all 30+ shaders upfront.
    this.vertShader = compileShader(gl, gl.VERTEX_SHADER, FULLSCREEN_VERTEX_SHADER, 'vertex');

    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    this.vao = vao;

    // 1x1 fallback white texture
    const ft = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, ft);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    this.fallbackTex = ft;
  }

  private getProgram(key: string): ProgramEntry | null {
    const cached = this.programs.get(key);
    if (cached) return cached;
    const src = SHADER_SOURCES[key];
    if (!src) return null;
    const gl = this.gl;
    const fragShader = compileShader(gl, gl.FRAGMENT_SHADER, src, key);
    const program = gl.createProgram()!;
    gl.attachShader(program, this.vertShader);
    gl.attachShader(program, fragShader);
    gl.bindAttribLocation(program, 0, 'a_pos');
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error(`[WebGL2 Link Error: ${key}]`, gl.getProgramInfoLog(program));
    }
    gl.deleteShader(fragShader);
    const entry: ProgramEntry = { program, uniforms: new Map() };
    this.programs.set(key, entry);
    return entry;
  }

  private getUniform(entry: ProgramEntry, name: string): WebGLUniformLocation | null {
    if (entry.uniforms.has(name)) return entry.uniforms.get(name)!;
    const loc = this.gl.getUniformLocation(entry.program, name);
    entry.uniforms.set(name, loc);
    return loc;
  }

  private ensureFBOs(width: number, height: number) {
    if (this.fbos && this.fboWidth === width && this.fboHeight === height) return;
    const gl = this.gl;
    if (this.fbos) {
      for (const f of this.fbos) {
        gl.deleteFramebuffer(f.fbo);
        gl.deleteTexture(f.tex);
      }
    }
    const createFbo = (): FBO => {
      const tex = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      const fbo = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      return { fbo, tex };
    };
    this.fbos = [createFbo(), createFbo()];
    this.fboWidth = width;
    this.fboHeight = height;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  public syncMediaTextures(assets: MediaAsset[]) {
    const gl = this.gl;
    const activeIds = new Set(assets.map((a) => a.id));
    for (const [id, info] of this.mediaTextures.entries()) {
      if (!activeIds.has(id)) {
        gl.deleteTexture(info.tex);
        this.mediaTextures.delete(id);
      }
    }
    for (const asset of assets) {
      if (!asset.element) continue;
      if (this.mediaTextures.has(asset.id)) continue;
      const tex = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (asset.kind !== 'video') {
        try {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, asset.element);
        } catch {
          // ignore cross-origin upload issues
        }
      } else {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
      }
      this.mediaTextures.set(asset.id, {
        tex,
        isVideo: asset.kind === 'video',
        width: asset.width || 1024,
        height: asset.height || 1024,
      });
    }
  }

  private getMediaTexture(assets: MediaAsset[], mediaId?: string): { tex: WebGLTexture; width: number; height: number } {
    if (mediaId) {
      const entry = this.mediaTextures.get(mediaId);
      const asset = assets.find((a) => a.id === mediaId);
      if (entry && asset?.element) {
        if (entry.isVideo) {
          const vid = asset.element as HTMLVideoElement;
          if (vid.readyState >= 2) {
            this.gl.bindTexture(this.gl.TEXTURE_2D, entry.tex);
            try {
              this.gl.texImage2D(this.gl.TEXTURE_2D, 0, this.gl.RGBA, this.gl.RGBA, this.gl.UNSIGNED_BYTE, vid);
            } catch {
              // ignore transient decode error
            }
          }
        }
        return { tex: entry.tex, width: entry.width, height: entry.height };
      }
    }
    const first = assets[0];
    if (first) {
      const e = this.mediaTextures.get(first.id);
      if (e) return { tex: e.tex, width: e.width, height: e.height };
    }
    return { tex: this.fallbackTex, width: 1, height: 1 };
  }

  private setGradientUniforms(entry: ProgramEntry, stopsRaw: unknown) {
    const gl = this.gl;
    const rawStops = Array.isArray(stopsRaw) && stopsRaw.length > 0
      ? (stopsRaw as GradientStop[])
      : [
          { color: '#111114', position: 0 },
          { color: '#ffffff', position: 100 },
        ];
    const sorted = [...rawStops].sort((a, b) => a.position - b.position).slice(0, 8);
    const colors = new Float32Array(24);
    const positions = new Float32Array(8);
    for (let i = 0; i < sorted.length; i++) {
      const [r, g, b] = hexToRgb(sorted[i].color);
      colors[i * 3] = r;
      colors[i * 3 + 1] = g;
      colors[i * 3 + 2] = b;
      positions[i] = Math.max(0, Math.min(1, sorted[i].position / 100));
    }
    gl.uniform3fv(this.getUniform(entry, 'u_colors'), colors);
    gl.uniform1fv(this.getUniform(entry, 'u_stops'), positions);
    gl.uniform1i(this.getUniform(entry, 'u_stopCount'), sorted.length);
  }

  private getTextTexture(modId: string, params: Record<string, unknown>, w: number, h: number): WebGLTexture {
    const gl = this.gl;
    const text = String(params.text ?? 'MCUSTOCK');
    const subtext = String(params.subtext ?? '');
    const fontFamily = String(params.fontFamily || 'Outfit');
    const align = String(params.align || 'center') as CanvasTextAlign;
    const color = String(params.color || '#ffffff');
    const size = Number(params.size ?? 132);
    const tracking = Number(params.tracking ?? 6);
    const offsetY = Number(params.offsetY ?? 0);
    const uppercase = params.uppercase !== false;
    const key = `${w}x${h}|${text}|${subtext}|${fontFamily}|${align}|${color}|${size}|${tracking}|${offsetY}|${uppercase}`;

    const cached = this.textTextures.get(modId);
    if (cached && cached.key === key) {
      return cached.tex;
    }

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, w, h);

    const scaleFactor = w / 1280;
    const pxSize = Math.max(12, Math.round(size * scaleFactor));
    const displayText = uppercase ? text.toUpperCase() : text;
    const displaySub = uppercase ? subtext.toUpperCase() : subtext;

    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    const anchorX = align === 'left' ? w * 0.08 : align === 'right' ? w * 0.92 : w * 0.5;
    const anchorY = h * (0.5 + offsetY / 100);

    const fontStack =
      fontFamily === 'Georgia'
        ? 'Georgia, serif'
        : `"${fontFamily}", system-ui, sans-serif`;
    ctx.font = `800 ${pxSize}px ${fontStack}`;
    if ('letterSpacing' in ctx) {
      (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${Math.round(tracking * scaleFactor)}px`;
    }
    ctx.fillText(displayText, anchorX, anchorY - (displaySub.trim() ? pxSize * 0.18 : 0));

    if (displaySub.trim()) {
      ctx.globalAlpha = 0.78;
      ctx.font = `500 ${Math.max(10, Math.round(pxSize * 0.22))}px "JetBrains Mono", monospace`;
      if ('letterSpacing' in ctx) {
        (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${Math.round(Math.max(2, tracking * 0.5) * scaleFactor)}px`;
      }
      ctx.fillText(displaySub, anchorX, anchorY + pxSize * 0.58);
      ctx.globalAlpha = 1;
    }

    const tex = cached ? cached.tex : gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    this.textTextures.set(modId, { tex, key });
    return tex;
  }

  public render(
    stack: StackModule[],
    mediaAssets: MediaAsset[],
    width: number,
    height: number,
    timeSec: number,
    durationSec: number,
    options?: {
      curve?: 'linear' | 'ease_in_out' | 'pulse' | 'bounce';
      keyframeMin?: number;
      keyframeMax?: number;
      pointerX?: number;
      pointerY?: number;
      audioLevel?: number;
      transparentBg?: boolean;
    }
  ) {
    const gl = this.gl;
    const w = Math.max(16, Math.round(width));
    const h = Math.max(16, Math.round(height));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }

    this.ensureFBOs(w, h);
    this.syncMediaTextures(mediaAssets);

    const curve = options?.curve ?? 'linear';
    const kfMin = options?.keyframeMin ?? 1;
    const kfMax = options?.keyframeMax ?? 1;
    const pointerX = options?.pointerX ?? 0;
    const pointerY = options?.pointerY ?? 0;
    const audioLevel = options?.audioLevel ?? 0;
    const transparentBg = options?.transparentBg ?? false;

    const activeModules = stack.filter((m) => m.enabled);
    const normT = (timeSec / Math.max(durationSec, 0.1)) % 1;
    let shapedT = normT;
    if (curve === 'ease_in_out') {
      shapedT = normT < 0.5 ? 2 * normT * normT : 1 - Math.pow(-2 * normT + 2, 2) / 2;
    } else if (curve === 'pulse') {
      shapedT = 0.5 - 0.5 * Math.cos(normT * Math.PI * 2);
    } else if (curve === 'bounce') {
      shapedT = Math.abs(Math.sin(normT * Math.PI * 2));
    }
    const audioBoost = 1 + audioLevel * 1.15;
    const envelope = kfMin + (kfMax - kfMin) * (0.5 - 0.5 * Math.cos(normT * Math.PI * 2));
    const phase = shapedT * Math.PI * 2 * envelope;

    gl.bindVertexArray(this.vao);
    gl.viewport(0, 0, w, h);

    // Clear initial ping-pong buffer 0
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbos![0].fbo);
    gl.clearColor(0, 0, 0, transparentBg ? 0 : 1);
    gl.clear(gl.COLOR_BUFFER_BIT);

    let readIdx = 0;
    let writeIdx = 1;

    for (let i = 0; i < activeModules.length; i++) {
      const mod = activeModules[i];
      const entry = this.getProgram(mod.type);
      if (!entry) continue;
      const p = mod.params;

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbos![writeIdx].fbo);
      gl.useProgram(entry.program);

      // Common uniforms
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.fbos![readIdx].tex);
      gl.uniform1i(this.getUniform(entry, 'u_tex'), 0);

      gl.uniform2f(this.getUniform(entry, 'u_res'), w, h);
      gl.uniform1f(this.getUniform(entry, 'u_time'), timeSec);
      gl.uniform1f(this.getUniform(entry, 'u_phase'), phase);
      gl.uniform1f(this.getUniform(entry, 'u_mix'), typeof p.mix === 'number' ? p.mix : 1);
      gl.uniform1i(this.getUniform(entry, 'u_blendMode'), BLEND_INDEX[String(p.blendMode || 'normal')] ?? 0);
      gl.uniform1i(this.getUniform(entry, 'u_wrapMode'), WRAP_INDEX[String(p.wrapMode || 'clamp')] ?? 0);
      gl.uniform1i(this.getUniform(entry, 'u_alphaMode'), ALPHA_INDEX[String(p.alphaMode || 'ignore')] ?? 0);

      // Module-specific uniforms
      switch (mod.type) {
        case 'fill_color': {
          const [r, g, b] = hexToRgb(String(p.color || '#18181b'));
          gl.uniform3f(this.getUniform(entry, 'u_color'), r, g, b);
          break;
        }
        case 'fill_media': {
          const m = this.getMediaTexture(mediaAssets, String(p.mediaId || ''));
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, m.tex);
          gl.uniform1i(this.getUniform(entry, 'u_media'), 1);
          gl.uniform2f(this.getUniform(entry, 'u_mediaSize'), m.width, m.height);
          gl.uniform1f(this.getUniform(entry, 'u_scale'), Number(p.scale ?? 100) / 100);
          gl.uniform1f(this.getUniform(entry, 'u_rotate'), (Number(p.rotate ?? 0) * Math.PI) / 180);
          gl.uniform2f(this.getUniform(entry, 'u_offset'), Number(p.offsetX ?? 0) / 100, Number(p.offsetY ?? 0) / 100);
          break;
        }
        case 'fill_gradient': {
          gl.uniform1i(this.getUniform(entry, 'u_gradMode'), GRAD_INDEX[String(p.gradientMode || 'linear')] ?? 0);
          this.setGradientUniforms(entry, p.stops);
          gl.uniform1f(this.getUniform(entry, 'u_scale'), Number(p.scale ?? 1));
          gl.uniform1f(this.getUniform(entry, 'u_angle'), (Number(p.angle ?? 40) * Math.PI) / 180 + pointerX * 0.25);
          gl.uniform1i(this.getUniform(entry, 'u_reverse'), p.reverse ? 1 : 0);
          gl.uniform2f(this.getUniform(entry, 'u_center'), Number(p.centerX ?? 0) + pointerX * 0.18, Number(p.centerY ?? 0) + pointerY * 0.18);
          gl.uniform1f(this.getUniform(entry, 'u_animSpeed'), Number(p.animateSpeed ?? 0.25) * audioBoost);
          break;
        }
        case 'fill_noise': {
          gl.uniform1f(this.getUniform(entry, 'u_lumaMin'), Number(p.lumaMin ?? 0));
          gl.uniform1f(this.getUniform(entry, 'u_lumaMax'), Number(p.lumaMax ?? 1));
          gl.uniform1f(this.getUniform(entry, 'u_contrast'), Number(p.contrast ?? 1.2));
          gl.uniform1i(this.getUniform(entry, 'u_colorNoise'), p.colorNoise ? 1 : 0);
          gl.uniform1f(this.getUniform(entry, 'u_size'), Number(p.size ?? 1.2));
          gl.uniform1f(this.getUniform(entry, 'u_fps'), Number(p.fps ?? 24));
          break;
        }
        case 'fill_text': {
          const tex = this.getTextTexture(mod.id, p, w, h);
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.uniform1i(this.getUniform(entry, 'u_media'), 1);
          break;
        }
        case 'displace_sine': {
          gl.uniform1i(this.getUniform(entry, 'u_axis'), AXIS_INDEX[String(p.axis || 'both')] ?? 0);
          gl.uniform1f(this.getUniform(entry, 'u_amp'), Number(p.amplitude ?? 24) * audioBoost);
          gl.uniform1f(this.getUniform(entry, 'u_freq'), Number(p.frequency ?? 5.5));
          gl.uniform1f(this.getUniform(entry, 'u_wavePhase'), Number(p.phase ?? 0) + pointerX * 1.4);
          gl.uniform1f(this.getUniform(entry, 'u_speed'), Number(p.speed ?? 1));
          gl.uniform1f(this.getUniform(entry, 'u_twist'), Number(p.twist ?? 0.4) + pointerY * 0.25);
          break;
        }
        case 'displace_cubic': {
          gl.uniform1f(this.getUniform(entry, 'u_cellSize'), Number(p.cellSize ?? 14));
          gl.uniform1f(this.getUniform(entry, 'u_strength'), Number(p.strength ?? 28) * audioBoost);
          gl.uniform1f(this.getUniform(entry, 'u_roundness'), Number(p.roundness ?? 0.2));
          gl.uniform1f(this.getUniform(entry, 'u_angle'), (Number(p.angle ?? 0) * Math.PI) / 180 + pointerX * 0.25);
          gl.uniform1f(this.getUniform(entry, 'u_speed'), Number(p.speed ?? 0.6));
          gl.uniform1f(this.getUniform(entry, 'u_seed'), Number(p.seed ?? 12));
          break;
        }
        case 'displace_simplex': {
          gl.uniform1i(this.getUniform(entry, 'u_noiseMode'), NOISE_INDEX[String(p.noiseMode || '2d')] ?? 0);
          gl.uniform1f(this.getUniform(entry, 'u_amplify'), Number(p.amplify ?? 26) * audioBoost);
          gl.uniform1i(this.getUniform(entry, 'u_octaves'), Math.round(Number(p.octaves ?? 2)));
          gl.uniform1f(this.getUniform(entry, 'u_axisAspect'), Number(p.axisAspect ?? 0));
          gl.uniform1f(this.getUniform(entry, 'u_rotate'), (Number(p.rotate ?? 0) * Math.PI) / 180 + pointerX * 0.22);
          gl.uniform1f(this.getUniform(entry, 'u_freq'), Number(p.frequency ?? 3.5));
          gl.uniform1f(this.getUniform(entry, 'u_speed'), Number(p.speed ?? 25));
          gl.uniform1f(this.getUniform(entry, 'u_seed'), Number(p.seed ?? 12) + pointerY * 0.6);
          break;
        }
        case 'displace_texture': {
          const m = this.getMediaTexture(mediaAssets, String(p.mediaId || ''));
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, m.tex);
          gl.uniform1i(this.getUniform(entry, 'u_media'), 1);
          gl.uniform2f(this.getUniform(entry, 'u_strength'), Number(p.strengthX ?? 32), Number(p.strengthY ?? 32));
          gl.uniform1f(this.getUniform(entry, 'u_scale'), Number(p.scale ?? 1));
          gl.uniform1f(this.getUniform(entry, 'u_speed'), Number(p.speed ?? 0.2));
          break;
        }
        case 'blur_gaussian': {
          gl.uniform1f(this.getUniform(entry, 'u_radius'), Number(p.radius ?? 4));
          gl.uniform1f(this.getUniform(entry, 'u_aspect'), Number(p.aspect ?? 0));
          break;
        }
        case 'blur_motion': {
          gl.uniform1f(this.getUniform(entry, 'u_distance'), Number(p.distance ?? 16));
          gl.uniform1f(this.getUniform(entry, 'u_angle'), (Number(p.angle ?? 30) * Math.PI) / 180);
          break;
        }
        case 'blur_bluenoise': {
          gl.uniform1f(this.getUniform(entry, 'u_radius'), Number(p.radius ?? 10));
          gl.uniform1f(this.getUniform(entry, 'u_jitter'), Number(p.jitter ?? 0.9));
          gl.uniform1i(this.getUniform(entry, 'u_temporal'), p.temporal ? 1 : 0);
          break;
        }
        case 'color_gradient_map': {
          this.setGradientUniforms(entry, p.stops);
          gl.uniform1i(this.getUniform(entry, 'u_reverse'), p.reverse ? 1 : 0);
          gl.uniform1f(this.getUniform(entry, 'u_contrast'), Number(p.contrast ?? 1.05));
          gl.uniform1f(this.getUniform(entry, 'u_cycleSpeed'), Number(p.cycleSpeed ?? 0));
          break;
        }
        case 'color_adjust': {
          gl.uniform1f(this.getUniform(entry, 'u_brightness'), Number(p.brightness ?? 0));
          gl.uniform1f(this.getUniform(entry, 'u_contrast'), Number(p.contrast ?? 0.35));
          gl.uniform1f(this.getUniform(entry, 'u_saturation'), Number(p.saturation ?? 1.35));
          gl.uniform1f(this.getUniform(entry, 'u_hueShift'), (Number(p.hueShift ?? 0) * Math.PI) / 180);
          break;
        }
        case 'color_rgb_shift': {
          gl.uniform1f(this.getUniform(entry, 'u_amount'), Number(p.amount ?? 9));
          gl.uniform1f(this.getUniform(entry, 'u_angle'), (Number(p.angle ?? 15) * Math.PI) / 180);
          gl.uniform1f(this.getUniform(entry, 'u_radial'), Number(p.radial ?? 0.35));
          gl.uniform1f(this.getUniform(entry, 'u_pulseSpeed'), Number(p.pulseSpeed ?? 0.6));
          break;
        }
        case 'color_luma_bands': {
          gl.uniform1f(this.getUniform(entry, 'u_lumaWeight'), Number(p.lumaWeight ?? 3.2));
          gl.uniform1f(this.getUniform(entry, 'u_animRange'), Number(p.animRange ?? 0.35));
          gl.uniform1f(this.getUniform(entry, 'u_frequency'), Number(p.frequency ?? 1));
          gl.uniform1f(this.getUniform(entry, 'u_bandPhase'), Number(p.phase ?? 0));
          gl.uniform1f(this.getUniform(entry, 'u_phaseAnim'), Number(p.phaseAnim ?? 0.8));
          gl.uniform1f(this.getUniform(entry, 'u_contrast'), Number(p.contrast ?? 1.3));
          break;
        }
        case 'effect_emboss': {
          gl.uniform1i(this.getUniform(entry, 'u_heightFrom'), HEIGHT_INDEX[String(p.heightFrom || 'luma')] ?? 0);
          gl.uniform1f(this.getUniform(entry, 'u_depth'), Number(p.depth ?? 42));
          gl.uniform1f(this.getUniform(entry, 'u_offset'), Number(p.offset ?? 1.4));
          gl.uniform1f(this.getUniform(entry, 'u_softness'), Number(p.softness ?? 0.25));
          gl.uniform1i(this.getUniform(entry, 'u_contour'), CONTOUR_INDEX[String(p.contour || 'linear')] ?? 0);
          gl.uniform1f(this.getUniform(entry, 'u_altitude'), (Number(p.altitude ?? 32) * Math.PI) / 180);
          gl.uniform1f(this.getUniform(entry, 'u_angle'), (Number(p.angle ?? 235) * Math.PI) / 180);
          gl.uniform1i(this.getUniform(entry, 'u_colorMode'), COLOR_MODE_INDEX[String(p.colorMode || 'colored')] ?? 0);
          const [hr, hg, hb] = hexToRgb(String(p.highlightColor || '#ffffff'));
          const [sr, sg, sb] = hexToRgb(String(p.shadowColor || '#1e293b'));
          gl.uniform3f(this.getUniform(entry, 'u_hiColor'), hr, hg, hb);
          gl.uniform1f(this.getUniform(entry, 'u_hiOpacity'), Number(p.highlightOpacity ?? 0.9));
          gl.uniform3f(this.getUniform(entry, 'u_shColor'), sr, sg, sb);
          gl.uniform1f(this.getUniform(entry, 'u_shOpacity'), Number(p.shadowOpacity ?? 0.75));
          break;
        }
        case 'effect_lens_grid': {
          gl.uniform1f(this.getUniform(entry, 'u_cols'), Number(p.columns ?? 10));
          gl.uniform1f(this.getUniform(entry, 'u_rows'), Number(p.rows ?? 6));
          gl.uniform1f(this.getUniform(entry, 'u_curvature'), Number(p.curvature ?? 0.75));
          gl.uniform1f(this.getUniform(entry, 'u_aberration'), Number(p.aberration ?? 0.25));
          gl.uniform1f(this.getUniform(entry, 'u_specular'), Number(p.specular ?? 0.45));
          gl.uniform1f(this.getUniform(entry, 'u_speed'), Number(p.speed ?? 0.25));
          break;
        }
        case 'effect_warp_grid': {
          gl.uniform1f(this.getUniform(entry, 'u_density'), Number(p.density ?? 12));
          gl.uniform1f(this.getUniform(entry, 'u_warp'), Number(p.warp ?? 0.55));
          gl.uniform1f(this.getUniform(entry, 'u_twirl'), Number(p.twirl ?? 0.4));
          gl.uniform1f(this.getUniform(entry, 'u_lineOverlay'), Number(p.lineOverlay ?? 0.18));
          gl.uniform1f(this.getUniform(entry, 'u_speed'), Number(p.speed ?? 0.5));
          break;
        }
        case 'effect_ribbed_glass': {
          gl.uniform1f(this.getUniform(entry, 'u_ribs'), Number(p.ribs ?? 32));
          gl.uniform1f(this.getUniform(entry, 'u_angle'), (Number(p.angle ?? 0) * Math.PI) / 180);
          gl.uniform1f(this.getUniform(entry, 'u_refraction'), Number(p.refraction ?? 0.65));
          gl.uniform1f(this.getUniform(entry, 'u_dispersion'), Number(p.dispersion ?? 0.45));
          gl.uniform1f(this.getUniform(entry, 'u_specular'), Number(p.specular ?? 0.35));
          gl.uniform1f(this.getUniform(entry, 'u_speed'), Number(p.speed ?? 0.35));
          break;
        }
        case 'effect_kaleidoscope': {
          gl.uniform1f(this.getUniform(entry, 'u_segments'), Number(p.segments ?? 8));
          gl.uniform1f(this.getUniform(entry, 'u_angle'), (Number(p.angle ?? 0) * Math.PI) / 180);
          gl.uniform1f(this.getUniform(entry, 'u_zoom'), Number(p.zoom ?? 1));
          gl.uniform1f(this.getUniform(entry, 'u_spinSpeed'), Number(p.spinSpeed ?? 0.25));
          break;
        }
        case 'effect_halftone': {
          gl.uniform1f(this.getUniform(entry, 'u_density'), Number(p.density ?? 54));
          gl.uniform1f(this.getUniform(entry, 'u_angle'), (Number(p.angle ?? 22) * Math.PI) / 180);
          gl.uniform1f(this.getUniform(entry, 'u_contrast'), Number(p.contrast ?? 1.2));
          gl.uniform1i(this.getUniform(entry, 'u_preserveColor'), p.preserveColor ? 1 : 0);
          const [ir, ig, ib] = hexToRgb(String(p.inkColor || '#f4f4f5'));
          const [br, bg, bb] = hexToRgb(String(p.bgColor || '#0f0f12'));
          gl.uniform3f(this.getUniform(entry, 'u_inkColor'), ir, ig, ib);
          gl.uniform3f(this.getUniform(entry, 'u_bgColor'), br, bg, bb);
          break;
        }
        case 'effect_bloom': {
          gl.uniform1f(this.getUniform(entry, 'u_threshold'), Number(p.threshold ?? 0.42));
          gl.uniform1f(this.getUniform(entry, 'u_intensity'), Number(p.intensity ?? 0.95) * (1 + audioLevel * 0.9));
          gl.uniform1f(this.getUniform(entry, 'u_radius'), Number(p.radius ?? 14));
          const [tr, tg, tb] = hexToRgb(String(p.tint || '#ffffff'));
          gl.uniform3f(this.getUniform(entry, 'u_tint'), tr, tg, tb);
          break;
        }
        case 'effect_vignette': {
          gl.uniform1f(this.getUniform(entry, 'u_amount'), Number(p.amount ?? 0.55));
          gl.uniform1f(this.getUniform(entry, 'u_radius'), Number(p.radius ?? 0.62));
          gl.uniform1f(this.getUniform(entry, 'u_feather'), Number(p.feather ?? 0.48));
          const [vr, vg, vb] = hexToRgb(String(p.color || '#000000'));
          gl.uniform3f(this.getUniform(entry, 'u_color'), vr, vg, vb);
          break;
        }
        case 'effect_scanlines': {
          gl.uniform1f(this.getUniform(entry, 'u_density'), Number(p.density ?? 160));
          gl.uniform1f(this.getUniform(entry, 'u_strength'), Number(p.strength ?? 0.65));
          gl.uniform1f(this.getUniform(entry, 'u_rollSpeed'), Number(p.rollSpeed ?? 0.35));
          break;
        }
        case 'effect_pixelate': {
          gl.uniform1f(this.getUniform(entry, 'u_size'), Number(p.size ?? 12));
          gl.uniform1f(this.getUniform(entry, 'u_roundness'), Number(p.roundness ?? 0));
          gl.uniform1f(this.getUniform(entry, 'u_gap'), Number(p.gap ?? 0.08));
          break;
        }
        case 'effect_film_grain': {
          gl.uniform1f(this.getUniform(entry, 'u_grain'), Number(p.grain ?? 0.14));
          gl.uniform1f(this.getUniform(entry, 'u_grainSize'), Number(p.grainSize ?? 1.4));
          gl.uniform1f(this.getUniform(entry, 'u_halation'), Number(p.halation ?? 0.55) * (1 + audioLevel * 0.65));
          const [hr, hg, hb] = hexToRgb(String(p.halationColor || '#ff5d3a'));
          gl.uniform3f(this.getUniform(entry, 'u_halationColor'), hr, hg, hb);
          gl.uniform1f(this.getUniform(entry, 'u_fade'), Number(p.fade ?? 0.04));
          break;
        }
        case 'effect_dispersion': {
          gl.uniform1f(this.getUniform(entry, 'u_strength'), Number(p.strength ?? 14) * audioBoost);
          gl.uniform1f(this.getUniform(entry, 'u_angle'), (Number(p.angle ?? 35) * Math.PI) / 180 + pointerX * 0.35);
          gl.uniform1f(this.getUniform(entry, 'u_radial'), Number(p.radial ?? 0.72));
          gl.uniform1f(this.getUniform(entry, 'u_shimmer'), Number(p.shimmer ?? 0.45));
          break;
        }
        case 'effect_caustics': {
          gl.uniform1f(this.getUniform(entry, 'u_scale'), Number(p.scale ?? 6.2));
          gl.uniform1f(this.getUniform(entry, 'u_sharpness'), Number(p.sharpness ?? 4.2));
          gl.uniform1f(this.getUniform(entry, 'u_speed'), Number(p.speed ?? 1.0) * audioBoost);
          const [cr, cg, cb] = hexToRgb(String(p.tint || '#e0f2fe'));
          gl.uniform3f(this.getUniform(entry, 'u_tint'), cr, cg, cb);
          break;
        }
        case 'mask_media': {
          const m = this.getMediaTexture(mediaAssets, String(p.mediaId || ''));
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, m.tex);
          gl.uniform1i(this.getUniform(entry, 'u_media'), 1);
          gl.uniform2f(this.getUniform(entry, 'u_mediaSize'), m.width, m.height);
          gl.uniform1i(this.getUniform(entry, 'u_invert'), p.invert ? 1 : 0);
          gl.uniform1f(this.getUniform(entry, 'u_threshold'), Number(p.threshold ?? 0.35));
          gl.uniform1f(this.getUniform(entry, 'u_feather'), Number(p.feather ?? 0.25));
          gl.uniform1f(this.getUniform(entry, 'u_scale'), Number(p.scale ?? 100) / 100);
          gl.uniform2f(this.getUniform(entry, 'u_offset'), Number(p.offsetX ?? 0) / 100, Number(p.offsetY ?? 0) / 100);
          break;
        }
      }

      gl.drawArrays(gl.TRIANGLES, 0, 6);
      const tmp = readIdx;
      readIdx = writeIdx;
      writeIdx = tmp;
    }

    // Blit final FBO to screen canvas
    const copyEntry = this.getProgram('copy')!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.useProgram(copyEntry.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.fbos![readIdx].tex);
    gl.uniform1i(this.getUniform(copyEntry, 'u_tex'), 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindVertexArray(null);
  }

  public dispose() {
    const gl = this.gl;
    if (this.fbos) {
      for (const f of this.fbos) {
        gl.deleteFramebuffer(f.fbo);
        gl.deleteTexture(f.tex);
      }
      this.fbos = null;
    }
    for (const info of this.mediaTextures.values()) {
      gl.deleteTexture(info.tex);
    }
    this.mediaTextures.clear();
    for (const info of this.textTextures.values()) {
      gl.deleteTexture(info.tex);
    }
    this.textTextures.clear();
    for (const p of this.programs.values()) {
      gl.deleteProgram(p.program);
    }
    this.programs.clear();
    gl.deleteShader(this.vertShader);
    gl.deleteTexture(this.fallbackTex);
    gl.deleteVertexArray(this.vao);
  }
}

// Shared offscreen snapshot renderer for Preset Gallery thumbnails & Variations grid
let sharedSnapshotEngine: WebGLShaderEngine | null = null;
export function renderSnapshotDataUrl(
  stack: StackModule[],
  mediaAssets: MediaAsset[],
  width = 360,
  height = 202,
  timeSec = 1.6,
  durationSec = 10
): string | null {
  try {
    if (!sharedSnapshotEngine) {
      const c = document.createElement('canvas');
      c.width = width;
      c.height = height;
      sharedSnapshotEngine = new WebGLShaderEngine(c);
    }
    sharedSnapshotEngine.render(stack, mediaAssets, width, height, timeSec, durationSec);
    return sharedSnapshotEngine.canvas.toDataURL('image/jpeg', 0.82);
  } catch (err) {
    console.warn('Snapshot render skipped:', err);
    return null;
  }
}
