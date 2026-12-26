export const FULLSCREEN_VERTEX_SHADER = `#version 300 es
precision highp float;
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

// Shared helper GLSL inserted into every fragment pass
const COMMON_GLSL = `
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform sampler2D u_tex;
uniform sampler2D u_media;
uniform vec2 u_res;
uniform float u_time;
uniform float u_phase; // 0..2PI seamless loop phase
uniform float u_mix;
uniform int u_blendMode;
uniform int u_wrapMode;
uniform int u_alphaMode;

const float PI = 3.14159265359;
const float TAU = 6.28318530718;

float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

vec2 wrapUV(vec2 uv, int mode, out float mask) {
  mask = 1.0;
  if (mode == 0) {
    return clamp(uv, 0.0, 1.0);
  } else if (mode == 1) {
    vec2 m = mod(uv, 2.0);
    return 1.0 - abs(m - 1.0);
  } else if (mode == 2) {
    return fract(uv);
  } else {
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
      mask = 0.0;
      return clamp(uv, 0.0, 1.0);
    }
    return uv;
  }
}

vec4 sampleWrapped(sampler2D t, vec2 uv, int mode) {
  float m = 1.0;
  vec2 w = wrapUV(uv, mode, m);
  vec4 c = texture(t, w);
  return vec4(c.rgb * m, c.a * m);
}

vec3 blendColor(vec3 base, vec3 top, int mode) {
  if (mode == 1) return base * top; // multiply
  if (mode == 2) return 1.0 - (1.0 - base) * (1.0 - top); // screen
  if (mode == 3) return mix(2.0 * base * top, 1.0 - 2.0 * (1.0 - base) * (1.0 - top), step(0.5, base)); // overlay
  if (mode == 4) { // soft light
    return mix(
      2.0 * base * top + base * base * (1.0 - 2.0 * top),
      sqrt(max(base, 0.0)) * (2.0 * top - 1.0) + 2.0 * base * (1.0 - top),
      step(0.5, top)
    );
  }
  if (mode == 5) return mix(2.0 * base * top, 1.0 - 2.0 * (1.0 - base) * (1.0 - top), step(0.5, top)); // hard light
  if (mode == 6) return abs(base - top); // difference
  if (mode == 7) return base + top - 2.0 * base * top; // exclusion
  if (mode == 8) return min(base / max(1.0 - top, 0.001), 1.0); // color dodge
  if (mode == 9) return min(base + top, 1.0); // add
  return top; // normal
}

vec4 compositePass(vec4 base, vec4 passCol, float passMix) {
  vec3 blended = blendColor(base.rgb, clamp(passCol.rgb, 0.0, 1.0), u_blendMode);
  float m = clamp(passMix * passCol.a, 0.0, 1.0);
  vec3 outRgb = mix(base.rgb, blended, m);
  float outA = max(base.a, m);
  if (u_alphaMode == 1) outA = base.a;
  if (u_alphaMode == 2) outA = base.a * passCol.a;
  return vec4(outRgb, outA);
}

// Hash / Simplex-like value noise
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

vec3 permute(vec3 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }

float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
  vec2 i  = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod(i, 289.0);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m;
  m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x  = a0.x * x0.x + h.x * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

float fbm(vec2 p, int octaves, int mode) {
  float value = 0.0;
  float amp = 0.5;
  float freq = 1.0;
  float norm = 0.0;
  for (int i = 0; i < 5; i++) {
    if (i >= octaves) break;
    float n = snoise(p * freq);
    if (mode == 1) n = 1.0 - abs(n) * 1.4; // ridge
    else if (mode == 2) n = abs(n) * 2.0 - 1.0; // turbulence
    value += n * amp;
    norm += amp;
    freq *= 2.02;
    amp *= 0.5;
  }
  return value / max(norm, 0.001);
}

vec2 rotate2d(vec2 p, float a) {
  float s = sin(a), c = cos(a);
  return mat2(c, -s, s, c) * p;
}

vec3 evalGradient(float t, vec3 colors[8], float pos[8], int count) {
  t = clamp(t, 0.0, 1.0);
  if (count <= 1) return colors[0];
  vec3 col = colors[0];
  for (int i = 0; i < 7; i++) {
    if (i + 1 >= count) break;
    float a = pos[i];
    float b = pos[i + 1];
    if (t >= a && t <= b) {
      float f = (t - a) / max(b - a, 0.0001);
      col = mix(colors[i], colors[i + 1], f);
      break;
    } else if (t > b) {
      col = colors[i + 1];
    }
  }
  return col;
}
`;

export const SHADER_SOURCES: Record<string, string> = {
  copy: `#version 300 es
${COMMON_GLSL}
void main() {
  fragColor = texture(u_tex, v_uv);
}`,

  fill_color: `#version 300 es
${COMMON_GLSL}
uniform vec3 u_color;
void main() {
  vec4 base = texture(u_tex, v_uv);
  fragColor = compositePass(base, vec4(u_color, 1.0), u_mix);
}`,

  fill_media: `#version 300 es
