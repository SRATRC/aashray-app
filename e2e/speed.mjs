// Is the app still as fast? Plays the version in the stores and this code in turn, on an iPhone and an Android phone that are slowed
// down to cheap ones, and measures every tap, letter and scroll from inside the app. A push that changes the app's version needs it.
//   npm run speed                 this code against the version in the stores
//   npm run speed -- 1f0c2ab      against that commit
//   npm run speed -- --ios        one phone only (also --android)
//   npm run speed -- payments     only the parts with these words in their name
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCode } from './lib/code.mjs';
import { CACHE, HERE, NODE, OUT, ROOT, git, hash, lines, run, say, wait } from './lib/common.mjs';
import { saveSpeed } from './lib/store.mjs';
import { busyMember, sections } from './speed/steps.mjs';

const args = process.argv.slice(2);
const PHONES = { ios: 'iPhone', android: 'Android' };
const platforms = Object.keys(PHONES).filter((p) => (!args.includes('--ios') && !args.includes('--android')) || args.includes(`--${p}`));
// How many times slower than this Mac: an older iPhone, and a budget Android phone.
const SLOWER = { ios: 2.8, android: 4 };
const FELT = { wait: 100, scroll: 10 }; // milliseconds until an answer; milliseconds of stutter per second of scrolling

/** The commit of the version members have now: the last one that set the version number, but not the change being checked. */
export function released() {
  const head = git('rev-parse', 'HEAD');
  return lines(git('log', '--format=%H', '-G', "^ *version: '", 'origin/main', '--', 'app.config.js')).find((c) => c !== head);
}

/** Builds the app of an older commit in a copy of its own, with today's checks around it. */
export async function appsOf(commit) {
  const known = path.join(CACHE, 'speed', 'built.json');
  const all = fs.existsSync(known) ? JSON.parse(fs.readFileSync(known)) : {};
  const mine = hash(commit, ...['app', 'lib/bundle.mjs', 'lib/native.mjs'].flatMap((f) => [f, tree(path.join(HERE, f))]));
  if (platforms.every((p) => fs.existsSync(all[mine]?.[p] || ''))) return all[mine];
  const folder = path.join(CACHE, 'speed', 'before');
  const drop = () => {
    fs.rmSync(folder, { recursive: true, force: true });
    git('worktree', 'prune');
  };
  drop();
  fs.mkdirSync(path.dirname(folder), { recursive: true });
  git('worktree', 'add', '--detach', '--force', folder, commit);
  try {
    const lock = (f) => fs.readFileSync(path.join(f, 'package-lock.json'), 'utf8');
    if (lock(folder) === lock(ROOT)) await run('cp', ['-Rc', path.join(ROOT, 'node_modules'), path.join(folder, 'node_modules')]);
    else await run(NODE('npm'), ['ci', '--no-audit', '--no-fund'], { cwd: folder, env: { ...process.env, PATH: `${path.dirname(NODE('node'))}:${process.env.PATH}` } });
    fs.rmSync(path.join(folder, 'e2e'), { recursive: true, force: true });
    for (const f of ['app', 'lib', 'speed', 'speed.mjs']) fs.cpSync(path.join(HERE, f), path.join(folder, 'e2e', f), { recursive: true });
    const { output } = await run(NODE('node'), [path.join(folder, 'e2e/speed.mjs'), '--build', ...platforms.map((p) => `--${p}`)], { cwd: folder });
    all[mine] = { ...all[mine], ...JSON.parse(output.trim().split('\n').pop()) };
    fs.writeFileSync(known, JSON.stringify(all));
    return all[mine];
  } finally {
    drop();
  }
}
const tree = (f) => (fs.statSync(f).isDirectory() ? fs.readdirSync(f).sort().map((x) => tree(path.join(f, x))).join() : fs.readFileSync(f, 'utf8'));
const build = async () => {
  const { testApp } = await import('./lib/bundle.mjs');
  return Object.fromEntries(await Promise.all(platforms.map(async (p) => [p, await testApp(p, 'speed')])));
};

/** The little program that holds the app back, made for the Mac or for the phone. */
async function brake(platform) {
  const source = path.join(HERE, 'speed/slow.c');
  const file = path.join(CACHE, 'speed', `slow-${platform}-${hash(fs.readFileSync(source))}`);
  if (fs.existsSync(file)) return file;
  if (platform === 'ios') await run('cc', ['-O2', '-o', file, source]);
  else {
    const ndk = path.join(process.env.ANDROID_HOME || path.join(process.env.HOME, 'Library/Android/sdk'), 'ndk');
    const newest = fs.readdirSync(ndk).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).pop();
    const bin = path.join(ndk, newest, 'toolchains/llvm/prebuilt/darwin-x86_64/bin');
    await run(path.join(bin, 'clang'), ['--target=aarch64-linux-android26', '-O2', '-o', file, source]);
  }
  return file;
}

