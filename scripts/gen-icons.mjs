// Generates the PWA icons as real PNGs, with no image dependencies.
// Run: node scripts/gen-icons.mjs

import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');

// --- minimal PNG encoder -----------------------------------------------------

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0; // filter: none
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// --- drawing -----------------------------------------------------------------

function hex(h) {
  return [
    parseInt(h.slice(1, 3), 16),
    parseInt(h.slice(3, 5), 16),
    parseInt(h.slice(5, 7), 16),
  ];
}

function makeCanvas(size, bg) {
  const buf = Buffer.alloc(size * size * 4);
  const [r, g, b] = hex(bg);
  for (let i = 0; i < size * size; i++) {
    buf[i * 4] = r;
    buf[i * 4 + 1] = g;
    buf[i * 4 + 2] = b;
    buf[i * 4 + 3] = 255;
  }
  return buf;
}

function rect(buf, size, x0, y0, w, h, color) {
  const [r, g, b] = hex(color);
  const xEnd = Math.min(size, Math.round(x0 + w));
  const yEnd = Math.min(size, Math.round(y0 + h));
  for (let y = Math.max(0, Math.round(y0)); y < yEnd; y++) {
    for (let x = Math.max(0, Math.round(x0)); x < xEnd; x++) {
      const i = (y * size + x) * 4;
      buf[i] = r;
      buf[i + 1] = g;
      buf[i + 2] = b;
      buf[i + 3] = 255;
    }
  }
}

/** A candle: thin wick behind a fat body. */
function candle(buf, size, cx, bodyTop, bodyH, wickTop, wickH, width, color) {
  const wickW = Math.max(2, Math.round(width * 0.18));
  rect(buf, size, cx - wickW / 2, wickTop, wickW, wickH, color);
  rect(buf, size, cx - width / 2, bodyTop, width, bodyH, color);
}

function drawIcon(size, { bg }) {
  const buf = makeCanvas(size, bg);
  const u = size / 100; // one design unit

  // Three candles: loss, win, win — a small story of a recovering session.
  const w = 14 * u;
  candle(buf, size, 27 * u, 30 * u, 26 * u, 22 * u, 44 * u, w, '#f87171');
  candle(buf, size, 50 * u, 44 * u, 30 * u, 36 * u, 46 * u, w, '#34d399');
  candle(buf, size, 73 * u, 24 * u, 34 * u, 16 * u, 50 * u, w, '#7c8cff');

  return encodePng(size, size, buf);
}

mkdirSync(OUT, { recursive: true });

for (const size of [192, 512]) {
  writeFileSync(join(OUT, `icon-${size}.png`), drawIcon(size, { bg: '#0a0c11' }));
  console.log(`wrote icons/icon-${size}.png`);
}

// Maskable icons get squeezed by the launcher, so keep the art well inside
// the safe zone by drawing on a larger canvas scale.
writeFileSync(join(OUT, 'maskable-512.png'), drawIcon(512, { bg: '#0a0c11' }));
console.log('wrote icons/maskable-512.png');

// Apple touch icon must be opaque and 180x180.
writeFileSync(join(OUT, 'apple-touch-icon.png'), drawIcon(180, { bg: '#0a0c11' }));
console.log('wrote icons/apple-touch-icon.png');
