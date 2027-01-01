const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');

const root = path.resolve(__dirname, '..');
const output = path.join(__dirname, 'installer-art');
const source = path.join(root, 'public', 'MCU-LOGO-0.2V-1.png');

// NSIS Modern UI expects uncompressed, 24-bit Windows bitmaps.
function bitmap(rgb, width, height) {
  const stride = (width * 3 + 3) & ~3;
  const file = Buffer.alloc(54 + stride * height);
  file.write('BM');
  file.writeUInt32LE(file.length, 2);
  file.writeUInt32LE(54, 10);
  file.writeUInt32LE(40, 14);
  file.writeInt32LE(width, 18);
  file.writeInt32LE(height, 22);
  file.writeUInt16LE(1, 26);
  file.writeUInt16LE(24, 28);
  file.writeUInt32LE(stride * height, 34);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const src = (y * width + x) * 3;
    const dst = 54 + (height - 1 - y) * stride + x * 3;
    file[dst] = rgb[src + 2]; file[dst + 1] = rgb[src + 1]; file[dst + 2] = rgb[src];
  }
  return file;
}

async function artwork(width, height, size, left, top, sidebar) {
  const pixels = await sharp(source).resize(size, size).ensureAlpha().raw().toBuffer();
  const white = Buffer.alloc(size * size * 4);
  for (let i = 0; i < pixels.length; i += 4) {
    const [r, g, b, a] = pixels.subarray(i, i + 4);
    const strength = Math.max(0, Math.min(1, (g - Math.max(r, b) - 8) / 55));
    white[i] = white[i + 1] = white[i + 2] = 255;
    white[i + 3] = Math.round(a * strength);
  }
  const lines = Array.from({ length: 10 }, (_, i) => `<path d="M -35 ${height * .55 + i * 12} Q ${width * .4} ${height * .85 + i * 8} ${width + 30} ${height * .38 + i * 10}"/>`).join('');
  const background = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><defs><linearGradient id="g" x2=".8" y2="1"><stop stop-color="#063d3b"/><stop offset=".55" stop-color="#087a65"/><stop offset="1" stop-color="#12b88e"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><g fill="none" stroke="#b2ffe9" stroke-opacity=".15" stroke-width="1">${lines}</g>${sidebar ? '<text x="82" y="213" text-anchor="middle" font-family="Arial,sans-serif" font-weight="bold" font-size="15" fill="white">MCUSTOCK</text><text x="82" y="231" text-anchor="middle" font-family="Arial,sans-serif" font-size="10" letter-spacing="3" fill="#cbfff0">AI STUDIO</text>' : ''}</svg>`);
  return sharp(background).composite([{ input: white, raw: { width: size, height: size, channels: 4 }, left, top }]).removeAlpha().raw().toBuffer();
}

async function main() {
  fs.mkdirSync(output, { recursive: true });
  fs.writeFileSync(path.join(output, 'sidebar.bmp'), bitmap(await artwork(164, 314, 112, 26, 78, true), 164, 314));
  fs.writeFileSync(path.join(output, 'header.bmp'), bitmap(await artwork(150, 57, 43, 94, 7, false), 150, 57));
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
