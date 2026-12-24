import { ModuleDefinition, ModuleType, StackModule } from '../types/shader';

export const BLEND_OPTIONS = [
  { value: 'normal', label: 'Normal' },
  { value: 'multiply', label: 'Multiply' },
  { value: 'screen', label: 'Screen' },
  { value: 'overlay', label: 'Overlay' },
  { value: 'soft_light', label: 'Soft Light' },
  { value: 'hard_light', label: 'Hard Light' },
  { value: 'difference', label: 'Difference' },
  { value: 'exclusion', label: 'Exclusion' },
  { value: 'color_dodge', label: 'Color Dodge' },
  { value: 'add', label: 'Add' },
];

export const ALPHA_OPTIONS = [
  { value: 'ignore', label: 'Ignore Source Alpha' },
  { value: 'preserve', label: 'Preserve Source Alpha' },
  { value: 'multiply', label: 'Multiply Alpha' },
];

export const WRAP_OPTIONS = [
  { value: 'clamp', label: 'CLAMP' },
  { value: 'mirror', label: 'MIRROR' },
  { value: 'repeat', label: 'REPEAT' },
  { value: 'transparent', label: 'TRANSPARENT' },
];

export const MODULE_DEFINITIONS: ModuleDefinition[] = [
  // FILL
  {
    type: 'fill_media',
    label: 'Fill: Media File',
    category: 'Fill',
    shortDesc: 'Composite built-in or uploaded image/video media',
    params: [
      { key: 'blendMode', label: 'Blending Mode', type: 'select', options: BLEND_OPTIONS, defaultValue: 'normal' },
      { key: 'mix', label: 'Pass Mix', type: 'slider', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 1 },
      { key: 'mediaId', label: 'Texture Media', type: 'media', defaultValue: 'proc_typography' },
      { key: 'scale', label: 'Scale Image (%)', type: 'slider', min: 15, max: 300, step: 1, decimals: 0, defaultValue: 100 },
      { key: 'rotate', label: 'Rotate Image (°)', type: 'slider', min: -180, max: 180, step: 1, decimals: 0, defaultValue: 0 },
      { key: 'offsetX', label: 'Offset X (%)', type: 'slider', min: -100, max: 100, step: 0.5, decimals: 2, defaultValue: 0 },
      { key: 'offsetY', label: 'Offset Y (%)', type: 'slider', min: -100, max: 100, step: 0.5, decimals: 2, defaultValue: 0 },
      { key: 'wrapMode', label: 'Wrapping Mode', type: 'select', options: WRAP_OPTIONS, defaultValue: 'transparent' },
    ],
  },
  {
    type: 'fill_color',
    label: 'Fill: Color',
    category: 'Fill',
    shortDesc: 'Solid color wash with blending controls',
    params: [
      { key: 'blendMode', label: 'Blending Mode', type: 'select', options: BLEND_OPTIONS, defaultValue: 'normal' },
      { key: 'mix', label: 'Pass Mix', type: 'slider', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 1 },
      { key: 'color', label: 'Fill Color', type: 'color', defaultValue: '#18181b' },
      { key: 'alphaMode', label: 'Alpha Mode', type: 'select', options: ALPHA_OPTIONS, defaultValue: 'ignore' },
    ],
  },
  {
    type: 'fill_gradient',
    label: 'Fill: Gradient',
    category: 'Fill',
    shortDesc: 'Multi-stop animated linear, radial, conic, or diamond gradient',
    params: [
      { key: 'blendMode', label: 'Blending Mode', type: 'select', options: BLEND_OPTIONS, defaultValue: 'normal' },
      { key: 'mix', label: 'Pass Mix', type: 'slider', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 1 },
      {
        key: 'gradientMode',
        label: 'Gradient Mode',
        type: 'select',
        options: [
          { value: 'linear', label: 'Linear' },
          { value: 'radial', label: 'Radial' },
          { value: 'conic', label: 'Conic' },
          { value: 'diamond', label: 'Diamond' },
        ],
        defaultValue: 'linear',
      },
      {
        key: 'stops',
        label: 'Gradient Stops',
        type: 'gradient',
        defaultValue: [
          { color: '#14151a', position: 0 },
          { color: '#ef3b2d', position: 35 },
          { color: '#f7c929', position: 70 },
          { color: '#2cb3f7', position: 100 },
        ],
      },
      { key: 'alphaMode', label: 'Alpha Mode', type: 'select', options: ALPHA_OPTIONS, defaultValue: 'ignore' },
      { key: 'scale', label: 'Gradient Scale', type: 'slider', min: 0.1, max: 4, step: 0.01, decimals: 2, defaultValue: 1 },
      { key: 'angle', label: 'Gradient Angle (°)', type: 'slider', min: 0, max: 360, step: 1, decimals: 0, defaultValue: 40 },
      { key: 'reverse', label: 'Reverse Gradient', type: 'toggle', defaultValue: false },
      { key: 'centerX', label: 'Center X', type: 'slider', min: -1, max: 1, step: 0.01, decimals: 2, defaultValue: 0 },
      { key: 'centerY', label: 'Center Y', type: 'slider', min: -1, max: 1, step: 0.01, decimals: 2, defaultValue: 0 },
      { key: 'animateSpeed', label: 'Drift Speed', type: 'slider', min: 0, max: 3, step: 0.05, decimals: 2, defaultValue: 0.35 },
      { key: 'wrapMode', label: 'Wrapping Mode', type: 'select', options: WRAP_OPTIONS, defaultValue: 'clamp' },
    ],
  },
  {
    type: 'fill_noise',
    label: 'Fill: Noise Grain',
    category: 'Fill',
    shortDesc: 'Analog film grain and monochrome/color noise texture',
    params: [
      { key: 'blendMode', label: 'Blending Mode', type: 'select', options: BLEND_OPTIONS, defaultValue: 'overlay' },
      { key: 'mix', label: 'Pass Mix', type: 'slider', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 0.14 },
      { key: 'lumaMin', label: 'Luma Min', type: 'slider', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 0 },
      { key: 'lumaMax', label: 'Luma Max', type: 'slider', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 1 },
      { key: 'contrast', label: 'Grain Contrast', type: 'slider', min: 0.2, max: 3, step: 0.05, decimals: 2, defaultValue: 1.2 },
      { key: 'colorNoise', label: 'Color Noise', type: 'toggle', defaultValue: false },
      { key: 'size', label: 'Grain Size', type: 'slider', min: 0.5, max: 6, step: 0.05, decimals: 2, defaultValue: 1.2 },
      { key: 'alphaMode', label: 'Alpha Mode', type: 'select', options: ALPHA_OPTIONS, defaultValue: 'ignore' },
      { key: 'fps', label: 'Animation (FPS)', type: 'slider', min: 0, max: 60, step: 1, decimals: 0, defaultValue: 24 },
    ],
  },

  // DISPLACE
  {
    type: 'displace_sine',
    label: 'Displace: Sine',
    category: 'Displace',
    shortDesc: 'Harmonic sine-wave ripples and flowing liquid curtains',
    params: [
      {
        key: 'axis',
        label: 'Wave Axis',
        type: 'select',
        options: [
          { value: 'both', label: 'XY Cross Wave' },
          { value: 'horizontal', label: 'Horizontal' },
          { value: 'vertical', label: 'Vertical' },
          { value: 'radial', label: 'Radial Ripple' },
        ],
        defaultValue: 'both',
      },
      { key: 'amplitude', label: 'Amplitude', type: 'slider', min: 0, max: 120, step: 0.5, decimals: 2, defaultValue: 24 },
      { key: 'frequency', label: 'Frequency', type: 'slider', min: 0.5, max: 24, step: 0.1, decimals: 2, defaultValue: 5.5 },
      { key: 'phase', label: 'Phase', type: 'slider', min: 0, max: 6.28, step: 0.01, decimals: 2, defaultValue: 0 },
      { key: 'speed', label: 'Wave Speed', type: 'slider', min: 0, max: 4, step: 0.05, decimals: 2, defaultValue: 1 },
      { key: 'twist', label: 'Wave Twist', type: 'slider', min: -3, max: 3, step: 0.05, decimals: 2, defaultValue: 0.4 },
      { key: 'wrapMode', label: 'Wrapping Mode', type: 'select', options: WRAP_OPTIONS, defaultValue: 'mirror' },
    ],
  },
  {
    type: 'displace_cubic',
    label: 'Displace: Cubic Grid',
    category: 'Displace',
    shortDesc: 'Faceted mosaic tiles and glass-block refractions',
    params: [
      { key: 'cellSize', label: 'Cell Count', type: 'slider', min: 2, max: 64, step: 1, decimals: 0, defaultValue: 14 },
      { key: 'strength', label: 'Displace Strength', type: 'slider', min: 0, max: 100, step: 0.5, decimals: 2, defaultValue: 28 },
      { key: 'roundness', label: 'Cell Roundness', type: 'slider', min: 0, max: 1, step: 0.02, decimals: 2, defaultValue: 0.2 },
      { key: 'angle', label: 'Grid Angle (°)', type: 'slider', min: -180, max: 180, step: 1, decimals: 0, defaultValue: 0 },
      { key: 'speed', label: 'Shift Speed', type: 'slider', min: 0, max: 3, step: 0.05, decimals: 2, defaultValue: 0.6 },
      { key: 'seed', label: 'Pattern Seed', type: 'slider', min: 0, max: 100, step: 1, decimals: 0, defaultValue: 12 },
      { key: 'wrapMode', label: 'Wrapping Mode', type: 'select', options: WRAP_OPTIONS, defaultValue: 'mirror' },
    ],
  },
  {
    type: 'displace_simplex',
    label: 'Displace: Simplex Noise',
    category: 'Displace',
    shortDesc: 'Organic multi-octave FBM, ridge, turbulence, or curl flow',
    params: [
      {
        key: 'noiseMode',
        label: 'Noise Mode',
        type: 'select',
        options: [
          { value: '2d', label: '2D Noise' },
          { value: 'ridge', label: 'Ridge Flow' },
          { value: 'turbulence', label: 'Turbulence' },
          { value: 'curl', label: 'Curl Swirl' },
        ],
        defaultValue: '2d',
      },
      { key: 'amplify', label: 'Amplify', type: 'slider', min: 0, max: 120, step: 0.5, decimals: 2, defaultValue: 26 },
      { key: 'octaves', label: 'Noise Octaves', type: 'slider', min: 1, max: 5, step: 1, decimals: 0, defaultValue: 2 },
      { key: 'axisAspect', label: 'Axis Aspect', type: 'slider', min: -1, max: 1, step: 0.01, decimals: 2, defaultValue: 0 },
      { key: 'rotate', label: 'Domain Rotate (°)', type: 'slider', min: -180, max: 180, step: 1, decimals: 0, defaultValue: 0 },
      { key: 'frequency', label: 'Frequency Scale', type: 'slider', min: 0.3, max: 14, step: 0.05, decimals: 2, defaultValue: 3.5 },
      { key: 'speed', label: 'Noise Speed', type: 'slider', min: 0, max: 100, step: 1, decimals: 0, defaultValue: 25 },
      { key: 'seed', label: 'Noise Seed', type: 'slider', min: 0, max: 200, step: 1, decimals: 0, defaultValue: 12 },
      { key: 'wrapMode', label: 'Wrapping Mode', type: 'select', options: WRAP_OPTIONS, defaultValue: 'mirror' },
    ],
  },
  {
    type: 'displace_texture',
    label: 'Displace: Texture Map',
    category: 'Displace',
    shortDesc: 'Warp the canvas using luminance from any media pool texture',
    params: [
      { key: 'mediaId', label: 'Displacement Map', type: 'media', defaultValue: 'proc_waves' },
      { key: 'strengthX', label: 'Strength X', type: 'slider', min: -100, max: 100, step: 0.5, decimals: 2, defaultValue: 32 },
      { key: 'strengthY', label: 'Strength Y', type: 'slider', min: -100, max: 100, step: 0.5, decimals: 2, defaultValue: 32 },
      { key: 'scale', label: 'Map Scale', type: 'slider', min: 0.25, max: 4, step: 0.05, decimals: 2, defaultValue: 1 },
      { key: 'speed', label: 'Flow Speed', type: 'slider', min: 0, max: 2, step: 0.05, decimals: 2, defaultValue: 0.2 },
      { key: 'wrapMode', label: 'Wrapping Mode', type: 'select', options: WRAP_OPTIONS, defaultValue: 'mirror' },
    ],
  },

  // BLUR
  {
    type: 'blur_gaussian',
    label: 'Blur: Gaussian',
    category: 'Blur',
    shortDesc: 'Smooth anisotropic Gaussian softening',
    params: [
      { key: 'blendMode', label: 'Blending Mode', type: 'select', options: BLEND_OPTIONS, defaultValue: 'normal' },
      { key: 'mix', label: 'Pass Mix', type: 'slider', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 1 },
      { key: 'radius', label: 'Blur Radius', type: 'slider', min: 0, max: 32, step: 0.5, decimals: 0, defaultValue: 4 },
      { key: 'aspect', label: 'Aspect Ratio', type: 'slider', min: -1, max: 1, step: 0.01, decimals: 2, defaultValue: 0 },
    ],
  },
  {
    type: 'blur_motion',
    label: 'Blur: Motion',
    category: 'Blur',
    shortDesc: 'Directional streak and kinetic shutter blur',
    params: [
      { key: 'blendMode', label: 'Blending Mode', type: 'select', options: BLEND_OPTIONS, defaultValue: 'normal' },
      { key: 'mix', label: 'Pass Mix', type: 'slider', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 1 },
      { key: 'distance', label: 'Distance', type: 'slider', min: 0, max: 60, step: 0.5, decimals: 1, defaultValue: 16 },
      { key: 'angle', label: 'Motion Angle (°)', type: 'slider', min: 0, max: 360, step: 1, decimals: 0, defaultValue: 30 },
    ],
  },
  {
    type: 'blur_bluenoise',
    label: 'Blur: Blue-Noise',
    category: 'Blur',
    shortDesc: 'Stochastic frosted diffusion with organic dither texture',
    params: [
      { key: 'blendMode', label: 'Blending Mode', type: 'select', options: BLEND_OPTIONS, defaultValue: 'normal' },
      { key: 'mix', label: 'Pass Mix', type: 'slider', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 1 },
      { key: 'radius', label: 'Frost Radius', type: 'slider', min: 0, max: 40, step: 0.5, decimals: 1, defaultValue: 10 },
      { key: 'jitter', label: 'Noise Jitter', type: 'slider', min: 0, max: 2, step: 0.05, decimals: 2, defaultValue: 0.9 },
      { key: 'temporal', label: 'Animate Shimmer', type: 'toggle', defaultValue: true },
    ],
  },

  // COLOR
  {
    type: 'color_gradient_map',
    label: 'Gradient Map',
    category: 'Color',
    shortDesc: 'Remap image luminance onto a custom multi-stop palette',
    params: [
      { key: 'blendMode', label: 'Blending Mode', type: 'select', options: BLEND_OPTIONS, defaultValue: 'normal' },
      { key: 'mix', label: 'Pass Mix', type: 'slider', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 1 },
      {
        key: 'stops',
        label: 'Palette Stops',
        type: 'gradient',
        defaultValue: [
          { color: '#09090d', position: 0 },
          { color: '#3b1d5e', position: 32 },
          { color: '#e64c66', position: 68 },
          { color: '#fde68a', position: 100 },
        ],
      },
      { key: 'reverse', label: 'Reverse Palette', type: 'toggle', defaultValue: false },
      { key: 'contrast', label: 'Luma Contrast', type: 'slider', min: 0.4, max: 2.5, step: 0.05, decimals: 2, defaultValue: 1.05 },
      { key: 'cycleSpeed', label: 'Cycle Speed', type: 'slider', min: 0, max: 2, step: 0.05, decimals: 2, defaultValue: 0 },
    ],
  },
  {
    type: 'color_adjust',
    label: 'Color Adjust',
    category: 'Color',
    shortDesc: 'Brightness, contrast, saturation, and hue rotation',
    params: [
      { key: 'mix', label: 'Pass Mix', type: 'slider', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 1 },
      { key: 'brightness', label: 'Brightness', type: 'slider', min: -1, max: 1, step: 0.01, decimals: 2, defaultValue: 0 },
      { key: 'contrast', label: 'Contrast', type: 'slider', min: -1, max: 1, step: 0.01, decimals: 2, defaultValue: 0.35 },
      { key: 'saturation', label: 'Saturation', type: 'slider', min: 0, max: 2.5, step: 0.01, decimals: 2, defaultValue: 1.35 },
      { key: 'hueShift', label: 'Hue Shift (°)', type: 'slider', min: -180, max: 180, step: 1, decimals: 0, defaultValue: 0 },
    ],
  },
  {
    type: 'color_rgb_shift',
    label: 'RGB Shift',
    category: 'Color',
    shortDesc: 'Directional and radial chromatic channel separation',
    params: [
      { key: 'blendMode', label: 'Blending Mode', type: 'select', options: BLEND_OPTIONS, defaultValue: 'normal' },
      { key: 'mix', label: 'Pass Mix', type: 'slider', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 1 },
      { key: 'amount', label: 'Shift Amount', type: 'slider', min: 0, max: 50, step: 0.5, decimals: 1, defaultValue: 9 },
      { key: 'angle', label: 'Angle (°)', type: 'slider', min: 0, max: 360, step: 1, decimals: 0, defaultValue: 15 },
      { key: 'radial', label: 'Radial Falloff', type: 'slider', min: 0, max: 1, step: 0.02, decimals: 2, defaultValue: 0.35 },
      { key: 'pulseSpeed', label: 'Animate Pulse', type: 'slider', min: 0, max: 3, step: 0.05, decimals: 2, defaultValue: 0.6 },
    ],
  },
  {
    type: 'color_luma_bands',
    label: 'Luma Bands',
    category: 'Color',
    shortDesc: 'Topographic contour banding and iridescent phase waves',
    params: [
      { key: 'blendMode', label: 'Blending Mode', type: 'select', options: BLEND_OPTIONS, defaultValue: 'overlay' },
      { key: 'mix', label: 'Pass Mix', type: 'slider', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 0.65 },
      { key: 'lumaWeight', label: 'Luma Weight', type: 'slider', min: 0.5, max: 12, step: 0.05, decimals: 2, defaultValue: 3.2 },
      { key: 'animRange', label: 'Animation Range', type: 'slider', min: 0, max: 2, step: 0.01, decimals: 2, defaultValue: 0.35 },
      { key: 'frequency', label: 'Frequency', type: 'slider', min: 0.2, max: 8, step: 0.05, decimals: 2, defaultValue: 1.0 },
      { key: 'phase', label: 'Phase', type: 'slider', min: 0, max: 6.28, step: 0.01, decimals: 2, defaultValue: 0 },
      { key: 'phaseAnim', label: 'Phase Animation', type: 'slider', min: 0, max: 4, step: 0.05, decimals: 2, defaultValue: 0.8 },
      { key: 'contrast', label: 'Bands Contrast', type: 'slider', min: 0.2, max: 3, step: 0.05, decimals: 2, defaultValue: 1.3 },
    ],
  },

  // EFFECTS
  {
    type: 'effect_emboss',
    label: 'Emboss / Relief',
    category: 'Effects',
    shortDesc: '3D directional bevel lighting with colored specular and shadows',
    params: [
      { key: 'blendMode', label: 'Blending Mode', type: 'select', options: BLEND_OPTIONS, defaultValue: 'normal' },
      { key: 'mix', label: 'Pass Mix', type: 'slider', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 1 },
      {
        key: 'heightFrom',
        label: 'Height From',
        type: 'select',
        options: [
          { value: 'luma', label: 'Luma' },
          { value: 'red', label: 'Red Channel' },
          { value: 'edge', label: 'Sobel Edge' },
        ],
        defaultValue: 'luma',
      },
      { key: 'depth', label: 'Depth Size', type: 'slider', min: 0, max: 100, step: 0.5, decimals: 2, defaultValue: 42 },
      { key: 'offset', label: 'Offset Size', type: 'slider', min: 0.3, max: 6, step: 0.05, decimals: 2, defaultValue: 1.4 },
      { key: 'softness', label: 'Blur Softness', type: 'slider', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 0.25 },
      {
        key: 'contour',
        label: 'Gloss Contour',
        type: 'select',
        options: [
          { value: 'linear', label: 'Linear' },
          { value: 'gaussian', label: 'Gaussian' },
          { value: 'ring', label: 'Ring' },
          { value: 'double', label: 'Double' },
        ],
        defaultValue: 'linear',
      },
      { key: 'altitude', label: 'Light Altitude (°)', type: 'slider', min: 5, max: 85, step: 1, decimals: 2, defaultValue: 32 },
      { key: 'angle', label: 'Light Angle (°)', type: 'slider', min: 0, max: 360, step: 1, decimals: 0, defaultValue: 235 },
      {
        key: 'colorMode',
        label: 'Color Mode',
        type: 'select',
        options: [
          { value: 'colored', label: 'Colored Lighting' },
          { value: 'mono', label: 'Monochrome Relief' },
          { value: 'chrome', label: 'Liquid Chrome' },
        ],
        defaultValue: 'colored',
      },
      { key: 'highlightColor', label: 'Highlight Color', type: 'color', defaultValue: '#ffffff' },
      { key: 'highlightOpacity', label: 'Highlight Opacity', type: 'slider', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 0.9 },
      { key: 'shadowColor', label: 'Shadow Color', type: 'color', defaultValue: '#1e293b' },
      { key: 'shadowOpacity', label: 'Shadow Opacity', type: 'slider', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 0.75 },
    ],
  },
  {
    type: 'effect_lens_grid',
    label: 'Lens Grid',
    category: 'Effects',
    shortDesc: 'Bubble wrap and spherical microlens optical array',
    params: [
      { key: 'blendMode', label: 'Blending Mode', type: 'select', options: BLEND_OPTIONS, defaultValue: 'normal' },
      { key: 'mix', label: 'Pass Mix', type: 'slider', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 1 },
      { key: 'columns', label: 'Columns', type: 'slider', min: 2, max: 40, step: 1, decimals: 0, defaultValue: 10 },
      { key: 'rows', label: 'Rows', type: 'slider', min: 2, max: 30, step: 1, decimals: 0, defaultValue: 6 },
      { key: 'curvature', label: 'Lens Curvature', type: 'slider', min: -1.5, max: 1.5, step: 0.02, decimals: 2, defaultValue: 0.75 },
      { key: 'aberration', label: 'Chromatic Fringe', type: 'slider', min: 0, max: 1, step: 0.02, decimals: 2, defaultValue: 0.25 },
      { key: 'specular', label: 'Lens Specular', type: 'slider', min: 0, max: 1, step: 0.02, decimals: 2, defaultValue: 0.45 },
      { key: 'speed', label: 'Drift Speed', type: 'slider', min: 0, max: 2, step: 0.05, decimals: 2, defaultValue: 0.25 },
    ],
  },
  {
    type: 'effect_warp_grid',
    label: 'Warp Grid',
    category: 'Effects',
    shortDesc: 'Architectural distortion lattice with flowing twirl fields',
    params: [
      { key: 'blendMode', label: 'Blending Mode', type: 'select', options: BLEND_OPTIONS, defaultValue: 'normal' },
      { key: 'mix', label: 'Pass Mix', type: 'slider', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 1 },
      { key: 'density', label: 'Grid Density', type: 'slider', min: 2, max: 36, step: 1, decimals: 0, defaultValue: 12 },
      { key: 'warp', label: 'Warp Strength', type: 'slider', min: 0, max: 2, step: 0.02, decimals: 2, defaultValue: 0.55 },
      { key: 'twirl', label: 'Twirl Amount', type: 'slider', min: -4, max: 4, step: 0.05, decimals: 2, defaultValue: 0.4 },
      { key: 'lineOverlay', label: 'Grid Line Overlay', type: 'slider', min: 0, max: 1, step: 0.02, decimals: 2, defaultValue: 0.18 },
      { key: 'speed', label: 'Flow Speed', type: 'slider', min: 0, max: 2.5, step: 0.05, decimals: 2, defaultValue: 0.5 },
    ],
  },
  {
    type: 'effect_ribbed_glass',
    label: 'Ribbed Glass',
    category: 'Effects',
    shortDesc: 'Fluted architectural glass refraction with spectral dispersion',
    params: [
      { key: 'blendMode', label: 'Blending Mode', type: 'select', options: BLEND_OPTIONS, defaultValue: 'normal' },
      { key: 'mix', label: 'Pass Mix', type: 'slider', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 1 },
      { key: 'ribs', label: 'Rib Count', type: 'slider', min: 4, max: 90, step: 1, decimals: 0, defaultValue: 32 },
      { key: 'angle', label: 'Rib Angle (°)', type: 'slider', min: -90, max: 90, step: 1, decimals: 0, defaultValue: 0 },
      { key: 'refraction', label: 'Refraction Depth', type: 'slider', min: 0, max: 1.5, step: 0.02, decimals: 2, defaultValue: 0.65 },
      { key: 'dispersion', label: 'Prism Dispersion', type: 'slider', min: 0, max: 1.5, step: 0.02, decimals: 2, defaultValue: 0.45 },
      { key: 'specular', label: 'Edge Highlight', type: 'slider', min: 0, max: 1, step: 0.02, decimals: 2, defaultValue: 0.35 },
      { key: 'speed', label: 'Wave Speed', type: 'slider', min: 0, max: 2, step: 0.05, decimals: 2, defaultValue: 0.35 },
    ],
  },
  {
    type: 'effect_kaleidoscope',
    label: 'Kaleidoscope',
    category: 'Effects',
    shortDesc: 'Radial mirror symmetry for hypnotic mandala & abstract visuals',
    params: [
      { key: 'blendMode', label: 'Blending Mode', type: 'select', options: BLEND_OPTIONS, defaultValue: 'normal' },
      { key: 'mix', label: 'Pass Mix', type: 'slider', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 1 },
      { key: 'segments', label: 'Segments', type: 'slider', min: 2, max: 24, step: 1, decimals: 0, defaultValue: 8 },
      { key: 'angle', label: 'Base Angle (°)', type: 'slider', min: 0, max: 360, step: 1, decimals: 0, defaultValue: 0 },
      { key: 'zoom', label: 'Zoom', type: 'slider', min: 0.4, max: 2.5, step: 0.02, decimals: 2, defaultValue: 1.0 },
      { key: 'spinSpeed', label: 'Spin Speed', type: 'slider', min: 0, max: 2, step: 0.05, decimals: 2, defaultValue: 0.25 },
      { key: 'wrapMode', label: 'Wrapping Mode', type: 'select', options: WRAP_OPTIONS, defaultValue: 'mirror' },
    ],
  },
  {
    type: 'effect_halftone',
    label: 'Halftone Dots',
    category: 'Effects',
    shortDesc: 'Crisp editorial print dot screen in duotone or monochrome',
    params: [
      { key: 'blendMode', label: 'Blending Mode', type: 'select', options: BLEND_OPTIONS, defaultValue: 'normal' },
      { key: 'mix', label: 'Pass Mix', type: 'slider', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 1 },
      { key: 'density', label: 'Dot Density', type: 'slider', min: 14, max: 140, step: 1, decimals: 0, defaultValue: 54 },
      { key: 'angle', label: 'Screen Angle (°)', type: 'slider', min: 0, max: 90, step: 1, decimals: 0, defaultValue: 22 },
      { key: 'contrast', label: 'Dot Contrast', type: 'slider', min: 0.3, max: 3, step: 0.05, decimals: 2, defaultValue: 1.2 },
      { key: 'preserveColor', label: 'Preserve Color', type: 'toggle', defaultValue: true },
      { key: 'inkColor', label: 'Ink Color', type: 'color', defaultValue: '#f4f4f5' },
      { key: 'bgColor', label: 'Paper Color', type: 'color', defaultValue: '#0f0f12' },
    ],
  },
  {
    type: 'effect_bloom',
    label: 'Glow / Bloom',
    category: 'Effects',
    shortDesc: 'Soft cinematic highlight bloom and luminous halo',
    params: [
      { key: 'mix', label: 'Pass Mix', type: 'slider', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 1 },
      { key: 'threshold', label: 'Threshold', type: 'slider', min: 0, max: 0.95, step: 0.01, decimals: 2, defaultValue: 0.42 },
      { key: 'intensity', label: 'Glow Strength', type: 'slider', min: 0, max: 2.5, step: 0.05, decimals: 2, defaultValue: 0.95 },
      { key: 'radius', label: 'Spread Radius', type: 'slider', min: 2, max: 36, step: 0.5, decimals: 1, defaultValue: 14 },
      { key: 'tint', label: 'Glow Tint', type: 'color', defaultValue: '#ffffff' },
    ],
  },
  {
    type: 'effect_vignette',
    label: 'Vignette',
    category: 'Effects',
    shortDesc: 'Studio lens darkening around frame edges',
    params: [
      { key: 'mix', label: 'Pass Mix', type: 'slider', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 1 },
      { key: 'amount', label: 'Darkness', type: 'slider', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 0.55 },
      { key: 'radius', label: 'Inner Radius', type: 'slider', min: 0.2, max: 1.2, step: 0.01, decimals: 2, defaultValue: 0.62 },
      { key: 'feather', label: 'Softness', type: 'slider', min: 0.1, max: 1.0, step: 0.01, decimals: 2, defaultValue: 0.48 },
      { key: 'color', label: 'Edge Color', type: 'color', defaultValue: '#000000' },
    ],
  },
  {
    type: 'effect_scanlines',
    label: 'CRT Scanlines',
    category: 'Effects',
    shortDesc: 'Analog raster scanlines with optional subtle barrel roll',
    params: [
      { key: 'blendMode', label: 'Blending Mode', type: 'select', options: BLEND_OPTIONS, defaultValue: 'multiply' },
      { key: 'mix', label: 'Pass Mix', type: 'slider', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 0.55 },
      { key: 'density', label: 'Line Density', type: 'slider', min: 40, max: 400, step: 2, decimals: 0, defaultValue: 160 },
      { key: 'strength', label: 'Contrast', type: 'slider', min: 0.1, max: 1, step: 0.02, decimals: 2, defaultValue: 0.65 },
      { key: 'rollSpeed', label: 'Scroll Speed', type: 'slider', min: 0, max: 3, step: 0.05, decimals: 2, defaultValue: 0.35 },
    ],
  },
  {
    type: 'effect_pixelate',
    label: 'Pixelate / Mosaic',
    category: 'Effects',
    shortDesc: 'Lo-fi pixel blocks or rounded LED mosaic grid',
    params: [
      { key: 'blendMode', label: 'Blending Mode', type: 'select', options: BLEND_OPTIONS, defaultValue: 'normal' },
      { key: 'mix', label: 'Pass Mix', type: 'slider', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 1 },
      { key: 'size', label: 'Block Size', type: 'slider', min: 2, max: 64, step: 1, decimals: 0, defaultValue: 12 },
      { key: 'roundness', label: 'Dot Roundness', type: 'slider', min: 0, max: 1, step: 0.02, decimals: 2, defaultValue: 0.0 },
      { key: 'gap', label: 'Grid Gap', type: 'slider', min: 0, max: 0.4, step: 0.01, decimals: 2, defaultValue: 0.08 },
    ],
  },

  {
    type: 'fill_text',
    label: 'FILL: Live Text Layer',
    category: 'Fill',
    shortDesc: 'Editable headline & subtext composited directly inside the shader stack',
    params: [
      { key: 'blendMode', label: 'Blend Mode', type: 'select', options: BLEND_OPTIONS, defaultValue: 'normal' },
      { key: 'mix', label: 'Pass Mix', type: 'slider', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 1 },
      { key: 'text', label: 'Headline', type: 'text', placeholder: 'TYPE HEADLINE', defaultValue: 'MCUSTOCK' },
      { key: 'subtext', label: 'Subtitle', type: 'text', placeholder: 'Optional subtext', defaultValue: 'BACKGROUND GENERATOR' },
      {
        key: 'fontFamily',
        label: 'Font Style',
        type: 'select',
        options: [
          { value: 'Outfit', label: 'Display (Outfit)' },
          { value: 'DM Sans', label: 'Clean Sans (DM Sans)' },
          { value: 'JetBrains Mono', label: 'Mono (JetBrains)' },
          { value: 'Georgia', label: 'Editorial Serif' },
        ],
        defaultValue: 'Outfit',
      },
      {
        key: 'align',
        label: 'Alignment',
        type: 'select',
        options: [
          { value: 'center', label: 'Center' },
          { value: 'left', label: 'Left' },
          { value: 'right', label: 'Right' },
        ],
        defaultValue: 'center',
      },
      { key: 'color', label: 'Text Color', type: 'color', defaultValue: '#ffffff' },
      { key: 'size', label: 'Font Size', type: 'slider', min: 28, max: 240, step: 1, decimals: 0, defaultValue: 132 },
      { key: 'tracking', label: 'Letter Spacing', type: 'slider', min: -8, max: 40, step: 1, decimals: 0, defaultValue: 6 },
      { key: 'offsetY', label: 'Vertical Pos (%)', type: 'slider', min: -40, max: 40, step: 0.5, decimals: 1, defaultValue: 0 },
      { key: 'uppercase', label: 'Uppercase', type: 'toggle', defaultValue: true },
    ],
  },

  {
    type: 'effect_film_grain',
    label: 'FX: 35mm Grain & Halation',
    category: 'Effects',
    shortDesc: 'Organic cinema silver grain, warm optical halation glow, and lifted blacks',
    params: [
      { key: 'mix', label: 'Pass Mix', type: 'slider', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 0.9 },
      { key: 'grain', label: 'Grain Amount', type: 'slider', min: 0, max: 0.45, step: 0.01, decimals: 2, defaultValue: 0.14 },
      { key: 'grainSize', label: 'Grain Scale', type: 'slider', min: 0.8, max: 3.5, step: 0.1, decimals: 1, defaultValue: 1.4 },
      { key: 'halation', label: 'Halation Glow', type: 'slider', min: 0, max: 1.5, step: 0.02, decimals: 2, defaultValue: 0.55 },
      { key: 'halationColor', label: 'Halation Tint', type: 'color', defaultValue: '#ff5d3a' },
      { key: 'fade', label: 'Film Fade (Lift)', type: 'slider', min: 0, max: 0.25, step: 0.01, decimals: 2, defaultValue: 0.04 },
    ],
  },

  {
    type: 'effect_dispersion',
    label: 'FX: Glass Dispersion',
    category: 'Effects',
    shortDesc: 'Multi-sample prismatic RGB refraction split across the frame',
    params: [
      { key: 'mix', label: 'Pass Mix', type: 'slider', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 1 },
      { key: 'strength', label: 'Prism Split', type: 'slider', min: 0, max: 40, step: 0.5, decimals: 1, defaultValue: 14 },
      { key: 'angle', label: 'Refraction Angle', type: 'slider', min: 0, max: 360, step: 1, decimals: 0, defaultValue: 35 },
      { key: 'radial', label: 'Radial Weight', type: 'slider', min: 0, max: 1, step: 0.02, decimals: 2, defaultValue: 0.72 },
      { key: 'shimmer', label: 'Motion Shimmer', type: 'slider', min: 0, max: 1.5, step: 0.02, decimals: 2, defaultValue: 0.45 },
    ],
  },

  {
    type: 'effect_caustics',
    label: 'FX: Liquid Caustics',
    category: 'Effects',
    shortDesc: 'Animated underwater light-refraction mesh blended over any scene',
    params: [
      { key: 'blendMode', label: 'Blend Mode', type: 'select', options: BLEND_OPTIONS, defaultValue: 'screen' },
      { key: 'mix', label: 'Pass Mix', type: 'slider', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 0.65 },
      { key: 'scale', label: 'Mesh Scale', type: 'slider', min: 2, max: 16, step: 0.2, decimals: 1, defaultValue: 6.2 },
      { key: 'sharpness', label: 'Focus Sharpness', type: 'slider', min: 1.5, max: 8, step: 0.1, decimals: 1, defaultValue: 4.2 },
      { key: 'speed', label: 'Flow Speed', type: 'slider', min: 0, max: 3, step: 0.05, decimals: 2, defaultValue: 1.0 },
      { key: 'tint', label: 'Light Tint', type: 'color', defaultValue: '#e0f2fe' },
    ],
  },

  // MASK
  {
    type: 'mask_media',
    label: 'MASK: Media File',
    category: 'Mask',
    shortDesc: 'Cut or blend canvas through uploaded or built-in luminance masks',
    params: [
      { key: 'mediaId', label: 'Mask Media', type: 'media', defaultValue: 'proc_orbs' },
      { key: 'invert', label: 'Invert Mask', type: 'toggle', defaultValue: false },
      { key: 'threshold', label: 'Threshold', type: 'slider', min: 0, max: 1, step: 0.01, decimals: 2, defaultValue: 0.35 },
      { key: 'feather', label: 'Edge Feather', type: 'slider', min: 0.01, max: 0.8, step: 0.01, decimals: 2, defaultValue: 0.25 },
      { key: 'scale', label: 'Mask Scale (%)', type: 'slider', min: 20, max: 300, step: 1, decimals: 0, defaultValue: 100 },
      { key: 'offsetX', label: 'Offset X (%)', type: 'slider', min: -100, max: 100, step: 0.5, decimals: 2, defaultValue: 0 },
      { key: 'offsetY', label: 'Offset Y (%)', type: 'slider', min: -100, max: 100, step: 0.5, decimals: 2, defaultValue: 0 },
    ],
  },
];