${COMMON_GLSL}
uniform vec2 u_mediaSize;
uniform float u_scale;
uniform float u_rotate;
uniform vec2 u_offset;
void main() {
  vec4 base = texture(u_tex, v_uv);
  float canvasAspect = u_res.x / max(u_res.y, 1.0);
  float mediaAspect = u_mediaSize.x / max(u_mediaSize.y, 1.0);
  vec2 p = v_uv - 0.5 - u_offset * 0.5;
  p.x *= canvasAspect;
  p = rotate2d(p, u_rotate);
  p /= max(u_scale, 0.05);
  if (mediaAspect > 1.0) {
    p.x /= mediaAspect;
  } else {
    p.y *= mediaAspect;
  }
  // Fit nicely inside frame when scale == 1
  vec2 uv = p + 0.5;
  float mask = 1.0;
  vec2 wuv = wrapUV(vec2(uv.x, 1.0 - uv.y), u_wrapMode, mask);
  vec4 mCol = texture(u_media, wuv);
  mCol.a *= mask;
  fragColor = compositePass(base, mCol, u_mix);
}`,

  fill_gradient: `#version 300 es
${COMMON_GLSL}
uniform int u_gradMode; // 0 linear, 1 radial, 2 conic, 3 diamond
uniform vec3 u_colors[8];
uniform float u_stops[8];
uniform int u_stopCount;
uniform float u_scale;
uniform float u_angle;
uniform int u_reverse;
uniform vec2 u_center;
uniform float u_animSpeed;
void main() {
  vec4 base = texture(u_tex, v_uv);
  float aspect = u_res.x / max(u_res.y, 1.0);
  vec2 p = (v_uv - 0.5 - u_center * 0.5);
  vec2 pa = vec2(p.x * aspect, p.y);
  float drift = sin(u_phase) * u_animSpeed * 0.12;
  float rot = u_angle + u_phase * u_animSpeed * 0.35 * (u_gradMode == 2 ? 1.0 : 0.25);
  float t = 0.0;
  if (u_gradMode == 0) {
    vec2 dir = vec2(cos(rot), sin(rot));
    t = dot(p, dir) / max(u_scale, 0.05) + 0.5 + drift;
  } else if (u_gradMode == 1) {
    t = length(pa) * 1.414 / max(u_scale, 0.05) + drift * 0.5;
  } else if (u_gradMode == 2) {
    float a = atan(pa.y, pa.x) - rot;
    t = fract(a / TAU + 0.5);
  } else {
    vec2 pr = rotate2d(pa, rot);
    t = (abs(pr.x) + abs(pr.y)) * 1.15 / max(u_scale, 0.05) + drift * 0.5;
  }
  float mask = 1.0;
  vec2 wt = wrapUV(vec2(t, 0.5), u_wrapMode, mask);
  float ft = wt.x;
  if (u_reverse == 1) ft = 1.0 - ft;
  vec3 col = evalGradient(ft, u_colors, u_stops, u_stopCount);
  fragColor = compositePass(base, vec4(col, mask), u_mix);
}`,

  fill_noise: `#version 300 es
${COMMON_GLSL}
uniform float u_lumaMin;
uniform float u_lumaMax;
uniform float u_contrast;
uniform int u_colorNoise;
uniform float u_size;
uniform float u_fps;
void main() {
  vec4 base = texture(u_tex, v_uv);
  float lum = luma(base.rgb);
  float lumaGate = smoothstep(u_lumaMin - 0.05, u_lumaMin + 0.05, lum) * (1.0 - smoothstep(u_lumaMax - 0.05, u_lumaMax + 0.05, lum));
  float frame = u_fps > 0.0 ? floor(u_time * u_fps) * 0.137 : 0.0;
  vec2 coord = floor(gl_FragCoord.xy / max(u_size, 0.5));
  vec3 nCol;
  if (u_colorNoise == 1) {
    nCol = vec3(
      hash12(coord + vec2(frame, frame * 1.7)),
      hash12(coord + vec2(frame * 2.3 + 17.0, frame)),
      hash12(coord + vec2(frame + 43.0, frame * 3.1 + 11.0))
    );
  } else {
    float n = hash12(coord + vec2(frame, frame * 1.9));
    nCol = vec3(n);
  }
  nCol = clamp((nCol - 0.5) * u_contrast + 0.5, 0.0, 1.0);
  fragColor = compositePass(base, vec4(nCol, lumaGate), u_mix);
}`,

  displace_sine: `#version 300 es
${COMMON_GLSL}
uniform int u_axis; // 0 both, 1 horizontal, 2 vertical, 3 radial
uniform float u_amp;
uniform float u_freq;
uniform float u_wavePhase;
uniform float u_speed;
uniform float u_twist;
void main() {
  vec2 uv = v_uv;
  float t = u_wavePhase + u_phase * max(u_speed, 0.0);
  float scale = u_amp / 1000.0;
  vec2 d = vec2(0.0);
  if (u_axis == 0) {
    d.x = sin(uv.y * u_freq * TAU + t + uv.x * u_twist) * scale;
    d.y = cos(uv.x * u_freq * TAU - t + uv.y * u_twist) * scale;
  } else if (u_axis == 1) {
    d.x = sin(uv.y * u_freq * TAU + t + uv.x * u_twist * 2.0) * scale;
  } else if (u_axis == 2) {
    d.y = sin(uv.x * u_freq * TAU + t + uv.y * u_twist * 2.0) * scale;
  } else {
    vec2 p = uv - 0.5;
    float r = length(p);
    float w = sin(r * u_freq * TAU - t + atan(p.y, p.x) * round(u_twist));
    d = normalize(p + vec2(0.0001)) * w * scale;
  }
  fragColor = sampleWrapped(u_tex, uv + d, u_wrapMode);
}`,

  displace_cubic: `#version 300 es
