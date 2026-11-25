// Renders the toolbar icons without any image dependency: a rounded square with a "break" bar,
// in accent colour when enabled and grey when disabled. Pure PNG encoding (zlib + CRC32).
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, '..', 'public', 'icons');

const CRC_TABLE = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(buf) {
  let c = -1;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, pixel) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixel(x, y);
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = r;
      raw[o + 1] = g;
      raw[o + 2] = b;
      raw[o + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function icon(size, enabled) {
  const bg = enabled ? [99, 102, 241] : [120, 124, 136];
  const fg = [255, 255, 255];
  const radius = size * 0.22;
  const inset = size * 0.04;
  return png(size, (x, y) => {
    const cx = x + 0.5;
    const cy = y + 0.5;
    // rounded square coverage
    const l = inset, t = inset, r = size - inset, b = size - inset;
    const dx = Math.max(l + radius - cx, 0, cx - (r - radius));
    const dy = Math.max(t + radius - cy, 0, cy - (b - radius));
    const d = Math.hypot(dx, dy) - radius;
    const alpha = Math.max(0, Math.min(1, 0.5 - d));
    if (alpha <= 0) return [0, 0, 0, 0];
    // glyph: two horizontal bars with a gap offset (a "rewired" line)
    const barH = size * 0.14;
    const y1 = size * 0.36, y2 = size * 0.64;
    const inBar1 = cy > y1 - barH / 2 && cy < y1 + barH / 2 && cx > size * 0.22 && cx < size * 0.58;
    const inBar2 = cy > y2 - barH / 2 && cy < y2 + barH / 2 && cx > size * 0.42 && cx < size * 0.78;
    const inLink = cx > size * 0.5 - barH / 2 && cx < size * 0.5 + barH / 2 && cy > y1 && cy < y2;
    const c = inBar1 || inBar2 || inLink ? fg : bg;
    return [c[0], c[1], c[2], Math.round(alpha * 255)];
  });
}

mkdirSync(outDir, { recursive: true });
for (const size of [16, 32, 48, 128]) {
  writeFileSync(resolve(outDir, `icon-${size}.png`), icon(size, true));
  writeFileSync(resolve(outDir, `icon-disabled-${size}.png`), icon(size, false));
}
console.log(`icons written to ${outDir}`);
