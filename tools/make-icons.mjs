// Generates the app icons into public/icons (flag on a green). Run: node tools/make-icons.mjs
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
mkdirSync(out, { recursive: true });

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const ROUGH = hex('#4c7038'), GREEN = hex('#7db35c'), FRINGE = hex('#8cbd6a');
const POLE = hex('#f1eee6'), FLAG = hex('#e5a83c'), BALL = hex('#f4f3ee'), HOLE = hex('#2c3a24');

// Colour at (x, y) in a 0..1 square. `safe` scales the art toward the centre (maskable icons).
function shade(x, y, safe) {
  x = (x - 0.5) / safe + 0.5;
  y = (y - 0.5) / safe + 0.5;
  const inEll = (cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
  if (x >= 0.5 && x <= 0.512 + 0.0 && y >= 0.2 && y <= 0.7) return POLE;
  if (x > 0.512 && x <= 0.72 && y >= 0.2 && y <= 0.2 + 0.2 * (1 - (x - 0.512) / 0.208 * 0.5)) return FLAG;
  if (inEll(0.5, 0.7, 0.07, 0.022)) return HOLE;
  if (inEll(0.66, 0.78, 0.035, 0.035)) return BALL;
  if (inEll(0.5, 0.72, 0.36, 0.2)) return GREEN;
  if (inEll(0.5, 0.72, 0.4, 0.23)) return FRINGE;
  return ROUGH;
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
};

function png(size, safe) {
  const SS = 3; // supersampling for smooth edges
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let py = 0; py < size; py++) {
    raw[py * (size * 3 + 1)] = 0;
    for (let px = 0; px < size; px++) {
      const sum = [0, 0, 0];
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        const c = shade((px + (sx + 0.5) / SS) / size, (py + (sy + 0.5) / SS) / size, safe);
        sum[0] += c[0]; sum[1] += c[1]; sum[2] += c[2];
      }
      for (let k = 0; k < 3; k++) raw[py * (size * 3 + 1) + 1 + px * 3 + k] = Math.round(sum[k] / (SS * SS));
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const files = { 'icon-192.png': [192, 1], 'icon-512.png': [512, 1], 'icon-maskable-512.png': [512, 0.72], 'apple-touch-icon.png': [180, 1] };
for (const [name, [size, safe]] of Object.entries(files)) writeFileSync(join(out, name), png(size, safe));
console.log('icons written to', out);