${COMMON_GLSL}
uniform float u_cellSize;
uniform float u_strength;
uniform float u_roundness;
uniform float u_angle;
uniform float u_speed;
uniform float u_seed;
void main() {
  float aspect = u_res.x / max(u_res.y, 1.0);
  vec2 p = v_uv - 0.5;
  p.x *= aspect;
  p = rotate2d(p, u_angle);
  vec2 grid = p * u_cellSize;
  vec2 cell = floor(grid);
  vec2 f = fract(grid) - 0.5;
  float h = hash12(cell + vec2(u_seed * 0.71, u_seed * 1.13));
  vec2 h2 = hash22(cell + vec2(u_seed, u_seed * 0.5)) * 2.0 - 1.0;
  float anim = sin(u_phase * max(u_speed, 0.0) + h * TAU);
  float curve = 1.0 - smoothstep(0.0, 0.5 + u_roundness * 0.25, length(f));
  vec2 disp = (h2 * anim * 0.65 + f * curve * (0.4 + u_roundness)) * (u_strength / 600.0);
  fragColor = sampleWrapped(u_tex, v_uv + disp, u_wrapMode);
}`,

  displace_simplex: `#version 300 es
${COMMON_GLSL}
uniform int u_noiseMode; // 0 2d, 1 ridge, 2 turb, 3 curl
uniform float u_amplify;
uniform int u_octaves;
uniform float u_axisAspect;
uniform float u_rotate;
uniform float u_freq;
uniform float u_speed;
uniform float u_seed;
void main() {
  float aspect = u_res.x / max(u_res.y, 1.0);
  vec2 p = v_uv - 0.5;
  p.x *= aspect;
  p = rotate2d(p, u_rotate);
  float sx = u_freq * (1.0 + max(u_axisAspect, 0.0) * 1.8);
  float sy = u_freq * (1.0 + max(-u_axisAspect, 0.0) * 1.8);
  vec2 sp = vec2(p.x * sx, p.y * sy) + vec2(u_seed * 3.17, u_seed * 1.73);
  float loopR = u_speed / 28.0;
  vec2 anim = vec2(cos(u_phase) * loopR, sin(u_phase) * loopR);
  vec2 d;
  if (u_noiseMode == 3) {
    float e = 0.08;
    float n1 = fbm(sp + anim + vec2(0.0, e), u_octaves, 0);
    float n2 = fbm(sp + anim - vec2(0.0, e), u_octaves, 0);
    float n3 = fbm(sp + anim + vec2(e, 0.0), u_octaves, 0);
    float n4 = fbm(sp + anim - vec2(e, 0.0), u_octaves, 0);
    d = vec2(n1 - n2, -(n3 - n4)) * 2.2;
  } else {
    float nx = fbm(sp + anim, u_octaves, u_noiseMode);
    float ny = fbm(sp - anim + vec2(19.4, 7.8), u_octaves, u_noiseMode);
    d = vec2(nx, ny);
  }
  vec2 disp = d * (u_amplify / 420.0);
  fragColor = sampleWrapped(u_tex, v_uv + disp, u_wrapMode);
}`,

  displace_texture: `#version 300 es
${COMMON_GLSL}
uniform vec2 u_strength;
uniform float u_scale;
uniform float u_speed;
void main() {
  vec2 muv = (v_uv - 0.5) / max(u_scale, 0.1) + 0.5 + vec2(sin(u_phase), cos(u_phase)) * u_speed * 0.06;
  vec4 m = sampleWrapped(u_media, fract(muv), 2);
  float dx = (m.r - 0.5) * u_strength.x / 360.0;
  float dy = (m.g - 0.5) * u_strength.y / 360.0;
  fragColor = sampleWrapped(u_tex, v_uv + vec2(dx, dy), u_wrapMode);
}`,

  blur_gaussian: `#version 300 es
${COMMON_GLSL}
uniform float u_radius;
uniform float u_aspect;
void main() {
  vec4 base = texture(u_tex, v_uv);
  if (u_radius < 0.1) { fragColor = base; return; }
  vec2 texel = u_radius / u_res;
  float sx = 1.0 + max(u_aspect, 0.0) * 1.6;
  float sy = 1.0 + max(-u_aspect, 0.0) * 1.6;
  vec2 stepDir = texel * vec2(sx, sy);
  vec4 sum = vec4(0.0);
  float wsum = 0.0;
  for (int x = -3; x <= 3; x++) {
    for (int y = -3; y <= 3; y++) {
      float d2 = float(x * x + y * y);
      float w = exp(-d2 / 8.0);
      sum += texture(u_tex, clamp(v_uv + vec2(float(x), float(y)) * stepDir * 0.55, 0.0, 1.0)) * w;
      wsum += w;
    }
  }
  vec4 blurred = sum / wsum;
  fragColor = compositePass(base, blurred, u_mix);
}`,

  blur_motion: `#version 300 es
