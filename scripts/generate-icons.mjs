/**
 * Generates the VoyaPro PWA icon set without any image dependency.
 * Usage: node scripts/generate-icons.mjs
 */
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { deflateSync } from "node:zlib";

const OUT_PUBLIC = resolve("public/icons");
const OUT_APP = resolve("src/app");

/* ------------------------------- PNG ------------------------------- */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuffer = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 6; // RGBA
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  return Buffer.concat([
    signature,
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/* ----------------------------- Drawing ----------------------------- */

const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (value) => Math.min(1, Math.max(0, value));
const smooth = (edge0, edge1, x) => {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};

function mix(colorA, colorB, t) {
  return [lerp(colorA[0], colorB[0], t), lerp(colorA[1], colorB[1], t), lerp(colorA[2], colorB[2], t)];
}

function roundedRectAlpha(x, y, size, radius) {
  const dx = Math.max(radius - x, 0, x - (size - radius));
  const dy = Math.max(radius - y, 0, y - (size - radius));
  if (dx === 0 || dy === 0) return 1;
  const distance = Math.hypot(dx, dy);
  return 1 - smooth(radius - 1.2, radius + 1.2, distance);
}

function segmentDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSq = dx * dx + dy * dy;
  const t = clamp01(((px - ax) * dx + (py - ay) * dy) / lengthSq);
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

const BRAND_DEEP = [4, 42, 38];
const BRAND_MID = [10, 102, 89];
const BRAND_LIGHT = [52, 191, 164];
const SUN = [242, 169, 59];
const WHITE = [255, 255, 255];

function render(size, { fullBleed = false, glyph = 1 } = {}) {
  const buffer = Buffer.alloc(size * size * 4);
  const radius = fullBleed ? 0 : size * 0.22;
  const cx = size / 2;
  const cy = size / 2;
  const scale = size * glyph;

  // Glyph coords are relative to the icon box, then scaled around the centre.
  const p = (x, y) => [cx + (x - 0.5) * scale, cy + (y - 0.5) * scale];
  const [ax, ay] = p(0.29, 0.3);
  const [bx, by] = p(0.5, 0.67);
  const [ex, ey] = p(0.73, 0.28);
  const [dotX, dotY] = p(0.75, 0.68);
  const dotR = size * 0.05 * glyph;
  const thickness = size * 0.065 * glyph;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const index = (y * size + x) * 4;
      const mask = fullBleed ? 1 : roundedRectAlpha(x + 0.5, y + 0.5, size, radius);
      if (mask <= 0) continue;

      // Diagonal gradient + soft glow in the top-right corner.
      const t = clamp01((x / size) * 0.55 + (y / size) * 0.65);
      let color = t < 0.55 ? mix(BRAND_MID, BRAND_DEEP, t / 0.55) : mix(BRAND_MID, BRAND_DEEP, 1);
      const glow = Math.hypot(x - size * 0.78, y - size * 0.16) / (size * 0.62);
      color = mix(color, BRAND_LIGHT, clamp01(0.5 - glow) * 0.55);

      // Thin horizon line for depth.
      const horizon = Math.abs(y - size * 0.815);
      if (horizon < size * 0.0018) color = mix(color, BRAND_LIGHT, 0.35);

      // White "V" route.
      const d = Math.min(
        segmentDistance(x + 0.5, y + 0.5, ax, ay, bx, by),
        segmentDistance(x + 0.5, y + 0.5, bx, by, ex, ey),
      );
      const stroke = 1 - smooth(thickness - 1.4, thickness + 1.4, d);
      color = mix(color, WHITE, stroke);

      // Sun / destination dot.
      const dotDistance = Math.hypot(x + 0.5 - dotX, y + 0.5 - dotY);
      const dot = 1 - smooth(dotR - 1.2, dotR + 1.2, dotDistance);
      color = mix(color, SUN, dot);

      buffer[index] = Math.round(color[0]);
      buffer[index + 1] = Math.round(color[1]);
      buffer[index + 2] = Math.round(color[2]);
      buffer[index + 3] = Math.round(mask * 255);
    }
  }

  return encodePng(size, size, buffer);
}

/* ------------------------------ Output ----------------------------- */

mkdirSync(OUT_PUBLIC, { recursive: true });
mkdirSync(OUT_APP, { recursive: true });

const files = [
  [resolve(OUT_PUBLIC, "icon-192.png"), render(192, { glyph: 0.92 })],
  [resolve(OUT_PUBLIC, "icon-512.png"), render(512, { glyph: 0.92 })],
  [resolve(OUT_PUBLIC, "maskable-512.png"), render(512, { fullBleed: true, glyph: 0.78 })],
  [resolve(OUT_APP, "icon.png"), render(512, { glyph: 0.92 })],
  [resolve(OUT_APP, "apple-icon.png"), render(180, { fullBleed: true, glyph: 0.82 })],
];

for (const [path, data] of files) {
  writeFileSync(path, data);
  console.log(`✓ ${path} (${(data.length / 1024).toFixed(1)} kB)`);
}

// Sanity check: every file must be a valid PNG.
for (const [path] of files) {
  const signature = readFileSync(path).subarray(0, 8).toString("hex");
  if (signature !== "89504e470d0a1a0a") throw new Error(`Invalid PNG: ${path}`);
}
console.log("Icons generated.");
