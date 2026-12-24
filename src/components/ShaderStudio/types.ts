export type ShaderEffectType =
  | "gradient"
  | "displace"
  | "blur"
  | "color"
  | "grain";

export type ShaderParams = Record<string, number>;

export type ShaderEffect = {
  id: string;
  type: ShaderEffectType;
  name: string;
  enabled: boolean;
  params: ShaderParams;
};

export type ShaderStack = {
  version: 1;
  name: string;
  width: number;
  height: number;
  fps: number;
  duration: number;
  effects: ShaderEffect[];
};

export type EffectControl = {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
};

export type EffectDefinition = {
  type: ShaderEffectType;
  name: string;
  description: string;
  controls: EffectControl[];
};

export const EFFECT_DEFINITIONS: EffectDefinition[] = [
  {
    type: "gradient",
    name: "Gradient Fill",
    description: "Creates a layered linear gradient.",
    controls: [
      { key: "angle", label: "Gradient angle", min: 0, max: 360, step: 1, defaultValue: 45 },
      { key: "mix", label: "Pass mix", min: 0, max: 1, step: 0.01, defaultValue: 1 },
    ],
  },
  {
    type: "displace",
    name: "Displace: Simplex Noise",
    description: "Moves pixels with animated procedural noise.",
    controls: [
      { key: "amplitude", label: "Amplitude", min: 0, max: 100, step: 1, defaultValue: 26 },
      { key: "frequency", label: "Frequency", min: 0.1, max: 5, step: 0.1, defaultValue: 1.5 },
      { key: "speed", label: "Noise speed", min: 0, max: 100, step: 1, defaultValue: 25 },
      { key: "scale", label: "Noise scale", min: 1, max: 60, step: 1, defaultValue: 14 },
      { key: "mix", label: "Pass mix", min: 0, max: 1, step: 0.01, defaultValue: 1 },
    ],
  },
  {
    type: "blur",
    name: "Blur: Gaussian",
    description: "Softens detail with a sampled Gaussian blur.",
    controls: [
      { key: "radius", label: "Blur radius", min: 0, max: 12, step: 0.1, defaultValue: 1 },
      { key: "aspect", label: "Aspect ratio", min: -1, max: 1, step: 0.01, defaultValue: 0 },
      { key: "mix", label: "Pass mix", min: 0, max: 1, step: 0.01, defaultValue: 1 },
    ],
  },
  {
    type: "color",
    name: "Color Adjust",
    description: "Controls brightness, contrast, and saturation.",
    controls: [
      { key: "brightness", label: "Brightness", min: -1, max: 1, step: 0.01, defaultValue: 0 },
      { key: "contrast", label: "Contrast", min: -1, max: 2, step: 0.01, defaultValue: 0.35 },
      { key: "saturation", label: "Saturation", min: -1, max: 3, step: 0.01, defaultValue: 1.35 },
      { key: "mix", label: "Pass mix", min: 0, max: 1, step: 0.01, defaultValue: 1 },
    ],
  },
  {
    type: "grain",
    name: "Film Noise Grain",
    description: "Adds animated cinematic grain.",
    controls: [
      { key: "contrast", label: "Grain contrast", min: 0, max: 3, step: 0.01, defaultValue: 1.28 },
      { key: "size", label: "Grain size", min: 0.1, max: 8, step: 0.1, defaultValue: 1.2 },
      { key: "fps", label: "Animation FPS", min: 1, max: 60, step: 1, defaultValue: 24 },
      { key: "mix", label: "Pass mix", min: 0, max: 1, step: 0.01, defaultValue: 0.14 },
    ],
  },
];

export function getEffectDefinition(type: ShaderEffectType) {
  return EFFECT_DEFINITIONS.find((definition) => definition.type === type)!;
}

export function createShaderEffect(type: ShaderEffectType): ShaderEffect {
  const definition = getEffectDefinition(type);
  const params = Object.fromEntries(definition.controls.map((control) => [control.key, control.defaultValue]));
  return {
    id: `${type}-${typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`}`,
    type,
    name: definition.name,
    enabled: true,
    params,
  };
}

export function createDefaultStack(): ShaderStack {
  const types: ShaderEffectType[] = ["gradient", "displace", "blur", "color", "grain"];
  return {
    version: 1,
    name: "Gradient Plating",
    width: 1280,
    height: 720,
    fps: 30,
    duration: 5,
    effects: types.map(createShaderEffect),
  };
}