${COMMON_GLSL}
uniform float u_distance;
uniform float u_angle;
void main() {
  vec4 base = texture(u_tex, v_uv);
  if (u_distance < 0.2) { fragColor = base; return; }
  vec2 dir = vec2(cos(u_angle), sin(u_angle)) * (u_distance / u_res);
  vec4 sum = vec4(0.0);
  float wsum = 0.0;
  for (int i = -7; i <= 7; i++) {
    float t = float(i) / 7.0;
    float w = 1.0 - abs(t) * 0.45;
    sum += texture(u_tex, clamp(v_uv + dir * t, 0.0, 1.0)) * w;
    wsum += w;
  }
  fragColor = compositePass(base, sum / wsum, u_mix);
}`,

  blur_bluenoise: `#version 300 es
${COMMON_GLSL}
uniform float u_radius;
uniform float u_jitter;
uniform int u_temporal;
void main() {
  vec4 base = texture(u_tex, v_uv);
  if (u_radius < 0.1) { fragColor = base; return; }
  float tf = u_temporal == 1 ? floor(u_time * 20.0) * 0.21 : 0.0;
  vec4 sum = vec4(0.0);
  float rad = u_radius / u_res.y;
  for (int i = 0; i < 12; i++) {
    float fi = float(i);
    vec2 rnd = hash22(gl_FragCoord.xy + vec2(fi * 17.3 + tf, fi * 9.7 - tf));
    float ang = rnd.x * TAU;
    float dist = sqrt(rnd.y) * rad * (0.5 + u_jitter);
    vec2 off = vec2(cos(ang) * (u_res.y / u_res.x), sin(ang)) * dist;
    sum += texture(u_tex, clamp(v_uv + off, 0.0, 1.0));
  }
  fragColor = compositePass(base, sum / 12.0, u_mix);
}`,

  color_gradient_map: `#version 300 es
${COMMON_GLSL}
uniform vec3 u_colors[8];
uniform float u_stops[8];
uniform int u_stopCount;
uniform int u_reverse;
uniform float u_contrast;
uniform float u_cycleSpeed;
void main() {
  vec4 base = texture(u_tex, v_uv);
  float l = clamp((luma(base.rgb) - 0.5) * u_contrast + 0.5, 0.0, 1.0);
  if (u_cycleSpeed > 0.0) {
    l = fract(l + u_phase / TAU * u_cycleSpeed);
  }
  if (u_reverse == 1) l = 1.0 - l;
  vec3 col = evalGradient(l, u_colors, u_stops, u_stopCount);
  fragColor = compositePass(base, vec4(col, 1.0), u_mix);
}`,

  color_adjust: `#version 300 es
${COMMON_GLSL}
uniform float u_brightness;
uniform float u_contrast;
uniform float u_saturation;
uniform float u_hueShift;
vec3 hueRotate(vec3 color, float angle) {
  const vec3 k = vec3(0.57735, 0.57735, 0.57735);
  float cosAngle = cos(angle);
  return color * cosAngle + cross(k, color) * sin(angle) + k * dot(k, color) * (1.0 - cosAngle);
}
void main() {
  vec4 base = texture(u_tex, v_uv);
  vec3 c = base.rgb + u_brightness;
  float cf = 1.0 + u_contrast * 1.1;
  c = (c - 0.5) * max(cf, 0.05) + 0.5;
  float l = luma(c);
  c = mix(vec3(l), c, u_saturation);
  if (abs(u_hueShift) > 0.001) {
    c = hueRotate(c, u_hueShift);
  }
  fragColor = vec4(mix(base.rgb, clamp(c, 0.0, 1.0), u_mix), base.a);
}`,

  color_rgb_shift: `#version 300 es
${COMMON_GLSL}
uniform float u_amount;
uniform float u_angle;
uniform float u_radial;
uniform float u_pulseSpeed;
void main() {
  vec4 base = texture(u_tex, v_uv);
  float pulse = 1.0 + sin(u_phase * max(u_pulseSpeed, 0.0)) * 0.25 * step(0.01, u_pulseSpeed);
  float amt = (u_amount / 1000.0) * pulse;
  vec2 dDir = vec2(cos(u_angle), sin(u_angle));
  vec2 radVec = (v_uv - 0.5) * 2.0;
  vec2 off = mix(dDir, radVec, u_radial) * amt;
  float r = texture(u_tex, clamp(v_uv + off, 0.0, 1.0)).r;
  float g = base.g;
  float b = texture(u_tex, clamp(v_uv - off, 0.0, 1.0)).b;
  fragColor = compositePass(base, vec4(r, g, b, 1.0), u_mix);
}`,

  color_luma_bands: `#version 300 es
${COMMON_GLSL}
uniform float u_lumaWeight;
uniform float u_animRange;
uniform float u_frequency;
uniform float u_bandPhase;
uniform float u_phaseAnim;
uniform float u_contrast;
void main() {
  vec4 base = texture(u_tex, v_uv);
  float l = luma(base.rgb);
  float p = u_bandPhase + u_phase * u_phaseAnim + sin(u_phase) * u_animRange * 2.0;
  float w = l * u_lumaWeight * u_frequency * PI + p;
  vec3 bands = vec3(
    0.5 + 0.5 * sin(w),
    0.5 + 0.5 * sin(w + 0.35),
    0.5 + 0.5 * sin(w + 0.7)
  );
  bands = clamp((bands - 0.5) * u_contrast + 0.5, 0.0, 1.0);
  fragColor = compositePass(base, vec4(bands, 1.0), u_mix);
}`,

  effect_emboss: `#version 300 es
