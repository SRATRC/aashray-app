// Compares a screen with how it looked before. Pixels must match, apart from the clock and battery at the top, a scroll that stopped
// a little elsewhere, and what differs between two runs of the same code.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
const { PNG } = createRequire(import.meta.url)('pngjs');

const TOP = 0.055; // the status bar
/** Maestro hands out JPEG whatever the name says; the Mac turns it into plain pixels. */
function load(file) {
  if (fs.readFileSync(file).subarray(0, 4).toString('latin1') === '\x89PNG') return PNG.sync.read(fs.readFileSync(file));
  const plain = path.join(os.tmpdir(), `e2e-look-${process.pid}.png`);
  execFileSync('sips', ['-s', 'format', 'png', file, '--out', plain], { stdio: 'ignore' });
  const image = PNG.sync.read(fs.readFileSync(plain));
  fs.rmSync(plain);
  return image;
}

const LEAST = 60; // a few stray pixels are the phone smoothing an edge, not a change

/**
 * Draws before and now next to each other when they differ. Returns the share of the screen that changed.
 * again = the same screen from a second run of the same code: what differs between those two (a time, a countdown) says nothing.
 */
export function compare(before, now, drawTo, again) {
  const [a, b] = [load(before), load(now)];
  if (a.width !== b.width || a.height !== b.height) return draw(a, b, null, drawTo), 1;
  const marks = differences(a, b);
  if (again) {
    const moving = differences(b, load(again));
    const around = Math.round(a.width * 0.05); // a time can differ in more figures than the last one
    for (let y = 0; y < a.height; y++)
      for (let x = 0; x < a.width; x++) if (moving[y * a.width + x]) for (let v = Math.max(0, y - 8); v <= Math.min(a.height - 1, y + 8); v++) marks.fill(0, v * a.width + Math.max(0, x - around), v * a.width + Math.min(a.width, x + around));
  }
  const different = marks.reduce((n, m) => n + m, 0);
  if (different < LEAST || onlyScrolled(a, b, marks)) return 0;
  draw(a, b, marks, drawTo);
  return different / marks.length;
}

const apart = (a, i, b, k) => Math.max(Math.abs(a.data[i] - b.data[k]), Math.abs(a.data[i + 1] - b.data[k + 1]), Math.abs(a.data[i + 2] - b.data[k + 2]));

function differences(a, b) {
  const marks = new Uint8Array(a.width * a.height);
  for (let i = Math.floor(a.height * TOP) * a.width; i < marks.length; i++) if (apart(a, i * 4, b, i * 4) > 24) marks[i] = 1;
  return marks;
}

/**
 * A finger does not stop a list at the same dot twice. When everything that differs is the same picture a little higher, lower
 * or to the side, the list was only scrolled. A card that moved by itself does not fit: what is above it stands still.
 */
function onlyScrolled(a, b, marks) {
  const { width: w, height: h } = a;
  const changed = [];
  for (let i = 0; i < marks.length; i++) if (marks[i]) changed.push(i);
  if (changed.length < 1500) return false; // a word or a time, not a scroll
  const allowed = changed.length * 0.04; // new lines come in at the edge
  const fits = (dx, dy) => {
    let wrong = 0;
    for (const i of changed) {
      const [x, y] = [(i % w) + dx, Math.floor(i / w) + dy];
      let ok = x < 1 || x >= w - 1 || y < 1 || y >= h - 1;
      // The phone may stop between two dots, so the neighbours count too.
      for (let n = 0; !ok && n < 3; n++) ok = apart(a, i * 4, b, ((y + (dy ? n - 1 : 0)) * w + x + (dx ? n - 1 : 0)) * 4) < 60;
      if (!ok && ++wrong > allowed) return false;
    }
    return true;
  };
  for (let d = 1; d <= h * 0.06; d++) if (fits(0, d) || fits(0, -d)) return true;
  for (let d = 1; d <= w * 0.25; d++) if (fits(d, 0) || fits(-d, 0)) return true; // a row of buttons
  return false;
}

function draw(a, b, marks, file) {
  const gap = 24;
  const out = new PNG({ width: a.width + gap + b.width, height: Math.max(a.height, b.height) });
  out.data.fill(255);
  PNG.bitblt(a, out, 0, 0, a.width, a.height, 0, 0);
  PNG.bitblt(b, out, 0, 0, b.width, b.height, a.width + gap, 0);
  // A red frame around what changed.
  if (marks) {
    let [x1, y1, x2, y2] = [a.width, a.height, 0, 0];
    for (let i = 0; i < marks.length; i++) {
      if (!marks[i]) continue;
      const [x, y] = [i % a.width, Math.floor(i / a.width)];
      [x1, x2, y1, y2] = [Math.min(x1, x), Math.max(x2, x), Math.min(y1, y), Math.max(y2, y)];
    }
    const dot = (x, y) => x >= 0 && y >= 0 && x < out.width && y < out.height && out.data.set([220, 0, 0, 255], (y * out.width + x) * 4);
    for (const dx of [0, a.width + gap])
      for (let t = 6; t < 11; t++) {
        for (let x = x1 - t; x <= x2 + t; x++) dot(x + dx, y1 - t), dot(x + dx, y2 + t);
        for (let y = y1 - t; y <= y2 + t; y++) dot(x1 - t + dx, y), dot(x2 + t + dx, y);
      }
  }
  fs.writeFileSync(file, PNG.sync.write(out));
}
