// Keeps what the app asked the server during a test, and the kind of answer it got. The backend's checks send these again
// after every backend change, so members who have not updated the app keep a working one.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { HERE, ROOT } from './common.mjs';
import { BACKEND } from './lane.mjs';

const DIR = path.join(HERE, 'requests');
export const requestsFolder = path.relative(ROOT, DIR);
// The order and the numbers differ a little from run to run; only a new question or another kind of answer counts as a change.
const sameAs = (steps) => [...new Set(steps.map((s) => JSON.stringify([s.control || s.ask.replace(/\?.*|\{\{\d+\}\}/g, ''), s.status, s.shape])))].sort().join('\n');

export async function saveRequests(lane, f, recording) {
  const { pack, replay } = await import(pathToFileURL(path.join(BACKEND, 'e2e/replay.mjs')).href);
  const file = path.join(DIR, `${f.slug}.json`);
  const steps = pack(recording, lane.world);
  if (!steps.some((s) => s.ask)) return false;
  // Sent again at once: a request that already gets another answer now, for example one of two sent at the same moment, is not compared later.
  for (const w of await replay(lane.stack, steps)) steps[w.step].loose = true;
  if (fs.existsSync(file) && sameAs(JSON.parse(fs.readFileSync(file)).steps) === sameAs(steps)) return false;
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(file, `{"flow":${JSON.stringify(f.name)},"steps":[\n${steps.map((s) => JSON.stringify(s)).join(',\n')}\n]}\n`);
  return true;
}

/** Forgets the requests of tests that are gone. */
export function forgetRequests(flows) {
  for (const x of fs.existsSync(DIR) ? fs.readdirSync(DIR) : []) if (!flows.some((f) => `${f.slug}.json` === x)) fs.rmSync(path.join(DIR, x));
}