${COMMON_GLSL}
uniform int u_heightFrom; // 0 luma, 1 red, 2 edge
uniform float u_depth;
uniform float u_offset;
uniform float u_softness;
uniform int u_contour; // 0 linear, 1 gaussian, 2 ring, 3 double
uniform float u_altitude;
uniform float u_angle;
uniform int u_colorMode; // 0 colored, 1 mono, 2 chrome
uniform vec3 u_hiColor;
uniform float u_hiOpacity;
uniform vec3 u_shColor;
uniform float u_shOpacity;

float getHeight(vec2 uv) {
  vec3 c = texture(u_tex, clamp(uv, 0.0, 1.0)).rgb;
  if (u_heightFrom == 1) return c.r;
  return luma(c);
}

float applyContour(float v) {
  v = clamp(v, 0.0, 1.0);
  if (u_contour == 1) return smoothstep(0.0, 1.0, v) * smoothstep(0.0, 1.0, v);
  if (u_contour == 2) return sin(v * PI);
  if (u_contour == 3) return abs(sin(v * PI * 2.0));
  return v;
}

void main() {
  vec4 base = texture(u_tex, v_uv);
  vec2 texel = (u_offset * (1.0 + u_softness * 2.4)) / u_res;
  float hL = getHeight(v_uv - vec2(texel.x, 0.0));
  float hR = getHeight(v_uv + vec2(texel.x, 0.0));
  float hD = getHeight(v_uv - vec2(0.0, texel.y));
  float hU = getHeight(v_uv + vec2(0.0, texel.y));
  float strength = (u_depth / 12.0);
  vec3 n = normalize(vec3((hL - hR) * strength, (hD - hU) * strength, 1.0));
  if (u_heightFrom == 2) {
    float e = abs(hL - hR) + abs(hD - hU);
    n = normalize(vec3((hL - hR) * strength * (1.0 + e * 6.0), (hD - hU) * strength * (1.0 + e * 6.0), 1.0));
  }
  vec3 lightDir = normalize(vec3(cos(u_angle) * cos(u_altitude), sin(u_angle) * cos(u_altitude), sin(u_altitude)));
  vec3 halfVec = normalize(lightDir + vec3(0.0, 0.0, 1.0));
  float diff = dot(n, lightDir);
  float spec = pow(max(dot(n, halfVec), 0.0), 14.0);
  float hi = applyContour(max(diff, 0.0)) * 0.72 + spec * 0.85;
  float sh = applyContour(max(-diff, 0.0));

  vec3 col = base.rgb;
  if (u_colorMode == 1) {
    float gray = clamp(luma(col) + hi * u_hiOpacity * 0.7 - sh * u_shOpacity * 0.65, 0.0, 1.0);
    col = vec3(gray);
  } else if (u_colorMode == 2) {
    float refl = sin(n.x * 4.5 + n.y * 3.8 + dot(n, lightDir) * 3.2) * 0.5 + 0.5;
    vec3 env = mix(u_shColor * 0.7, u_hiColor, smoothstep(0.15, 0.85, refl));
    col = mix(col * (0.45 + refl * 1.15), env, 0.42) + spec * u_hiColor * u_hiOpacity * 0.9;
  } else {
    col = col + u_hiColor * hi * u_hiOpacity * 0.62;
    col = mix(col, col * (1.0 - u_shOpacity * 0.8) + u_shColor * 0.08, sh * u_shOpacity * 0.75);
  }
  fragColor = compositePass(base, vec4(clamp(col, 0.0, 1.0), 1.0), u_mix);
}`,

  effect_lens_grid: `#version 300 es
${COMMON_GLSL}
uniform float u_cols;
uniform float u_rows;
uniform float u_curvature;
uniform float u_aberration;
uniform float u_specular;
uniform float u_speed;
void main() {
  vec4 base = texture(u_tex, v_uv);
  vec2 drift = vec2(sin(u_phase), cos(u_phase)) * u_speed * 0.05;
  vec2 grid = (v_uv + drift) * vec2(u_cols, u_rows);
  vec2 cell = floor(grid);
  vec2 f = fract(grid) - 0.5;
  float r = length(f) * 2.0;
  float lens = smoothstep(1.0, 0.0, r);
  vec2 uvOff = f * (1.0 - lens * u_curvature * 0.85) - f;
  vec2 sampleUv = (cell + 0.5 + f + uvOff) / vec2(u_cols, u_rows) - drift;
  vec2 ab = normalize(f + vec2(0.0001)) * u_aberration * 0.008 * r;
  float cr = texture(u_tex, clamp(sampleUv + ab, 0.0, 1.0)).r;
  float cg = texture(u_tex, clamp(sampleUv, 0.0, 1.0)).g;
  float cb = texture(u_tex, clamp(sampleUv - ab, 0.0, 1.0)).b;
  vec3 n = normalize(vec3(f * u_curvature * 2.2, max(0.15, lens)));
  float spec = pow(max(dot(n, normalize(vec3(-0.5, 0.6, 0.8))), 0.0), 16.0);
  float rim = smoothstep(0.75, 0.98, r) * 0.25;
  vec3 col = vec3(cr, cg, cb) + vec3(spec * u_specular) - vec3(rim * 0.5);
  fragColor = compositePass(base, vec4(clamp(col, 0.0, 1.0), 1.0), u_mix);
}`,

  effect_warp_grid: `#version 300 es
