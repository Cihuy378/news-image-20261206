// news-image-20261206 entry: a one-page Sunday broadsheet for 6 December 2026.
//
// The base artwork lives beside this file as entry.png (1024x1024). Running
// the program applies one small deterministic revision to the lead scene —
// an orange life-ring around the rescued pilot plus pale wake strokes behind
// the rescue boat — then writes the result to the output directory. The
// revision is pure pixel math on fixed coordinates, so every run produces
// byte-identical output.
//
// Local check:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync, inflateSync } from 'node:zlib';

const here = new URL('.', import.meta.url);
const source = new URL('./entry.png', here);
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const target = join(outDir, 'entry.png');

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodeRgbPng(buf: Buffer): { width: number; height: number; pixels: Buffer } {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < sig.length; i++) {
    if (buf[i] !== sig[i]) throw new Error('entry.png: bad PNG signature');
  }
  let width = 0;
  let height = 0;
  const idat: Buffer[] = [];
  let pos = 8;
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      if (data[8] !== 8 || data[9] !== 2 || data[12] !== 0) {
        throw new Error('entry.png: expected 8-bit RGB, non-interlaced');
      }
    } else if (type === 'IDAT') {
      idat.push(data);
    }
    pos += 12 + len;
    if (type === 'IEND') break;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * 3;
  const pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    const filter = raw[rowStart];
    for (let x = 0; x < stride; x++) {
      const value = raw[rowStart + 1 + x];
      const left = x >= 3 ? pixels[y * stride + x - 3] : 0;
      const up = y > 0 ? pixels[(y - 1) * stride + x] : 0;
      const upLeft = y > 0 && x >= 3 ? pixels[(y - 1) * stride + x - 3] : 0;
      let recon = value;
      if (filter === 1) recon = value + left;
      else if (filter === 2) recon = value + up;
      else if (filter === 3) recon = value + Math.floor((left + up) / 2);
      else if (filter === 4) recon = value + paeth(left, up, upLeft);
      pixels[y * stride + x] = recon & 0xff;
    }
  }
  return { width, height, pixels };
}

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

function encodeRgbPng(width: number, height: number, pixels: Buffer): Buffer {
  const stride = width * 3;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    pixels.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

const image = decodeRgbPng(readFileSync(source));

function setPixel(x: number, y: number, r: number, g: number, b: number): void {
  if (x < 0 || y < 0 || x >= image.width || y >= image.height) return;
  const i = (y * image.width + x) * 3;
  image.pixels[i] = r;
  image.pixels[i + 1] = g;
  image.pixels[i + 2] = b;
}

// Revision: ring the pilot in orange so the rescue reads at a glance, and
// trail two pale wake strokes behind the boat.
for (let y = 248; y <= 276; y++) {
  for (let x = 521; x <= 549; x++) {
    const d = Math.hypot(x - 535, y - 262);
    if (d >= 10.5 && d <= 12.5) setPixel(x, y, 232, 119, 34);
  }
}
for (const y of [252, 253]) for (let x = 520; x <= 560; x++) setPixel(x, y, 220, 238, 248);
for (const y of [258, 259]) for (let x = 528; x <= 566; x++) setPixel(x, y, 220, 238, 248);

const enhanced = encodeRgbPng(image.width, image.height, image.pixels);

// The output directory is provided by the grader (a mounted /output) or by
// MAKEFUN_OUTPUT_DIR locally. Create it only if missing; never remove it.
mkdirSync(outDir, { recursive: true });
writeFileSync(target, enhanced);

// Self-check against the gate limits, reported on stderr so a local run
// surfaces a problem before submission. The copy above happens regardless.
const MAX_BYTES = 1048576;
const MAX_W = 1024;
const MAX_H = 1024;

function pngSize(buf: Buffer): { width: number; height: number } | null {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (buf.length < 24) return null;
  for (let i = 0; i < sig.length; i++) if (buf[i] !== sig[i]) return null;
  if (buf.toString('ascii', 12, 16) !== 'IHDR') return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

const bytes = readFileSync(source);
const size = pngSize(bytes);
const problems: string[] = [];
if (bytes.length > MAX_BYTES) {
  problems.push(`picture cap: entry.png is ${bytes.length} bytes (max ${MAX_BYTES})`);
}
if (size === null) {
  problems.push('picture: entry.png is not a readable PNG');
} else if (size.width > MAX_W || size.height > MAX_H) {
  problems.push(`picture cap: entry.png is ${size.width}x${size.height} pixels (max ${MAX_W}x${MAX_H})`);
}
for (const line of problems) console.error(line);
