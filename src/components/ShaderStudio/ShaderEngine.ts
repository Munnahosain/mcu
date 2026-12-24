import { FRAGMENT_SHADER, VERTEX_SHADER } from "./shaders";
import type { ShaderEffect, ShaderStack } from "./types";

type RenderTarget = {
  texture: WebGLTexture;
  framebuffer: WebGLFramebuffer;
};

function compileShader(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Could not allocate a shader.");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader) || "Shader compilation failed.";
    gl.deleteShader(shader);
    throw new Error(message);
  }
  return shader;
}

function createProgram(gl: WebGL2RenderingContext) {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
  const program = gl.createProgram();
  if (!program) throw new Error("Could not allocate a shader program.");
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const message = gl.getProgramInfoLog(program) || "Shader linking failed.";
    gl.deleteProgram(program);
    throw new Error(message);
  }
  return program;
}

export class ShaderEngine {
  private readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private sourceTexture: WebGLTexture | null = null;
  private targets: RenderTarget[] = [];
  private uniforms: Record<string, WebGLUniformLocation | null> = {};

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
  }

  initialize(width = 1280, height = 720) {
    const gl = this.canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      preserveDrawingBuffer: true,
    });
    if (!gl) throw new Error("WebGL2 is not available in this browser.");

    this.gl = gl;
    this.program = createProgram(gl);
    this.createGeometry();
    this.createSourceTexture();
    this.setSize(width, height);
    this.uniforms = {
      texture: gl.getUniformLocation(this.program, "uTexture"),
      resolution: gl.getUniformLocation(this.program, "uResolution"),
      time: gl.getUniformLocation(this.program, "uTime"),
      effect: gl.getUniformLocation(this.program, "uEffect"),
      params: gl.getUniformLocation(this.program, "uParams[0]"),
      passMix: gl.getUniformLocation(this.program, "uPassMix"),
    };
  }

  setSize(width: number, height: number) {
    const gl = this.gl;
    if (!gl) return;
    this.canvas.width = Math.max(1, width);
    this.canvas.height = Math.max(1, height);
    this.destroyTargets();
    this.targets = [this.createRenderTarget(), this.createRenderTarget()];
  }

  setSourceImage(image: TexImageSource) {
    const gl = this.gl;
    if (!gl || !this.sourceTexture) throw new Error("Shader engine is not initialized.");
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sourceTexture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  }

  resetSource() {
    const gl = this.gl;
    if (!gl || !this.sourceTexture) return;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sourceTexture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([45, 45, 45, 255]));
  }

  renderFrame(stack: ShaderStack, time: number) {
    const gl = this.gl;
    const program = this.program;
    const source = this.sourceTexture;
    if (!gl || !program || !source) return;

    gl.useProgram(program);
    gl.bindVertexArray(this.vao);
    gl.disable(gl.BLEND);

    let inputTexture = source;
    let targetIndex = 0;
    const enabledEffects = stack.effects.filter((effect) => effect.enabled);

    for (const effect of enabledEffects) {
      const target = this.targets[targetIndex];
      this.renderEffect(effect, inputTexture, target.framebuffer, time);
      inputTexture = target.texture;
      targetIndex = 1 - targetIndex;
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    this.bindInput(inputTexture);
    this.setUniforms(-1, [0, 0, 0, 0], 1, time);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  dispose() {
    const gl = this.gl;
    if (!gl) return;
    this.destroyTargets();
    if (this.sourceTexture) gl.deleteTexture(this.sourceTexture);
    if (this.vao) gl.deleteVertexArray(this.vao);
    if (this.program) gl.deleteProgram(this.program);
    this.gl = null;
    this.program = null;
    this.vao = null;
    this.sourceTexture = null;
  }

  private createGeometry() {
    const gl = this.gl;
    if (!gl) return;
    const buffer = gl.createBuffer();
    if (!buffer) throw new Error("Could not allocate a vertex buffer.");
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );
    const vao = gl.createVertexArray();
    if (!vao) throw new Error("Could not allocate a vertex array.");
    this.vao = vao;
    gl.bindVertexArray(vao);
    const position = gl.getAttribLocation(this.program!, "aPosition");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    gl.deleteBuffer(buffer);
  }

  private createSourceTexture() {
    const gl = this.gl;
    if (!gl) return;
    const texture = gl.createTexture();
    if (!texture) throw new Error("Could not allocate a source texture.");
    this.sourceTexture = texture;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.resetSource();
  }

  private createRenderTarget(): RenderTarget {
    const gl = this.gl;
    if (!gl) throw new Error("Shader engine is not initialized.");
    const texture = gl.createTexture();
    const framebuffer = gl.createFramebuffer();
    if (!texture || !framebuffer) throw new Error("Could not allocate a render target.");

    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.canvas.width, this.canvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);

    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      throw new Error("Could not create a complete framebuffer.");
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { texture, framebuffer };
  }

  private destroyTargets() {
    const gl = this.gl;
    if (!gl) return;
    for (const target of this.targets) {
      gl.deleteTexture(target.texture);
      gl.deleteFramebuffer(target.framebuffer);
    }
    this.targets = [];
  }

  private renderEffect(effect: ShaderEffect, inputTexture: WebGLTexture, framebuffer: WebGLFramebuffer, time: number) {
    const gl = this.gl;
    if (!gl) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    this.bindInput(inputTexture);

    const effectIndex = ["gradient", "displace", "blur", "color", "grain"].indexOf(effect.type);
    const params = this.effectParams(effect);
    this.setUniforms(effectIndex, params, effect.params.mix ?? 1, time);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  private effectParams(effect: ShaderEffect): [number, number, number, number] {
    if (effect.type === "gradient") return [effect.params.angle ?? 45, 0, 0, 0];
    if (effect.type === "displace") {
      return [effect.params.amplitude ?? 26, effect.params.frequency ?? 1.5, effect.params.speed ?? 25, effect.params.scale ?? 14];
    }
    if (effect.type === "blur") return [effect.params.radius ?? 1, effect.params.aspect ?? 0, 0, 0];
    if (effect.type === "color") {
      return [effect.params.brightness ?? 0, effect.params.contrast ?? 0.35, effect.params.saturation ?? 1.35, 0];
    }
    return [effect.params.contrast ?? 1.28, effect.params.size ?? 1.2, effect.params.fps ?? 24, 0];
  }

  private bindInput(texture: WebGLTexture) {
    const gl = this.gl;
    if (!gl) return;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
  }

  private setUniforms(effect: number, params: [number, number, number, number], passMix: number, time: number) {
    const gl = this.gl;
    if (!gl) return;
    gl.uniform1i(this.uniforms.texture, 0);
    gl.uniform2f(this.uniforms.resolution, this.canvas.width, this.canvas.height);
    gl.uniform1f(this.uniforms.time, time);
    gl.uniform1i(this.uniforms.effect, effect);
    gl.uniform4fv(this.uniforms.params, params);
    gl.uniform1f(this.uniforms.passMix, passMix);
  }
}

