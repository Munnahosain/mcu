/**
 * Map Studio runs inside the site's iframe. The site takes one credit per new item
 * before a download; this asks it to and waits for the answer.
 */
export function itemId(...parts: unknown[]): string {
  const text = parts.map((part) => (typeof part === 'string' ? part : JSON.stringify(part) ?? '')).join('\u0001');
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 0x01000193);
    b = Math.imul(b ^ code, 0x5bd1e995);
  }
  return `${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}-${text.length.toString(36)}`;
}

export function payForDownload(items: string[]): Promise<boolean> {
  if (window.parent === window) {
    if (import.meta.env.DEV) return Promise.resolve(true);
    window.alert('Open Map Studio from your dashboard to download.');
    return Promise.resolve(false);
  }
  const requestId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return new Promise((resolve) => {
    const done = (ok: boolean) => {
      window.clearTimeout(timer);
      window.removeEventListener('message', onMessage);
      resolve(ok);
    };
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window.parent) return;
      if (event.data?.type !== 'mcustock:charge-result' || event.data.requestId !== requestId) return;
      done(event.data.ok === true);
    };
    const timer = window.setTimeout(() => {
      window.alert('Could not check your credits. Please reload the page and try again.');
      done(false);
    }, 30_000);
    window.addEventListener('message', onMessage);
    window.parent.postMessage({ type: 'mcustock:charge', requestId, items }, '*');
  });
}
