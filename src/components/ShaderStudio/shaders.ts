export const VERTEX_SHADER = `#version 300 es
in vec2 aPosition;
out vec2 vUv;

void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

export const FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 outColor;

uniform sampler2D uTexture;
uniform vec2 uResolution;
uniform float uTime;
uniform int uEffect;
uniform float uParams[4];
uniform float uPassMix;

vec3 permute(vec3 x) {
  return mod(((x * 34.0) + 1.0) * x, 289.0);
}

float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439,
                      -0.577350269189626, 0.024390243902439);
  vec2 i = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod(i, 289.0);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0))
                 + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy),
                           dot(x12.zw, x12.zw)), 0.0);
  m *= m;
  m *= m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x = a0.x * x0.x + h.x * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

float hash(vec2 point) {
  vec3 p3 = fract(vec3(point.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 gradient(vec2 uv, float angle) {
  float rad = radians(angle);
  vec2 direction = vec2(cos(rad), sin(rad));
  float coordinate = dot(uv - 0.5, direction) * 0.5 + 0.5;
  vec3 start = vec3(0.08, 0.72, 0.92);
  vec3 middle = vec3(1.0, 0.24, 0.16);
  vec3 end = vec3(0.98, 0.78, 0.12);
  vec3 color = mix(start, middle, smoothstep(0.0, 0.55, coordinate));
  return mix(color, end, smoothstep(0.55, 1.0, coordinate));
}

void main() {
  vec4 inputColor = texture(uTexture, vUv);
  vec3 color = inputColor.rgb;

  if (uEffect == -1) {
    outColor = inputColor;
    return;
  }

  if (uEffect == 0) {
    vec3 generated = gradient(vUv, uParams[0]);
    color = mix(color, generated, uPassMix);
  } else if (uEffect == 1) {
    float scale = max(1.0, uParams[3]);
    float frequency = max(0.1, uParams[1]);
    float speed = uParams[2] * 0.01;
    vec2 noiseUv = vUv * scale * frequency + vec2(uTime * speed);
    float noiseX = snoise(noiseUv);
    float noiseY = snoise(noiseUv + vec2(19.7, 8.3));
    float amplitude = uParams[0] / 1000.0;
    vec2 displacedUv = clamp(vUv + vec2(noiseX, noiseY) * amplitude, 0.001, 0.999);
    vec3 displaced = texture(uTexture, displacedUv).rgb;
    color = mix(color, displaced, uPassMix);
  } else if (uEffect == 2) {
    float radius = max(0.0, uParams[0]);
    vec2 stepSize = vec2(radius / uResolution.x, radius / uResolution.y * (1.0 + uParams[1]));
    vec3 blur = texture(uTexture, vUv).rgb * 0.16;
    blur += texture(uTexture, vUv + vec2(stepSize.x, 0.0)).rgb * 0.10;
    blur += texture(uTexture, vUv - vec2(stepSize.x, 0.0)).rgb * 0.10;
    blur += texture(uTexture, vUv + vec2(0.0, stepSize.y)).rgb * 0.10;
    blur += texture(uTexture, vUv - vec2(0.0, stepSize.y)).rgb * 0.10;
    blur += texture(uTexture, vUv + stepSize).rgb * 0.135;
    blur += texture(uTexture, vUv - stepSize).rgb * 0.135;
    blur += texture(uTexture, vUv + vec2(stepSize.x, -stepSize.y)).rgb * 0.135;
    blur += texture(uTexture, vUv + vec2(-stepSize.x, stepSize.y)).rgb * 0.135;
    color = mix(color, blur, uPassMix);
  } else if (uEffect == 3) {
    color += uParams[0];
    color = (color - 0.5) * (1.0 + uParams[1]) + 0.5;
    float luminance = dot(color, vec3(0.2126, 0.7152, 0.0722));
    color = mix(vec3(luminance), color, 1.0 + uParams[2]);
    color = clamp(color, 0.0, 1.0);
    color = mix(inputColor.rgb, color, uPassMix);
  } else if (uEffect == 4) {
    float grainSize = max(0.1, uParams[1]);
    vec2 grainUv = floor(vUv * uResolution / grainSize);
    float grain = hash(grainUv + floor(uTime * max(1.0, uParams[2])));
    float noise = (grain - 0.5) * uParams[0];
    vec3 grained = clamp(color + noise, 0.0, 1.0);
    color = mix(color, grained, uPassMix);
  }

  outColor = vec4(color, inputColor.a);
}`;