async function race(platform, apps, names) {
  const { begin, openLane } = await import('./lib/lane.mjs');
  const { person } = await import('./lib/flow.mjs');
  const lane = await openLane(platform, apps.was, { fingers: false });
  const program = await brake(platform);
  const me = person(lane);
  const parts = sections(me.day);
  let hold; // how long each stop is; found once, then the same for both versions
  let free; // the sum at full speed
  let brakes;
  const ask = (job, until) =>
    new Promise((ok, fail) => {
      const rows = [];
      const late = setTimeout(() => fail(new Error(`the app did not finish ${JSON.stringify(job).slice(0, 80)}`)), 10 * 60000);
      lane.measured = (kind, data) => {
        if (kind === 'row') rows.push(data);
        if (kind === until) clearTimeout(late), ok(kind === 'sum' ? data.ms : rows);
      };
      lane.job = job;
    });
  const sum = async () => {
    const all = [];
    for (let i = 0; i < 5; i++) all.push(await ask({ sum: true }, 'sum'));
    return all.sort((a, b) => a - b)[2];
  };
  const release = async () => {
    if (!brakes) return;
    const gone = new Promise((r) => brakes.once('exit', r));
    if (platform === 'android') lane.phone.shell('run-as', lane.phone.app, 'pkill', 'slow');
    brakes.kill();
    await Promise.race([gone, wait(3000)]);
    brakes = null;
  };
  const slowDown = async () => {
    const pid = await lane.phone.pid();
    const press = async () => {
      brakes = platform === 'ios' ? spawn(program, [pid, '2000', String(hold)], { stdio: 'ignore' }) : lane.phone.asApp(program, `slow ${pid} 3000 ${hold}`);
      await wait(700);
    };
    if (hold) return press();
    free = await sum();
    const wanted = free * SLOWER[platform];
    hold = platform === 'ios' ? 2000 : 5000;
    for (let i = 0; i < 12; i++) {
      await press();
      const now = await sum();
      if (now > wanted * 0.88 && now < wanted * 1.12) return say(`  ${PHONES[platform]}: slowed down ${(now / free).toFixed(1)} times.`);
      await release();
      hold = Math.round(Math.min(20000, Math.max(300, hold * ((wanted - free) / Math.max(now - free, 5)) ** 0.7)));
    }
    throw new Error(`Could not slow the ${PHONES[platform]} down evenly. Close heavy programs and try again.`);
  };
  /** One version once through these parts. */
  const lap = async (version, list) => {
    await lane.phone.install(apps[version]);
    await begin(lane, { slug: 'speed', options: { as: 'asha', before: busyMember } }, me);
    for (let i = 0; !lane.started; i++) if (i > 200) throw new Error('the app did not start'); else await wait(100);
    await wait(5000);
    await slowDown();
    try {
      const rows = await ask({ steps: list.flatMap((n) => [['section', n], ...parts[n]]) }, 'done');
      const times = {};
      return rows.map((r) => {
        const key = `${r.section} | ${r.step}`;
        times[key] = (times[key] || 0) + 1;
        return { ...r, key: times[key] > 1 ? `${key} (${times[key]})` : key };
      });
    } finally {
      await release();
    }
  };
  try {
    const list = Object.keys(parts).filter((n) => !names.length || names.some((w) => n.toLowerCase().includes(w)));
    const laps = [];
    // In turn, and the other way round the second time, so a Mac that gets warmer or busier treats both the same.
    for (const version of ['was', 'now', 'now', 'was']) laps.push({ version, rows: await lap(version, list) });
    let found = compare(laps);
    // What looks slower is measured once more by itself, so that one busy moment of the Mac is never blamed on the code.
    const again = [...new Set(found.slower.map((s) => s.key.split(' | ')[0]))];
    if (again.length) {
      say(`  ${PHONES[platform]}: measuring ${again.join(', ')} once more.`);
      for (const version of ['now', 'was']) laps.push({ version, rows: await lap(version, again) });
      found = compare(laps);
    }
    return { platform, ...found };
  } finally {
    await release().catch(() => {});
    await lane.close().catch(() => {});
  }
}

