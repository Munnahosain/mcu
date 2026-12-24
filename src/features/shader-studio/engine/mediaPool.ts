import { MediaAsset } from '../types/shader';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function buildSwissPosterCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(1280, 720);
  // Crisp off-black slate field with subtle architectural framing
  ctx.fillStyle = '#09090b';
  ctx.fillRect(0, 0, c.width, c.height);

  // Subtle geometric arc emblem on right
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(980, 360, 290, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(980, 360, 210, 0, Math.PI * 2);
  ctx.stroke();

  // Solid quarter wedge for bold silhouette contrast
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(980, 360);
  ctx.arc(980, 360, 170, -Math.PI * 0.65, Math.PI * 0.25);
  ctx.closePath();
  ctx.fill();

  // Fine technical crosshairs & divider rules
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(64, 96);
  ctx.lineTo(1216, 96);
  ctx.moveTo(64, 624);
  ctx.lineTo(1216, 624);
  ctx.stroke();

  // Asymmetric left-aligned editorial typography
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '800 176px "Outfit", system-ui, sans-serif';
  ctx.fillText('FORM', 68, 330);
  ctx.font = '300 176px "Outfit", system-ui, sans-serif';
  ctx.fillText('01', 68, 495);

  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.font = '500 26px "JetBrains Mono", monospace';
  ctx.fillText('OPTICAL SHADER LAB', 76, 566);
  ctx.restore();
  return c;
}

function buildGlassTorusCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(1024, 1024);
  ctx.fillStyle = '#070709';
  ctx.fillRect(0, 0, 1024, 1024);

  const cx = 512;
  const cy = 512;

  // Sculpted concentric torus rings with specular falloff
  const img = ctx.createImageData(1024, 1024);
  const d = img.data;
  const R = 275; // major radius
  const r = 135; // tube radius
  for (let y = 0; y < 1024; y++) {
    for (let x = 0; x < 1024; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const td = Math.abs(dist - R);
      const idx = (y * 1024 + x) * 4;
      if (td <= r) {
        const z = Math.sqrt(Math.max(0, 1 - (td / r) * (td / r)));
        const angle = Math.atan2(dy, dx);
        const nx = (dist - R) / r * Math.cos(angle);
        const ny = (dist - R) / r * Math.sin(angle);
        const spec = Math.max(0, nx * -0.5 + ny * -0.6 + z * 0.62);
        const rim = Math.pow(1 - z, 2.2) * 0.55;
        const val = Math.min(255, Math.round((Math.pow(spec, 1.4) * 0.92 + rim) * 255));
        d[idx] = val;
        d[idx + 1] = val;
        d[idx + 2] = Math.min(255, val + 8);
      } else {
        // Subtle outer halo falloff
        const glow = Math.exp(-Math.max(0, td - r) * 0.018) * 32;
        d[idx] = glow;
        d[idx + 1] = glow;
        d[idx + 2] = glow + 4;
      }
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function buildRadialRippleCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(1024, 1024);
  const img = ctx.createImageData(1024, 1024);
  const d = img.data;
  for (let y = 0; y < 1024; y++) {
    for (let x = 0; x < 1024; x++) {
      const u = x / 1024;
      const v = y / 1024;
      const d1 = Math.hypot(u - 0.34, v - 0.42);
      const d2 = Math.hypot(u - 0.68, v - 0.6);
      const wave = 0.5 + 0.5 * Math.sin((d1 * 56 - d2 * 34) + Math.sin(d2 * 18) * 1.4);
      const crisp = Math.pow(wave, 1.65);
      const val = Math.round(14 + crisp * 238);
      const idx = (y * 1024 + x) * 4;
      d[idx] = val;
      d[idx + 1] = val;
      d[idx + 2] = Math.min(255, val + 6);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function buildSilkFoldCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(768, 768);
  const img = ctx.createImageData(768, 768);
  const d = img.data;
  for (let y = 0; y < 768; y++) {
    for (let x = 0; x < 768; x++) {
      const u = (x / 768) * 2 - 1;
      const v = (y / 768) * 2 - 1;
      const fold1 = Math.sin(u * 2.4 + Math.cos(v * 2.1 + u * 1.2) * 1.8);
      const fold2 = Math.cos(v * 3.1 - Math.sin(u * 2.7) * 1.3);
      const sheen = Math.pow(0.5 + 0.5 * (fold1 * 0.65 + fold2 * 0.35), 1.4);
      // Cohesive twilight-cobalt to warm pearl metallic silk palette
      const idx = (y * 768 + x) * 4;
      d[idx] = Math.round(24 + sheen * 208 + Math.max(0, fold1) * 28);
      d[idx + 1] = Math.round(28 + sheen * 165 + Math.max(0, fold2) * 22);
      d[idx + 2] = Math.round(58 + sheen * 188 - Math.max(0, fold1) * 18);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function buildHaloSpotlightCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(768, 768);
  ctx.fillStyle = '#09090b';
  ctx.fillRect(0, 0, 768, 768);
  const g1 = ctx.createRadialGradient(290, 260, 24, 384, 384, 460);
  g1.addColorStop(0, '#ffffff');
  g1.addColorStop(0.28, '#cbd5e1');
  g1.addColorStop(0.62, '#334155');
  g1.addColorStop(1, '#050507');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, 768, 768);

  // Subtle concentric ring accent for depth
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(384, 384, 240, 0, Math.PI * 2);
  ctx.stroke();
  return c;
}

function buildMicroGridCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(768, 768);
  ctx.fillStyle = '#141417';
  ctx.fillRect(0, 0, 768, 768);

  // Crisp Swiss dot & crosshair blueprint pattern
  const step = 48;
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1.5;
  for (let y = 0; y <= 768; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(768, y);
    ctx.stroke();
  }
  for (let x = 0; x <= 768; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 768);
    ctx.stroke();
  }

  // Alternating luminous dots at intersections
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  for (let y = step / 2; y < 768; y += step) {
    for (let x = step / 2; x < 768; x += step) {
      const dist = Math.hypot(x - 384, y - 384) / 540;
      const r = Math.max(2, (1 - dist * 0.72) * 14);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return c;
}

function buildVoronoiCausticsCanvas(): HTMLCanvasElement {
  const size = 512;
  const [c, ctx] = makeCanvas(size, size);
  // Deterministic seed points for crisp organic cell network
  const pts: [number, number][] = [];
  for (let i = 0; i < 28; i++) {
    const a = i * 2.3999632;
    const rad = Math.sqrt((i + 0.5) / 28) * 0.46;
    pts.push([0.5 + Math.cos(a) * rad, 0.5 + Math.sin(a) * rad]);
  }
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      let d1 = 9;
      let d2 = 9;
      for (let i = 0; i < pts.length; i++) {
        const dd = Math.hypot(u - pts[i][0], v - pts[i][1]);
        if (dd < d1) {
          d2 = d1;
          d1 = dd;
        } else if (dd < d2) {
          d2 = dd;
        }
      }
      const edge = Math.max(0, 1 - (d2 - d1) * 26);
      const val = Math.round(Math.pow(edge, 1.3) * 245 + 10);
      const idx = (y * size + x) * 4;
      d[idx] = val;
      d[idx + 1] = Math.min(255, val + 4);
      d[idx + 2] = Math.min(255, Math.round(val * 1.04));
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function buildFlutedRibsCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(768, 768);
  const img = ctx.createImageData(768, 768);
  const d = img.data;
  for (let y = 0; y < 768; y++) {
    for (let x = 0; x < 768; x++) {
      const proj = (x * 0.78 + y * 0.62) / 36;
      const frac = proj - Math.floor(proj);
      // Beveled architectural louver shading
      const rib = Math.pow(Math.sin(frac * Math.PI), 0.55);
      const specular = Math.pow(Math.max(0, Math.cos((frac - 0.25) * Math.PI * 2)), 8) * 0.45;
      const val = Math.min(255, Math.round((rib * 0.72 + specular + 0.06) * 255));
      const idx = (y * 768 + x) * 4;
      d[idx] = val;
      d[idx + 1] = val;
      d[idx + 2] = Math.min(255, val + 6);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

export function createBuiltinMediaPool(): MediaAsset[] {
  const entries: { id: string; name: string; build: () => HTMLCanvasElement }[] = [
    { id: 'proc_typography', name: 'Swiss Poster: FORM 01', build: buildSwissPosterCanvas },
    { id: 'proc_orbs', name: 'Glass Torus Ring', build: buildGlassTorusCanvas },
    { id: 'proc_waves', name: 'Radial Ripples', build: buildRadialRippleCanvas },
    { id: 'proc_prism', name: 'Iridescent Silk Fold', build: buildSilkFoldCanvas },
    { id: 'proc_grad', name: 'Halo Spotlight', build: buildHaloSpotlightCanvas },
    { id: 'proc_white', name: 'Swiss Dot Grid', build: buildMicroGridCanvas },
    { id: 'proc_caustics', name: 'Cellular Caustics', build: buildVoronoiCausticsCanvas },
    { id: 'proc_ribs', name: 'Diagonal Louver Ribs', build: buildFlutedRibsCanvas },
  ];

  return entries.map((e) => {
    const canvas = e.build();
    return {
      id: e.id,
      name: e.name,
      kind: 'procedural',
      thumbnailUrl: canvas.toDataURL('image/jpeg', 0.8),
      width: canvas.width,
      height: canvas.height,
      element: canvas,
    };
  });
}

export function loadUserMediaFile(file: File): Promise<MediaAsset> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const id = `user_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

    if (file.type.startsWith('video/')) {
      const video = document.createElement('video');
      video.src = url;
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.crossOrigin = 'anonymous';
      video.onloadeddata = () => {
        video.play().catch(() => {});
        const [thumbCanvas, tctx] = makeCanvas(160, 160);
        const aspect = video.videoWidth / Math.max(1, video.videoHeight);
        let sw = video.videoWidth, sh = video.videoHeight, sx = 0, sy = 0;
        if (aspect > 1) { sw = video.videoHeight; sx = (video.videoWidth - sw) / 2; }
        else { sh = video.videoWidth; sy = (video.videoHeight - sh) / 2; }
        tctx.drawImage(video, sx, sy, sw, sh, 0, 0, 160, 160);
        resolve({
          id,
          name: file.name,
          kind: 'video',
          thumbnailUrl: thumbCanvas.toDataURL('image/jpeg', 0.8),
          sourceUrl: url,
          width: video.videoWidth || 1280,
          height: video.videoHeight || 720,
          element: video,
        });
      };
      video.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error(`Could not load video "${file.name}".`));
      };
      return;
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const [thumbCanvas, tctx] = makeCanvas(160, 160);
      const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
      let sw = img.naturalWidth, sh = img.naturalHeight, sx = 0, sy = 0;
      if (aspect > 1) { sw = img.naturalHeight; sx = (img.naturalWidth - sw) / 2; }
      else { sh = img.naturalWidth; sy = (img.naturalHeight - sh) / 2; }
      tctx.drawImage(img, sx, sy, sw, sh, 0, 0, 160, 160);
      resolve({
        id,
        name: file.name,
        kind: 'image',
        thumbnailUrl: thumbCanvas.toDataURL('image/jpeg', 0.82),
        sourceUrl: url,
        width: img.naturalWidth,
        height: img.naturalHeight,
        element: img,
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Could not load image "${file.name}".`));
    };
    img.src = url;
  });
}
