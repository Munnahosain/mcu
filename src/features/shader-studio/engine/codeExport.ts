import { GradientStop, StackModule } from '../types/shader';
import { SHADER_SOURCES } from './shaders';

/**
 * Generates a clean CSS background approximation from the active shader stack
 * for quick embedding into websites or prototypes.
 */
export function generateCssSnippet(stack: StackModule[]): string {
  const gradMod = stack.find((m) => m.enabled && (m.type === 'fill_gradient' || m.type === 'color_gradient_map'));
  if (!gradMod) {
    const colorMod = stack.find((m) => m.enabled && m.type === 'fill_color');
    const hex = String(colorMod?.params?.color || '#0e0e0f');
    return `.mcustock-bg {\n  background-color: ${hex};\n}`;
  }
  const stopsRaw = (Array.isArray(gradMod.params.stops) ? gradMod.params.stops : [
    { color: '#09090b', position: 0 },
    { color: '#6366f1', position: 50 },
    { color: '#f4f4f5', position: 100 },
  ]) as GradientStop[];
  const sorted = [...stopsRaw].sort((a, b) => a.position - b.position);
  const stopStr = sorted.map((s) => `${s.color} ${Math.round(s.position)}%`).join(', ');
  const angle = Math.round(Number(gradMod.params.angle ?? 135));
  const mode = String(gradMod.params.gradientMode || 'linear');

  if (mode === 'radial') {
    return `.mcustock-bg {\n  background: radial-gradient(circle at 50% 50%, ${stopStr});\n}`;
  }
  if (mode === 'conic') {
    return `.mcustock-bg {\n  background: conic-gradient(from ${angle}deg at 50% 50%, ${stopStr});\n}`;
  }
  return `.mcustock-bg {\n  background: linear-gradient(${angle}deg, ${stopStr});\n}`;
}

/**
 * Generates a compact portable GLSL bundle listing the active shader passes in order.
 */
export function generateGlslBundle(stack: StackModule[]): string {
  const active = stack.filter((m) => m.enabled);
  const header = `// MCUSTOCK AI WebGL2 Shader Stack (${active.length} active passes)\n// Generated ${new Date().toISOString().slice(0, 10)}\n\n`;
  return (
    header +
    active
      .map((m, idx) => {
        const src = SHADER_SOURCES[m.type] || '';
        return `/* === Pass ${idx + 1}: ${m.type} ===\nParams: ${JSON.stringify(m.params)}\n*/\n${src}`;
      })
      .join('\n\n')
  );
}

/**
 * Encodes a shader stack into a URL-safe hash string for sharing.
 */
export function encodeStackToHash(stack: StackModule[]): string {
  try {
    const payload = stack.map(({ type, enabled, locked, params }) => ({ type, enabled, locked, params }));
    const json = JSON.stringify(payload);
    const bytes = new TextEncoder().encode(json);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  } catch {
    return '';
  }
}

/**
 * Decodes a shared URL hash back into StackModule[] if valid.
 */
export function decodeStackFromHash(hashValue: string): Omit<StackModule, 'id'>[] | null {
  try {
    const clean = hashValue.replace(/^#s=/, '').replace(/-/g, '+').replace(/_/g, '/');
    if (!clean) return null;
    const padded = clean + '='.repeat((4 - (clean.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    if (!Array.isArray(parsed)) return null;
    return parsed.filter((m) => m && typeof m.type === 'string' && typeof m.params === 'object');
  } catch {
    return null;
  }
}
