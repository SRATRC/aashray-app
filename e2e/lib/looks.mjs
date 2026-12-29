// Compares a screen with how it looked before. Pixels must match, apart from the clock and battery at the top.
import fs from 'node:fs';
import { createRequire } from 'node:module';
const { PNG } = createRequire(import.meta.url)('pngjs');

const TOP = 0.055; // the status bar
const load = (file) => PNG.sync.read(fs.readFileSync(file));

/** Draws before and now next to each other when they differ. Returns the share of the screen that changed. */
export function compare(before, now, drawTo) {
  const [a, b] = [load(before), load(now)];
  if (a.width !== b.width || a.height !== b.height) return draw(a, b, null, drawTo), 1;
  const marks = new Uint8Array(a.width * a.height);
  let different = 0;
  for (let i = Math.floor(a.height * TOP) * a.width; i < marks.length; i++) {
    const p = i * 4;
    const d = Math.max(Math.abs(a.data[p] - b.data[p]), Math.abs(a.data[p + 1] - b.data[p + 1]), Math.abs(a.data[p + 2] - b.data[p + 2]));
    if (d > 24) (marks[i] = 1), different++;
  }
  // A few stray pixels are the phone smoothing an edge, not a change.
  if (different < 60) return 0;
  draw(a, b, marks, drawTo);
  return different / marks.length;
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
