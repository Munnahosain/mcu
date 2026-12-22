import { EFFECT_MAP, FxEffect, buildFragment } from "./effects";

export type Look = { mix: number; bright: number; contrast: number; sat: number; grain: number; vig: number };
export const DEFAULT_LOOK: Look = { mix: 1, bright: 1, contrast: 1, sat: 1, grain: 0, vig: 0 };

const VERT = `attribute vec2 a_pos; varying vec2 v_uv; void main(){ v_uv=a_pos*.5+.5; gl_Position=vec4(a_pos,0.,1.); }`;

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const sh = gl.createShader(type) as WebGLShader;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh) ?? "unknown error";
    gl.deleteShader(sh);
    throw new Error(`Shader error: ${log}`);
  }
  return sh;
}

/** Thin WebGL wrapper: one quad, one fragment shader per effect, one source texture. */
export class FxRenderer {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext;
  private program: WebGLProgram | null = null;
  private buffer: WebGLBuffer | null = null;
  private tex: WebGLTexture | null = null;
  private texW = 1;
  private texH = 1;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  effect: FxEffect | null = null;
  private offscreen: boolean;

  constructor(canvas: HTMLCanvasElement, preserve = false) {
    this.canvas = canvas;
    this.offscreen = preserve;
    const gl = canvas.getContext("webgl", { preserveDrawingBuffer: preserve, antialias: false, alpha: false }) as WebGLRenderingContext | null;
    if (!gl) throw new Error("WebGL is not available in this browser.");
    this.gl = gl;
    this.buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    this.tex = gl.createTexture();
  }

  setEffect(id: string) {
    const effect = EFFECT_MAP[id];
    const gl = this.gl;
    const vs = compile(gl, gl.VERTEX_SHADER, VERT);
    const fs = compile(gl, gl.FRAGMENT_SHADER, buildFragment(effect));
    const prog = gl.createProgram() as WebGLProgram;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(`Shader link error: ${gl.getProgramInfoLog(prog)}`);
    if (this.program) gl.deleteProgram(this.program);
    this.program = prog;
    this.effect = effect;
    this.uniforms = {};
    for (const name of ["u_tex", "u_res", "u_texRes", "u_phase", "u_mix", "u_bright", "u_contrast", "u_sat", "u_grain", "u_vig", "u_seed"]) this.uniforms[name] = gl.getUniformLocation(prog, name);
    this.uniforms.u_p = gl.getUniformLocation(prog, "u_p[0]");
  }

  resize(w: number, h: number) {
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
  }

  /** Uploads an image, canvas or video frame as the source texture. */
  setSource(src: TexImageSource, w: number, h: number) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this.texW = Math.max(1, w);
    this.texH = Math.max(1, h);
  }

  render(phase: number, params: number[], look: Look, seed = 0) {
    const gl = this.gl;
    if (!this.program) return;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.program);
    const loc = gl.getAttribLocation(this.program, "a_pos");
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    const u = this.uniforms;
    gl.uniform1i(u.u_tex, 0);
    gl.uniform2f(u.u_res, this.canvas.width, this.canvas.height);
    gl.uniform2f(u.u_texRes, this.texW, this.texH);
    gl.uniform1f(u.u_phase, phase);
    gl.uniform1f(u.u_mix, look.mix);
    gl.uniform1f(u.u_bright, look.bright);
    gl.uniform1f(u.u_contrast, look.contrast);
    gl.uniform1f(u.u_sat, look.sat);
    gl.uniform1f(u.u_grain, look.grain);
    gl.uniform1f(u.u_vig, look.vig);
    gl.uniform1f(u.u_seed, seed);
    const arr = new Float32Array(6);
    params.slice(0, 6).forEach((v, i) => { arr[i] = v; });
    gl.uniform1fv(u.u_p, arr);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  dispose() {
    const gl = this.gl;
    if (this.program) gl.deleteProgram(this.program);
    if (this.tex) gl.deleteTexture(this.tex);
    if (this.buffer) gl.deleteBuffer(this.buffer);
    // A visible canvas keeps its context so React strict-mode remounts can reuse it.
    if (this.offscreen) gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