${COMMON_GLSL}
uniform float u_density;
uniform float u_warp;
uniform float u_twirl;
uniform float u_lineOverlay;
uniform float u_speed;
void main() {
  vec4 base = texture(u_tex, v_uv);
  vec2 p = v_uv - 0.5;
  float r = length(p);
  float ang = u_twirl * exp(-r * 2.6) * (0.85 + 0.15 * sin(u_phase * max(u_speed, 0.1)));
  vec2 pr = rotate2d(p, ang);
  float t = u_phase * max(u_speed, 0.0);
  vec2 w = vec2(
    sin(pr.y * u_density * 1.4 + t),
    cos(pr.x * u_density * 1.4 - t)
  ) * (u_warp * 0.055);
  vec2 uv = pr + 0.5 + w;
  vec3 col = texture(u_tex, clamp(uv, 0.0, 1.0)).rgb;
  if (u_lineOverlay > 0.01) {
    vec2 g = abs(fract(uv * u_density) - 0.5);
    float line = 1.0 - smoothstep(0.0, 0.045, min(g.x, g.y));
    col = mix(col, vec3(1.0), line * u_lineOverlay * 0.7);
  }
  fragColor = compositePass(base, vec4(col, 1.0), u_mix);
}`,

  effect_ribbed_glass: `#version 300 es
${COMMON_GLSL}
uniform float u_ribs;
uniform float u_angle;
uniform float u_refraction;
uniform float u_dispersion;
uniform float u_specular;
uniform float u_speed;
void main() {
  vec4 base = texture(u_tex, v_uv);
  vec2 p = v_uv - 0.5;
  vec2 pr = rotate2d(p, u_angle);
  float shift = sin(u_phase) * u_speed * 0.25;
  float ribPos = pr.x * u_ribs + shift;
  float f = fract(ribPos);
  float ribCurve = (f - 0.5) * 2.0; // -1..1 across each rib
  float lens = sin(ribCurve * PI * 0.5);
  vec2 offsetDir = rotate2d(vec2(1.0, 0.0), -u_angle);
  vec2 disp = offsetDir * lens * (u_refraction * 0.022);
  vec2 ab = offsetDir * (u_dispersion * 0.0085 * abs(ribCurve));
  float r = texture(u_tex, clamp(v_uv + disp + ab, 0.0, 1.0)).r;
  float g = texture(u_tex, clamp(v_uv + disp, 0.0, 1.0)).g;
  float b = texture(u_tex, clamp(v_uv + disp - ab, 0.0, 1.0)).b;
  float highlight = pow(max(0.0, 1.0 - abs(f - 0.24) * 5.0), 3.0) * u_specular * 0.45;
  float groove = pow(max(0.0, 1.0 - abs(f - 0.02) * 14.0), 2.0) * 0.22;
  vec3 col = vec3(r, g, b) + vec3(highlight) - vec3(groove);
  fragColor = compositePass(base, vec4(clamp(col, 0.0, 1.0), 1.0), u_mix);
}`,

  effect_kaleidoscope: `#version 300 es
${COMMON_GLSL}
uniform float u_segments;
uniform float u_angle;
uniform float u_zoom;
uniform float u_spinSpeed;
void main() {
  vec4 base = texture(u_tex, v_uv);
  float aspect = u_res.x / max(u_res.y, 1.0);
  vec2 p = v_uv - 0.5;
  p.x *= aspect;
  float r = length(p) / max(u_zoom, 0.1);
  float seg = max(2.0, round(u_segments));
  float sector = TAU / seg;
  float a = atan(p.y, p.x) + u_angle + u_phase * u_spinSpeed;
  a = mod(a, sector);
  if (a > sector * 0.5) a = sector - a;
  vec2 kp = vec2(cos(a), sin(a)) * r;
  kp.x /= aspect;
  vec4 col = sampleWrapped(u_tex, kp + 0.5, u_wrapMode);
  fragColor = compositePass(base, col, u_mix);
}`,

  effect_halftone: `#version 300 es
${COMMON_GLSL}
uniform float u_density;
uniform float u_angle;
uniform float u_contrast;
uniform int u_preserveColor;
uniform vec3 u_inkColor;
uniform vec3 u_bgColor;
void main() {
  vec4 base = texture(u_tex, v_uv);
  float aspect = u_res.x / max(u_res.y, 1.0);
  vec2 p = v_uv - 0.5;
  p.x *= aspect;
  vec2 pr = rotate2d(p, u_angle);
  vec2 grid = pr * u_density;
  vec2 cellCenter = (floor(grid) + 0.5) / u_density;
  vec2 sampleP = rotate2d(cellCenter, -u_angle);
  sampleP.x /= aspect;
  vec3 sc = texture(u_tex, clamp(sampleP + 0.5, 0.0, 1.0)).rgb;
  float lum = clamp((luma(sc) - 0.5) * u_contrast + 0.5, 0.0, 1.0);
  vec2 f = fract(grid) - 0.5;
  float radius = sqrt(lum) * 0.48;
  float dotMask = 1.0 - smoothstep(radius - 0.06, radius + 0.06, length(f));
  vec3 fg = u_preserveColor == 1 ? sc : u_inkColor;
  vec3 col = mix(u_bgColor, fg, dotMask);
  fragColor = compositePass(base, vec4(col, 1.0), u_mix);
}`,

  effect_bloom: `#version 300 es
