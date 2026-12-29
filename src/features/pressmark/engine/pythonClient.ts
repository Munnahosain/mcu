/**
 * Optional companion local Python service client (http://127.0.0.1:8000).
 * Never called automatically on page boot — strictly opt-in when the user checks or enables it.
 */

export interface PythonServiceHealth {
  online: boolean;
  version?: string;
  opencv?: boolean;
  rembg?: boolean;
  vtracer?: boolean;
  message?: string;
}

export const DEFAULT_PYTHON_URL = 'http://127.0.0.1:8000';

export async function checkPythonService(baseUrl = DEFAULT_PYTHON_URL): Promise<PythonServiceHealth> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 1800);

  try {
    const res = await fetch(`${baseUrl.replace(/\/$/, '')}/health`, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!res.ok) {
      return { online: false, message: `HTTP ${res.status}` };
    }
    const data = await res.json();
    return {
      online: true,
      version: typeof data.version === 'string' ? data.version : '1.0',
      opencv: Boolean(data.opencv),
      rembg: Boolean(data.rembg),
      vtracer: Boolean(data.vtracer),
      message: 'Connected locally',
    };
  } catch {
    return {
      online: false,
      message: 'Not running on localhost:8000 (using built-in browser engine).',
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function requestPythonBackgroundMask(
  file: Blob,
  method: 'grabcut' | 'rembg',
  baseUrl = DEFAULT_PYTHON_URL
): Promise<Blob> {
  const form = new FormData();
  form.append('file', file, 'input.png');
  form.append('method', method);

  const res = await fetch(`${baseUrl.replace(/\/$/, '')}/remove-background`, {
    method: 'POST',
    body: form,
  });
  if (!res.ok) {
    throw new Error(`Local Python service returned HTTP ${res.status}`);
  }
  return res.blob();
}
