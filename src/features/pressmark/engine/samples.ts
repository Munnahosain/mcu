/**
 * Procedural high-craft transparent PNG generators for testing the real sticker pipeline
 * before uploading custom files. Pure Canvas 2D deterministic vector drawing — zero AI assets.
 */

export interface SampleSpec {
  id: string;
  name: string;
  description: string;
}

export const SAMPLE_SPECS: SampleSpec[] = [
  {
    id: 'botanical-sprig',
    name: 'Botanical Fern.png',
    description: 'Layered forest leaves and golden berries',
  },
  {
    id: 'alpine-compass',
    name: 'Alpine Crest.png',
    description: 'Sunlit mountain peak and pine ridge',
  },
  {
    id: 'espresso-cup',
    name: 'Pour-Over Cup.png',
    description: 'Classic ceramic mug with warm crema steam',
  },
];

function drawBotanicalSprig(ctx: CanvasRenderingContext2D, s: number): void {
  ctx.save();
  ctx.translate(s * 0.5, s * 0.5);

  // Subtle curved stem
  ctx.strokeStyle = '#384B32';
  ctx.lineWidth = s * 0.022;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-s * 0.08, s * 0.36);
  ctx.bezierCurveTo(-s * 0.14, s * 0.06, s * 0.04, -s * 0.14, s * 0.1, -s * 0.34);
  ctx.stroke();

  // Helper to draw shaded leaf
  const drawLeaf = (
    x: number,
    y: number,
    angle: number,
    len: number,
    wid: number,
    light: string,
    dark: string
  ) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    const grad = ctx.createLinearGradient(0, 0, len, 0);
    grad.addColorStop(0, dark);
    grad.addColorStop(0.6, light);
    grad.addColorStop(1, dark);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.42, -wid, len, 0);
    ctx.quadraticCurveTo(len * 0.42, wid, 0, 0);
    ctx.closePath();
    ctx.fill();

    // Central vein
    ctx.strokeStyle = 'rgba(235, 232, 200, 0.45)';
    ctx.lineWidth = Math.max(1.5, s * 0.004);
    ctx.beginPath();
    ctx.moveTo(len * 0.08, 0);
    ctx.lineTo(len * 0.86, 0);
    ctx.stroke();

    // Shadow outline
    ctx.strokeStyle = 'rgba(30, 40, 26, 0.45)';
    ctx.lineWidth = Math.max(2, s * 0.006);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.42, -wid, len, 0);
    ctx.quadraticCurveTo(len * 0.42, wid, 0, 0);
    ctx.stroke();
    ctx.restore();
  };

  drawLeaf(-s * 0.09, s * 0.18, -2.55, s * 0.25, s * 0.095, '#6C8F5D', '#3D5B39');
  drawLeaf(-s * 0.07, s * 0.16, -0.35, s * 0.24, s * 0.09, '#7EA067', '#42613D');
  drawLeaf(-s * 0.07, s * 0.01, -2.35, s * 0.27, s * 0.105, '#7EA067', '#3E5E39');
  drawLeaf(-s * 0.02, -s * 0.02, -0.52, s * 0.26, s * 0.095, '#8EB075', '#4B6B44');
  drawLeaf(s * 0.01, -s * 0.16, -2.18, s * 0.21, s * 0.085, '#8DA86E', '#48633E');
  drawLeaf(s * 0.04, -s * 0.18, -0.68, s * 0.21, s * 0.08, '#97B77D', '#507249');
  drawLeaf(s * 0.09, -s * 0.31, -1.28, s * 0.18, s * 0.068, '#A5C18A', '#56774E');

  // Ochre & terracotta berries
  const berries = [
    { x: -s * 0.15, y: s * 0.05, r: s * 0.042, c1: '#E5B064', c2: '#A85D32' },
    { x: s * 0.13, y: s * 0.08, r: s * 0.046, c1: '#DC9A56', c2: '#944329' },
    { x: s * 0.07, y: -s * 0.09, r: s * 0.038, c1: '#ECBE75', c2: '#B5693A' },
    { x: -s * 0.01, y: s * 0.24, r: s * 0.036, c1: '#DF9B57', c2: '#8E412A' },
  ];
  for (const b of berries) {
    const g = ctx.createRadialGradient(b.x - b.r * 0.3, b.y - b.r * 0.3, b.r * 0.1, b.x, b.y, b.r);
    g.addColorStop(0, b.c1);
    g.addColorStop(1, b.c2);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(42, 26, 18, 0.45)';
    ctx.lineWidth = s * 0.006;
    ctx.stroke();

    // Small highlight dot
    ctx.fillStyle = 'rgba(255, 245, 224, 0.72)';
    ctx.beginPath();
    ctx.arc(b.x - b.r * 0.3, b.y - b.r * 0.3, b.r * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawAlpineCompass(ctx: CanvasRenderingContext2D, s: number): void {
  ctx.save();
  ctx.translate(s * 0.5, s * 0.5);

  const r = s * 0.36;

  // Main disc sky background
  const sky = ctx.createLinearGradient(0, -r, 0, r * 0.4);
  sky.addColorStop(0, '#3C5B6E');
  sky.addColorStop(0.55, '#C88D55');
  sky.addColorStop(1, '#E8C68E');

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = sky;
  ctx.fill();

  ctx.save();
  ctx.clip();

  // Warm sun disc
  const sun = ctx.createRadialGradient(0, -r * 0.18, r * 0.05, 0, -r * 0.18, r * 0.34);
  sun.addColorStop(0, '#FBF0D1');
  sun.addColorStop(0.7, '#E8B15E');
  sun.addColorStop(1, 'rgba(218, 128, 62, 0.1)');
  ctx.fillStyle = sun;
  ctx.beginPath();
  ctx.arc(0, -r * 0.18, r * 0.34, 0, Math.PI * 2);
  ctx.fill();

  // Distant ridge
  ctx.fillStyle = '#6A5B5A';
  ctx.beginPath();
  ctx.moveTo(-r, r * 0.3);
  ctx.lineTo(-r * 0.5, -r * 0.14);
  ctx.lineTo(-r * 0.15, r * 0.1);
  ctx.lineTo(r * 0.35, -r * 0.25);
  ctx.lineTo(r, r * 0.28);
  ctx.lineTo(r, r);
  ctx.lineTo(-r, r);
  ctx.closePath();
  ctx.fill();

  // Hero mountain left lit face
  ctx.fillStyle = '#B87852';
  ctx.beginPath();
  ctx.moveTo(-r * 0.9, r * 0.42);
  ctx.lineTo(-r * 0.04, -r * 0.48);
  ctx.lineTo(-r * 0.12, r * 0.42);
  ctx.closePath();
  ctx.fill();

  // Hero mountain right shadow face
  ctx.fillStyle = '#3B3438';
  ctx.beginPath();
  ctx.moveTo(-r * 0.04, -r * 0.48);
  ctx.lineTo(r * 0.85, r * 0.42);
  ctx.lineTo(-r * 0.12, r * 0.42);
  ctx.closePath();
  ctx.fill();

  // Snow cap
  ctx.fillStyle = '#F3E9D2';
  ctx.beginPath();
  ctx.moveTo(-r * 0.04, -r * 0.48);
  ctx.lineTo(-r * 0.22, -r * 0.22);
  ctx.lineTo(-r * 0.1, -r * 0.18);
  ctx.lineTo(-r * 0.05, -r * 0.26);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#C9BBA3';
  ctx.beginPath();
  ctx.moveTo(-r * 0.04, -r * 0.48);
  ctx.lineTo(r * 0.16, -r * 0.2);
  ctx.lineTo(r * 0.04, -r * 0.24);
  ctx.lineTo(-r * 0.05, -r * 0.26);
  ctx.closePath();
  ctx.fill();

  // Pine treeline foreground
  ctx.fillStyle = '#2A3A2F';
  ctx.beginPath();
  ctx.moveTo(-r, r);
  ctx.lineTo(-r, r * 0.36);
  for (let i = -8; i <= 8; i++) {
    const px = (i / 8) * r;
    const h = i % 2 === 0 ? r * 0.18 : r * 0.3;
    ctx.lineTo(px, r * 0.46 - h * 0.5);
    ctx.lineTo(px + r * 0.06, r * 0.46);
  }
  ctx.lineTo(r, r);
  ctx.closePath();
  ctx.fill();

  // Reflection lake strip
  ctx.fillStyle = '#314957';
  ctx.fillRect(-r, r * 0.48, r * 2, r * 0.6);

  // Subtle horizontal ripples
  ctx.strokeStyle = 'rgba(232, 198, 142, 0.5)';
  ctx.lineWidth = Math.max(2, s * 0.008);
  for (let i = 0; i < 4; i++) {
    const ry = r * (0.58 + i * 0.085);
    const hw = r * (0.5 - i * 0.08);
    ctx.beginPath();
    ctx.moveTo(-hw, ry);
    ctx.lineTo(hw, ry);
    ctx.stroke();
  }

  ctx.restore();

  // Outer brass ring
  ctx.strokeStyle = '#2B241D';
  ctx.lineWidth = s * 0.022;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#E8D6B5';
  ctx.lineWidth = s * 0.008;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.93, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

function drawEspressoCup(ctx: CanvasRenderingContext2D, s: number): void {
  ctx.save();
  ctx.translate(s * 0.5, s * 0.54);

  // Saucer shadow & body
  const saucerGrad = ctx.createLinearGradient(-s * 0.34, 0, s * 0.34, s * 0.2);
  saucerGrad.addColorStop(0, '#E9DFCB');
  saucerGrad.addColorStop(0.55, '#CFC0A5');
  saucerGrad.addColorStop(1, '#9E8C72');
  ctx.fillStyle = saucerGrad;
  ctx.beginPath();
  ctx.ellipse(0, s * 0.16, s * 0.34, s * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#332820';
  ctx.lineWidth = s * 0.012;
  ctx.stroke();

  // Handle
  ctx.strokeStyle = '#B85A3A';
  ctx.lineWidth = s * 0.055;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(s * 0.2, -s * 0.04, s * 0.12, -Math.PI * 0.42, Math.PI * 0.42);
  ctx.stroke();
  ctx.strokeStyle = '#332820';
  ctx.lineWidth = s * 0.011;
  ctx.beginPath();
  ctx.arc(s * 0.2, -s * 0.04, s * 0.145, -Math.PI * 0.42, Math.PI * 0.42);
  ctx.stroke();

  // Cup body
  const cupGrad = ctx.createLinearGradient(-s * 0.22, -s * 0.15, s * 0.22, s * 0.15);
  cupGrad.addColorStop(0, '#D47652');
  cupGrad.addColorStop(0.45, '#B85A3A');
  cupGrad.addColorStop(1, '#6E321F');
  ctx.fillStyle = cupGrad;
  ctx.beginPath();
  ctx.moveTo(-s * 0.22, -s * 0.18);
  ctx.bezierCurveTo(-s * 0.22, s * 0.18, s * 0.22, s * 0.18, s * 0.22, -s * 0.18);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#2B1F18';
  ctx.lineWidth = s * 0.012;
  ctx.stroke();

  // Cup cream band
  ctx.fillStyle = '#EFE3CA';
  ctx.beginPath();
  ctx.moveTo(-s * 0.2, -s * 0.05);
  ctx.quadraticCurveTo(0, s * 0.01, s * 0.2, -s * 0.05);
  ctx.lineTo(s * 0.19, s * 0.015);
  ctx.quadraticCurveTo(0, s * 0.07, -s * 0.19, s * 0.015);
  ctx.closePath();
  ctx.fill();

  // Rim & coffee surface
  ctx.fillStyle = '#EFE6D2';
  ctx.beginPath();
  ctx.ellipse(0, -s * 0.18, s * 0.22, s * 0.068, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2B1F18';
  ctx.lineWidth = s * 0.011;
  ctx.stroke();

  const coffee = ctx.createRadialGradient(-s * 0.04, -s * 0.19, s * 0.02, 0, -s * 0.18, s * 0.18);
  coffee.addColorStop(0, '#A66F43');
  coffee.addColorStop(0.55, '#59331B');
  coffee.addColorStop(1, '#2D190E');
  ctx.fillStyle = coffee;
  ctx.beginPath();
  ctx.ellipse(0, -s * 0.18, s * 0.175, s * 0.048, 0, 0, Math.PI * 2);
  ctx.fill();

  // Warm steam curls
  ctx.lineCap = 'round';
  const steamX = [-s * 0.09, 0, s * 0.09];
  for (let i = 0; i < steamX.length; i++) {
    const sx = steamX[i];
    const h = i === 1 ? s * 0.22 : s * 0.16;
    ctx.strokeStyle = i === 1 ? 'rgba(220, 200, 172, 0.9)' : 'rgba(204, 182, 152, 0.8)';
    ctx.lineWidth = s * 0.022;
    ctx.beginPath();
    ctx.moveTo(sx, -s * 0.26);
    ctx.bezierCurveTo(
      sx - s * 0.04,
      -s * 0.26 - h * 0.35,
      sx + s * 0.045,
      -s * 0.26 - h * 0.7,
      sx - s * 0.01,
      -s * 0.26 - h
    );
    ctx.stroke();
  }

  ctx.restore();
}

export async function generateSampleBlob(sampleId: string, size = 768): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  ctx.clearRect(0, 0, size, size);

  if (sampleId === 'alpine-compass') {
    drawAlpineCompass(ctx, size);
  } else if (sampleId === 'espresso-cup') {
    drawEspressoCup(ctx, size);
  } else {
    drawBotanicalSprig(ctx, size);
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode sample PNG.'));
    }, 'image/png');
  });
}
