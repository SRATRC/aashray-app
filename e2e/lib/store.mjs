// Remembers which tests passed on which code. A test runs again only when something it uses has changed since it last passed,
// so nothing is run twice and nothing is forgotten, also when you switch branches.
import fs from 'node:fs';
import path from 'node:path';
import { CACHE, hash } from './common.mjs';
import { changedFor } from './code.mjs';

const DIR = path.join(CACHE, 'passed');
const KEEP = 6;
const read = (file, or) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : or);
const write = (file, data) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(`${file}.part`, JSON.stringify(data));
  fs.renameSync(`${file}.part`, file);
};
const fileOf = (platform, slug) => path.join(DIR, platform, `${slug}.json`);
const all = (platform, slug) => read(fileOf(platform, slug), []);

/** The latest pass that still counts for this code, or why there is none. */
export function passOf(code, platform, f) {
  let why = 'never ran';
  for (const p of all(platform, f.slug)) {
    const changed = p.everything !== code.everything ? 'something every screen uses' : p.test !== code.files[f.file]?.rest ? 'the test itself' : changedFor(code, p.uses);
    if (!changed) return { pass: p };
    if (why === 'never ran') why = `${changed} changed`;
  }
  return { why };
}

/** What a new pass is compared with: the main branch's pass, and the last one nobody had anything against. */
export function earlier(before, code, platform, f) {
  const main = before && passOf(before, platform, f).pass;
  const last = all(platform, f.slug).find((p) => p.test === code.files[f.file]?.rest && !p.looks?.length && !p.harder);
  return [...new Set([main, last].filter(Boolean))];
}

const same = (a, b) => a.everything === b.everything && a.test === b.test && hash(JSON.stringify(a.uses)) === hash(JSON.stringify(b.uses));
export function savePass(platform, f, pass) {
  const list = [pass, ...all(platform, f.slug).filter((p) => !same(p, pass))];
  const kept = list.slice(0, KEEP);
  for (const old of list.slice(KEEP)) if (old.pictures && !kept.some((p) => p.pictures === old.pictures)) fs.rmSync(old.pictures, { recursive: true, force: true });
  write(fileOf(platform, f.slug), kept);
}

export const secondsOf = (platform, slug) => all(platform, slug)[0]?.seconds ?? 30;

/** Marks the new look of these screens as wanted. */
export function acceptLooks(code, flows, platforms) {
  let n = 0;
  for (const platform of platforms)
    for (const f of flows) {
      const { pass } = passOf(code, platform, f);
      if (!pass?.looks?.length && !pass?.harder) continue;
      n += pass.looks.length + (pass.harder?.length || 0);
      savePass(platform, f, { ...pass, looks: [], harder: undefined });
    }
  return n;
}

// Lint and types need no phone; they are remembered for the exact code.
const lintKey = (code) => hash(JSON.stringify(Object.entries(code.files).filter(([f]) => f.startsWith('src/')).map(([f, x]) => [f, x.text]).sort()), code.everything);
export const lintPassed = (code) => fs.existsSync(path.join(DIR, 'lint', lintKey(code)));
export const saveLint = (code) => write(path.join(DIR, 'lint', lintKey(code)), new Date().toISOString());

// A speed run counts for the exact code too. The version number is no code, so it can be raised after the run.
export const speedPassed = (code, platform) => fs.existsSync(path.join(DIR, 'speed', `${platform}-${lintKey(code)}`));
export const saveSpeed = (code, platform, run) => write(path.join(DIR, 'speed', `${platform}-${lintKey(code)}`), run);

// Which tests a test file holds, so a commit can be judged without running its files.
const LISTS = path.join(DIR, 'lists.json');
export const testsIn = (file, rest) => read(LISTS, {})[`${file}:${rest}`];
export function saveTests(file, rest, tests) {
  const lists = read(LISTS, {});
  if (!lists[`${file}:${rest}`]) write(LISTS, { ...lists, [`${file}:${rest}`]: tests });
}