${COMMON_GLSL}
uniform float u_threshold;
uniform float u_intensity;
uniform float u_radius;
uniform vec3 u_tint;
void main() {
  vec4 base = texture(u_tex, v_uv);
  vec2 texel = u_radius / u_res;
  vec3 glow = vec3(0.0);
  float wsum = 0.0;
  for (int x = -3; x <= 3; x++) {
    for (int y = -3; y <= 3; y++) {
      float d2 = float(x * x + y * y);
      float w = exp(-d2 / 9.0);
      vec3 c = texture(u_tex, clamp(v_uv + vec2(float(x), float(y)) * texel * 0.65, 0.0, 1.0)).rgb;
      float l = luma(c);
      float mask = smoothstep(u_threshold, 1.0, l);
      glow += c * mask * w;
      wsum += w;
    }
  }
  glow = (glow / max(wsum, 0.001)) * u_tint * u_intensity;
  vec3 outCol = clamp(base.rgb + glow, 0.0, 1.0);
  fragColor = vec4(mix(base.rgb, outCol, u_mix), base.a);
}`,

  effect_vignette: `#version 300 es
${COMMON_GLSL}
uniform float u_amount;
uniform float u_radius;
uniform float u_feather;
uniform vec3 u_color;
void main() {
  vec4 base = texture(u_tex, v_uv);
  float aspect = u_res.x / max(u_res.y, 1.0);
  vec2 p = v_uv - 0.5;
  p.x *= aspect * 0.85;
  float d = length(p) * 1.414;
  float v = smoothstep(u_radius, u_radius + max(u_feather, 0.05), d);
  vec3 outCol = mix(base.rgb, u_color, v * u_amount);
  fragColor = vec4(mix(base.rgb, outCol, u_mix), base.a);
}`,

  effect_scanlines: `#version 300 es
${COMMON_GLSL}
uniform float u_density;
uniform float u_strength;
uniform float u_rollSpeed;
void main() {
  vec4 base = texture(u_tex, v_uv);
  float scroll = u_phase * u_rollSpeed * 6.0;
  float wave = 0.5 + 0.5 * sin(v_uv.y * u_density * TAU + scroll);
  float line = mix(1.0 - u_strength, 1.0, smoothstep(0.15, 0.85, wave));
  vec3 scan = vec3(line);
  fragColor = compositePass(base, vec4(scan, 1.0), u_mix);
}`,

  effect_pixelate: `#version 300 es
${COMMON_GLSL}
uniform float u_size;
uniform float u_roundness;
uniform float u_gap;
void main() {
  vec4 base = texture(u_tex, v_uv);
  vec2 cells = max(vec2(2.0), u_res / max(u_size, 2.0));
  vec2 g = v_uv * cells;
  vec2 cellUv = (floor(g) + 0.5) / cells;
  vec2 f = fract(g) - 0.5;
  vec3 sc = texture(u_tex, clamp(cellUv, 0.0, 1.0)).rgb;
  float halfBox = 0.5 - u_gap * 0.5;
  vec2 q = abs(f) - vec2(halfBox - u_roundness * halfBox);
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - u_roundness * halfBox;
  float mask = 1.0 - smoothstep(-0.03, 0.03, d);
  vec3 col = mix(vec3(0.04), sc, mask);
  fragColor = compositePass(base, vec4(col, 1.0), u_mix);
}`,

  fill_text: `#version 300 es
${COMMON_GLSL}
void main() {
  vec4 base = texture(u_tex, v_uv);
  vec2 muv = vec2(v_uv.x, 1.0 - v_uv.y);
  vec4 tc = texture(u_media, muv);
  if (tc.a <= 0.001) {
    fragColor = base;
    return;
  }
  vec3 blended = blendColor(base.rgb, tc.rgb, u_blendMode);
  fragColor = vec4(mix(base.rgb, blended, tc.a * u_mix), max(base.a, tc.a * u_mix));
}`,

  effect_film_grain: `#version 300 es
