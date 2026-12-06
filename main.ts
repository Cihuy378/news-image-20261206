// news-image-20261206 entry: a one-page Sunday broadsheet for 6 December 2026.
//
// The artwork lives beside this file as entry.png (1024x1024). Running the
// program copies those exact bytes to the output directory so the grader
// judges precisely the picture that was reviewed here. The copy is the whole
// job: no rendering happens at run time, which keeps every run byte-identical.
//
// Local check:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const here = new URL('.', import.meta.url);
const source = new URL('./entry.png', here);
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const target = join(outDir, 'entry.png');

// The output directory is provided by the grader (a mounted /output) or by
// MAKEFUN_OUTPUT_DIR locally. Create it only if missing; never remove it.
mkdirSync(outDir, { recursive: true });
copyFileSync(source, target);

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