const scrolls = (r) => r.kind === 'scroll' || r.kind === 'still';
/** What a member feels: how long until the app answers, or how much a scroll stutters. */
const felt = (r) => (scrolls(r) ? (r.late / Math.max(r.ms, 1)) * 1000 : r.waited + (r.worst > 25 ? r.worst : 0));
const middle = (a) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) / 2)];

function compare(laps) {
  const all = new Map();
  for (const { version, rows } of laps)
    for (const r of rows) {
      if (r.note) continue;
      const x = all.get(r.key) || { key: r.key, scroll: scrolls(r), was: [], now: [], errors: { was: [], now: [] } };
      if (r.error) x.errors[version].push(r.error);
      else x[version].push(felt(r));
      all.set(r.key, x);
    }
  const list = [...all.values()];
  const limit = (x) => (x.scroll ? FELT.scroll : FELT.wait);
  return {
    all: list,
    broken: list.filter((x) => x.errors.now.length),
    // Every time slower than the slowest time before, by more than chance, and slow enough to feel.
    slower: list.filter((x) => x.was.length && x.now.length && Math.min(...x.now) > Math.max(...x.was) * 1.2 + (x.scroll ? 6 : 35) && middle(x.now) > limit(x)),
    faster: list.filter((x) => x.was.length && x.now.length && Math.max(...x.now) * 1.2 + (x.scroll ? 6 : 35) < Math.min(...x.was) && middle(x.was) > limit(x)),
    slow: list.filter((x) => x.now.length && middle(x.now) > 2 * limit(x)).sort((a, b) => middle(b.now) / limit(b) - middle(a.now) / limit(a))
  };
}

const line = (x) => `  ${x.key}: ${x.was.length ? `${Math.round(middle(x.was))} → ` : ''}${Math.round(middle(x.now))} ms${x.scroll ? ' of stutter a second' : ''}`;

async function main() {
  if (args.includes('--build')) return console.log(JSON.stringify(await build()));
  const names = args.filter((a) => !a.startsWith('--') && !/^[0-9a-f]{7,40}$/.test(a)).map((a) => a.toLowerCase());
  const commit = git('rev-parse', args.find((a) => /^[0-9a-f]{7,40}$/.test(a)) || released());
  const code = readCode();
  say(`This code against ${git('log', '-1', '--format=%h, %s (%ad)', '--date=short', commit)}. About 25 minutes, both phones at the same time.`);
  const { stayAwake } = await import('./lib/phones.mjs');
  stayAwake();
  process.env.E2E_ANIMATIONS = '1'; // members have them on
  const now = await build();
  const was = await appsOf(commit);
  const folder = path.join(OUT, 'speed');
  fs.mkdirSync(folder, { recursive: true });
  const results = await Promise.all(platforms.map((p) => race(p, { was: was[p], now: now[p] }, names)));
  let bad = 0;
  for (const r of results) {
    fs.writeFileSync(path.join(folder, `${r.platform}.json`), JSON.stringify(r.all, null, 1));
    fs.writeFileSync(path.join(folder, `${r.platform}.txt`), r.all.map((x) => `${line(x)}   ${x.was.map(Math.round)} / ${x.now.map(Math.round)} ${x.errors.now[0] || ''}`).join('\n'));
    say(`\n${PHONES[r.platform]}: ${r.all.length} things measured.`);
    if (r.broken.length) say(`Could not be done:\n${r.broken.map((x) => `  ${x.key}: ${x.errors.now[0]}${x.errors.was.length ? ' (also in the old version, so the step itself needs a look)' : ''}`).join('\n')}`);
    if (r.slower.length) say(`Slower than before:\n${r.slower.map(line).join('\n')}`);
    if (r.faster.length) say(`Faster than before:\n${r.faster.map(line).join('\n')}`);
    if (r.slow.length) say(`Slow, now or already before:\n${r.slow.slice(0, 8).map(line).join('\n')}`);
    if (!r.broken.length && !r.slower.length) say('Nothing got slower.');
    if (r.broken.length || r.slower.length) bad++;
    else if (!names.length) saveSpeed(code, r.platform, { when: new Date().toISOString(), against: commit });
  }
  say(`\nEvery number: ${folder}`);
  if (bad) process.exitCode = 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit(130));
  await main().catch((e) => (console.error(e.stack), (process.exitCode = 1)));
  process.exit(process.exitCode || 0);
}