export const MODULE_DEF_MAP: Record<ModuleType, ModuleDefinition> = MODULE_DEFINITIONS.reduce(
  (acc, def) => {
    acc[def.type] = def;
    return acc;
  },
  {} as Record<ModuleType, ModuleDefinition>
);

export const MODULE_CATEGORIES = ['Fill', 'Displace', 'Blur', 'Color', 'Effects', 'Mask'] as const;

let moduleIdCounter = 1;
export function createStackModuleId(): string {
  return `mod_${Date.now().toString(36)}_${(moduleIdCounter++).toString(36)}`;
}

export function getDefaultParams(type: ModuleType): Record<string, unknown> {
  const def = MODULE_DEF_MAP[type];
  const params: Record<string, unknown> = {};
  for (const p of def.params) {
    if (Array.isArray(p.defaultValue)) {
      params[p.key] = p.defaultValue.map((item) =>
        typeof item === 'object' && item !== null ? { ...item } : item
      );
    } else {
      params[p.key] = p.defaultValue;
    }
  }
  return params;
}

export function instantiateModule(type: ModuleType, overrides?: Record<string, unknown>): StackModule {
  return {
    id: createStackModuleId(),
    type,
    enabled: true,
    params: {
      ...getDefaultParams(type),
      ...(overrides ? deepClone(overrides) : {}),
    },
  };
}

export function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}
