// Rebuilds the web copies of the logo from brand/ (never served directly) and traces the favicon.
// Output: public/logo.png, public/logo-64.png, public/touch.png, public/favicon.svg
// Only pixel data survives: sharp drops EXIF/XMP/text unless asked, and the PNG is then
// rewritten keeping IHDR/PLTE/tRNS/IDAT/IEND only.
import fs from 'node:fs';
import sharp from 'sharp';
import { cleanPng } from './png.mjs';

const SOURCE = 'brand/LOGO SHRIVO PNG...png'; // RGBA, transparent background (pure black under alpha 0)
if (!fs.existsSync(SOURCE)) {
  console.error('assets: ' + SOURCE + ' not found. The committed files in public/ are used by the build.');
  process.exit(1);
}
fs.mkdirSync('public', { recursive: true });

// The source alpha is soft inside the mark (mostly 128-254, rarely 255) and pure black
// where fully transparent. Normalise alpha so the mark is solid, keeping edge coverage.
const { data, info } = await sharp(SOURCE).raw().toBuffer({ resolveWithObject: true });
for (let i = 3; i < data.length; i += 4) {
  const a = data[i];
  data[i] = a >= 232 ? 255 : a <= 6 ? 0 : Math.round(((a - 6) / 226) * 255);
}
const raw = { raw: { width: info.width, height: info.height, channels: 4 } };

// Crop to the mark with a small even margin.
let x0 = info.width, y0 = info.height, x1 = 0, y1 = 0;
for (let y = 0; y < info.height; y++)
  for (let x = 0; x < info.width; x++)
    if (data[(y * info.width + x) * 4 + 3] > 127) {
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
const side = Math.round(Math.max(x1 - x0, y1 - y0) * 1.06);
const crop = {
  left: Math.round((x0 + x1) / 2 - side / 2),
  top: Math.round((y0 + y1) / 2 - side / 2),
  width: side,
  height: side,
};
const square = await sharp(data, raw).extract(crop).raw().toBuffer();
const squareRaw = { raw: { width: side, height: side, channels: 4 } };

// sharp premultiplies alpha around resize, so the black under transparent pixels cannot
// bleed into the edges.
for (const [file, size] of [['public/logo.png', 512], ['public/logo-64.png', 96]]) {
  const png = await sharp(square, squareRaw).resize(size, size, { kernel: 'lanczos3' }).png({ compressionLevel: 9 }).toBuffer();
  fs.writeFileSync(file, cleanPng(png));
}
// Home-screen icon: mark on the logo's own black.
const mark = await sharp(square, squareRaw).resize(148, 148).png().toBuffer();
const touch = await sharp({ create: { width: 180, height: 180, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 1 } } })
  .composite([{ input: mark, left: 16, top: 16 }]).png().toBuffer();
fs.writeFileSync('public/touch.png', cleanPng(touch));

// Favicon: trace the 32x32 pixel grid of the stripped logo, one <rect> run per colour.
const grid = await sharp('public/logo.png').resize(32, 32, { kernel: 'lanczos3' }).ensureAlpha().raw().toBuffer();
const hex = (r, g, b) => '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
// The two ink colours, averaged from the solid pixels of the stripped copy.
const full = await sharp('public/logo.png').ensureAlpha().raw().toBuffer();
const sums = { orange: [0, 0, 0, 0], white: [0, 0, 0, 0] };
for (let i = 0; i < full.length; i += 4) {
  if (full[i + 3] < 250) continue;
  const k = full[i + 2] > 180 ? 'white' : 'orange';
  sums[k][0] += full[i]; sums[k][1] += full[i + 1]; sums[k][2] += full[i + 2]; sums[k][3]++;
}
const ink = Object.fromEntries(Object.entries(sums).map(([k, [r, g, b, n]]) => [k, hex(Math.round(r / n), Math.round(g / n), Math.round(b / n))]));
const rects = [];
for (let y = 0; y < 32; y++) {
  let run = null;
  const flush = () => { if (run) rects.push(`<rect x="${run.x}" y="${y}" width="${run.w}" height="1" fill="${run.fill}"${run.o < 1 ? ` fill-opacity="${run.o}"` : ''}/>`); run = null; };
  for (let x = 0; x < 32; x++) {
    const i = (y * 32 + x) * 4;
    const a = grid[i + 3];
    if (a < 40) { flush(); continue; }
    const fill = grid[i + 2] > 140 ? ink.white : ink.orange;
    const o = a > 200 ? 1 : a > 120 ? 0.7 : 0.4;
    if (run && run.fill === fill && run.o === o) run.w++;
    else { flush(); run = { x, w: 1, fill, o }; }
  }
  flush();
}
fs.writeFileSync('public/favicon.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32" shape-rendering="crispEdges"><rect width="32" height="32" rx="6" fill="#000"/>${rects.join('')}</svg>\n`);
console.log('assets: ink', ink, 'crop', crop, 'favicon rects', rects.length);