${COMMON_GLSL}
uniform float u_grain;
uniform float u_grainSize;
uniform float u_halation;
uniform vec3 u_halationColor;
uniform float u_fade;
void main() {
  vec4 base = texture(u_tex, v_uv);
  vec3 col = base.rgb;
  if (u_halation > 0.01) {
    vec2 texel = vec2(12.0) / u_res;
    vec3 glow = vec3(0.0);
    float wsum = 0.0;
    for (int x = -2; x <= 2; x++) {
      for (int y = -2; y <= 2; y++) {
        float w = exp(-float(x * x + y * y) / 4.5);
        vec3 s = texture(u_tex, clamp(v_uv + vec2(float(x), float(y)) * texel, 0.0, 1.0)).rgb;
        float hi = smoothstep(0.58, 1.0, luma(s));
        glow += s * hi * w;
        wsum += w;
      }
    }
    col += (glow / max(wsum, 0.001)) * u_halationColor * u_halation;
  }
  // Lifted cinema film black fade
  col = mix(vec3(u_fade), vec3(1.0 - u_fade * 0.25), col);
  // Animated organic 35mm grain
  vec2 gCoord = floor((v_uv * u_res) / max(u_grainSize, 0.5));
  float tTick = floor(u_time * 24.0);
  float n1 = hash12(gCoord + vec2(tTick * 13.7, tTick * 7.3));
  float n2 = hash12(gCoord * 1.17 - vec2(tTick * 5.9, tTick * 19.1));
  float grainVal = (n1 + n2 - 1.0) * u_grain;
  float midWeight = 1.0 - abs(luma(col) * 2.0 - 1.0) * 0.45;
  col = clamp(col + grainVal * midWeight, 0.0, 1.0);
  fragColor = vec4(mix(base.rgb, col, u_mix), base.a);
}`,

  effect_dispersion: `#version 300 es
${COMMON_GLSL}
uniform float u_strength;
uniform float u_angle;
uniform float u_radial;
uniform float u_shimmer;
void main() {
  vec4 base = texture(u_tex, v_uv);
  vec2 p = v_uv - 0.5;
  float dist = length(p);
  vec2 dirLine = vec2(cos(u_angle), sin(u_angle));
  vec2 dirRad = normalize(p + vec2(0.0001)) * (dist * 1.85);
  vec2 dir = normalize(mix(dirLine, dirRad, u_radial) + vec2(0.0001));
  float pulse = 1.0 + sin(u_phase * 2.0) * u_shimmer * 0.35;
  vec2 amt = (dir * (u_strength * pulse) * mix(0.6, dist * 2.2, u_radial)) / u_res;
  vec3 acc = vec3(0.0);
  vec3 weights = vec3(0.0);
  for (int i = -3; i <= 3; i++) {
    float t = float(i) / 3.0;
    vec3 c = texture(u_tex, clamp(v_uv + amt * t, 0.0, 1.0)).rgb;
    vec3 w = vec3(
      exp(-pow((t + 0.72) * 1.9, 2.0)),
      exp(-pow(t * 2.2, 2.0)),
      exp(-pow((t - 0.72) * 1.9, 2.0))
    );
    acc += c * w;
    weights += w;
  }
  vec3 col = clamp(acc / max(weights, vec3(0.001)), 0.0, 1.0);
  fragColor = vec4(mix(base.rgb, col, u_mix), base.a);
}`,

  effect_caustics: `#version 300 es
${COMMON_GLSL}
uniform float u_scale;
uniform float u_sharpness;
uniform float u_speed;
uniform vec3 u_tint;
void main() {
  vec4 base = texture(u_tex, v_uv);
  float aspect = u_res.x / max(u_res.y, 1.0);
  vec2 uv = (v_uv - 0.5) * vec2(aspect, 1.0) * u_scale;
  float t = u_phase * max(u_speed, 0.0);
  vec2 p = uv;
  float c = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i + 1);
    vec2 q = p + vec2(
      sin(p.y * 1.4 + t + fi * 1.7),
      cos(p.x * 1.3 - t * 0.9 + fi * 2.1)
    ) * 0.75;
    float wave = abs(sin(q.x + sin(q.y + t * 0.7)) * cos(q.y + cos(q.x - t * 0.6)));
    c += 1.0 / (0.14 + wave * 1.25);
    p = rotate2d(p * 1.18, 0.62);
  }
  float caust = clamp(pow(c * 0.088, u_sharpness * 0.6), 0.0, 1.0);
  vec3 lightCol = u_tint * caust;
  fragColor = compositePass(base, vec4(lightCol, 1.0), u_mix);
}`,

  mask_media: `#version 300 es
${COMMON_GLSL}
uniform vec2 u_mediaSize;
uniform int u_invert;
uniform float u_threshold;
uniform float u_feather;
uniform float u_scale;
uniform vec2 u_offset;
void main() {
  vec4 base = texture(u_tex, v_uv);
  float canvasAspect = u_res.x / max(u_res.y, 1.0);
  float mediaAspect = u_mediaSize.x / max(u_mediaSize.y, 1.0);
  vec2 p = v_uv - 0.5 - u_offset * 0.5;
  p.x *= canvasAspect;
  p /= max(u_scale, 0.1);
  if (mediaAspect > 1.0) p.x /= mediaAspect;
  else p.y *= mediaAspect;
  vec2 uv = p + 0.5;
  vec2 muv = clamp(vec2(uv.x, 1.0 - uv.y), 0.0, 1.0);
  vec4 mc = texture(u_media, muv);
  float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
  float maskVal = luma(mc.rgb) * mc.a * inside;
  if (u_invert == 1) maskVal = 1.0 - maskVal;
  float alpha = smoothstep(u_threshold - u_feather * 0.5, u_threshold + u_feather * 0.5, maskVal);
  fragColor = vec4(base.rgb * alpha, base.a * alpha);
}`,
};
