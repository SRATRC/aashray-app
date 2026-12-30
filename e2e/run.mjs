// Checks the app before it is pushed: lint, types, and the tests your change can affect, on an iPhone and an Android phone.
//   npm run check                    what your change needs
//   npm run check -- --plan          only says what that is
//   npm run check -- stay wifi       only tests with these words in their name or file
//   npm run check -- --all           every test, even the ones that already passed on this code
//   npm run check -- --ios           one phone only (also --android); a push still needs both
//   npm run check -- --looks-right   the screens that look different are meant to
//   npm run check -- --untested      the buttons and functions no test has ever run
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { changedFunctions, readCode, usedBy } from './lib/code.mjs';
import { CACHE, HERE, NODE, OUT, git, hot, run, say, wait } from './lib/common.mjs';
import { compare } from './lib/looks.mjs';
import { isRelease, tellIfPushed } from './push.mjs';
import { forgetRequests, requestsFolder, saveRequests } from './lib/requests.mjs';
import { acceptLooks, earlier, lintPassed, passOf, saveLint, savePass, saveTests, secondsOf, speedPassed } from './lib/store.mjs';

const args = process.argv.slice(2);
const has = (x) => args.includes(`--${x}`);
const words = args.filter((a) => !a.startsWith('--')).map((w) => w.toLowerCase());
const PHONES = { ios: 'iPhone', android: 'Android' };
const platforms = Object.keys(PHONES).filter((p) => (!has('ios') && !has('android')) || has(p));
const fail = (text) => (say(text), (process.exitCode = 1));
const runsOn = (f, p) => !f.options.only || f.options.only === p;

async function loadFlows(code) {
  const { flow, flows } = await import('./lib/flow.mjs');
  for (const file of Object.keys(code.files).filter((f) => f.startsWith('e2e/flows/')).sort()) {
    const before = flows.length;
    flow.file = file;
    await import(pathToFileURL(path.join(HERE, '..', file)).href);
    for (const f of flows.slice(before)) f.slug = f.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    saveTests(file, code.files[file].rest, flows.slice(before).map(({ name, slug, options: { only } }) => ({ name, slug, only })));
  }
  const twice = flows.find((f, i) => flows.findIndex((g) => g.slug === f.slug) !== i);
  if (twice) throw new Error(`Two tests have the name "${twice.name}". Give one another name.`);
  return flows;
}

/** The main branch's code this branch started from. */
function mainCode() {
  try {
    return readCode(git('merge-base', 'HEAD', 'origin/main'));
  } catch {
    return null;
  }
}

async function main() {
  const code = readCode();
  const flows = await loadFlows(code);
  if (has('looks-right')) return say(`${acceptLooks(code, flows, platforms)} differences accepted.`);
  if (has('untested')) return untested(code, flows);

  const chosen = flows.filter((f) => !words.length || words.some((w) => `${f.name} ${f.file}`.toLowerCase().includes(w)));
  if (!chosen.length) return fail(`No test has ${words.join(' or ')} in its name. All tests:\n${flows.map((f) => `  ${f.name}`).join('\n')}`);
  const queue = {};
  const reasons = new Map();
  for (const p of platforms) {
    queue[p] = chosen.filter((f) => {
      if (!runsOn(f, p)) return false;
      const { pass, why } = passOf(code, p, f);
      if (!pass) reasons.set(why, (reasons.get(why) || 0) + 1);
      return !pass || has('all') || words.length;
    });
    queue[p].sort((a, b) => secondsOf(p, b.slug) - secondsOf(p, a.slug));
  }
  const count = new Set(Object.values(queue).flat()).size;
  if (count) {
    const minutes = Math.ceil(Math.max(...platforms.map((p) => queue[p].reduce((s, f) => s + secondsOf(p, f.slug), 0))) / 60);
    say(`${count} of ${flows.length} tests to run on ${platforms.map((p) => PHONES[p]).join(' and ')}, about ${minutes} minutes.`);
    if (!has('all') && !words.length) for (const [why, n] of [...reasons].sort((a, b) => b[1] - a[1]).slice(0, 5)) say(`  because ${why}${n > 1 ? ` (${n})` : ''}`);
  } else say('No phone test is needed: everything your change can affect already passed on this code.');
  if (has('plan')) return platforms.forEach((p) => queue[p].forEach((f) => say(`  ${PHONES[p]}: ${f.name}`)));

  const lint = lintPassed(code)
    ? { ok: true }
    : Promise.all(['lint/run.mjs', 'addresses.mjs'].map((f) => run(NODE('node'), [path.join(HERE, f)], { allowFail: true }))).then((all) => {
        const bad = all.filter((r) => r.code);
        if (!bad.length) saveLint(code);
        return { ok: !bad.length, output: bad.map((r) => r.output).join('\n') };
      });
  const before = mainCode();
  const results = [];
  if (count) {
    fs.rmSync(OUT, { recursive: true, force: true });
    fs.mkdirSync(OUT, { recursive: true });
    const early = await Promise.race([lint, wait(30000)]);
    if (early?.ok === false) return fail(`Lint found new problems, so the phones were not started.\n${early.output}`);
    const { stayAwake } = await import('./lib/phones.mjs');
    stayAwake();
    await Promise.all(
      platforms.filter((p) => queue[p].length).map((p) =>
        onPhone(p, queue[p], code, before, results).catch((e) => results.push({ ok: false, name: 'starting the phone', platform: p, error: say(`✗ ${PHONES[p]}: ${e.stack}`) }))
      )
    );
    fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results.map(({ runs, requests, ...r }) => r), null, 1));
  }
  report(code, before, flows, results, await lint);
}

let warned = false;
async function onPhone(platform, queue, code, before, results) {
  const { testApp } = await import('./lib/bundle.mjs');
  const { openLane, runFlow } = await import('./lib/lane.mjs');
  const app = await testApp(platform);
  const ready = async () => {
    // An emulator that is just switching off is still on the list for a moment. The second try starts a new one.
    const lane = await openLane(platform, app).catch(() => openLane(platform, app));
    // On a busy Mac Android covers the app with "System UI isn't responding". That is about the Mac, not about the app.
    if (platform === 'android') await lane.phone.shell('settings', 'put', 'global', 'hide_error_dialogs', '1');
    return lane;
  };
  let lane = await ready();
  try {
    for (const f of queue) {
      if (hot() && !warned) {
        say('The Mac is hot and has slowed itself down, so this takes about three times as long. Lid open, power cable in, and it speeds up again.');
        warned = true;
      }
      let r = await runFlow(lane, f);
      if (!r.ok) {
        const first = r.error;
        // A phone that stopped answering is started again; a real mistake fails twice.
        if (/did not answer|driver|device/i.test(first)) {
          await lane.close().catch(() => {});
          lane = await ready();
        }
        r = await runFlow(lane, f);
        if (r.ok) r.shaky = first.split('\n')[0];
      }
      results.push(r);
      if (r.ok) await keep(platform, f, r, code, before, () => runFlow(lane, f));
      if (r.ok && !r.known && !process.env.E2E_DAY && (platform === 'ios' || f.options.only)) r.asked = await saveRequests(lane, f, r.requests).catch((e) => say(`    (its requests were not saved: ${e.message.split('\n')[0]})`));
      say(`${r.known ? '!' : r.ok ? (r.shaky ? '~' : '✓') : '✗'} ${PHONES[platform].padEnd(7)} ${f.name}  ${r.seconds}s${r.looks?.length ? `  looks different: ${r.looks.map((l) => l.label).join(', ')}` : ''}${r.shaky ? `  only passed the second time: ${r.shaky}` : ''}${r.known ? `  known: ${r.known}` : ''}`);
      if (!r.ok) say(`${r.error.split('\n').map((l) => `    ${l}`).join('\n')}${r.see ? `\n    ${r.see}` : ''}`);
    }
  } finally {
    await lane.close().catch(() => {});
  }
}

/** Remembers a pass, and compares its pictures with the ones from before. */
async function keep(platform, f, r, code, before, again) {
  const { uses, missing } = usedBy(code, Object.keys(r.runs).filter((id) => !id.includes('?ctx='))) /* expo-router's list of screens is no file */;
  if (missing.length) say(`    (unknown functions: ${missing.slice(0, 3).join(', ')})`);
  const old = earlier(before, code, platform, f);
  const pictures = path.join(CACHE, 'pictures', platform, `${f.slug}-${Date.now()}`);
  const second = path.join(OUT, 'again', platform);
  const shots = takeOver(platform, f, pictures);
  const different = (second) =>
    shots.flatMap((label) => {
      const drawn = path.join(OUT, 'looks', `${platform}--${f.slug}--${label}.png`);
      fs.mkdirSync(path.dirname(drawn), { recursive: true });
      const now = path.join(pictures, `${label}.png`);
      const known = old.map((p) => p.pictures && path.join(p.pictures, `${label}.png`)).filter((x) => x && fs.existsSync(x));
      const shares = known.map((was) => compare(was, now, drawn, second && fs.existsSync(path.join(second, `${label}.png`)) ? path.join(second, `${label}.png`) : undefined));
      if (!shares.every(Boolean)) fs.rmSync(drawn, { force: true });
      return shares.length && shares.every(Boolean) ? [{ label, share: Math.min(...shares), see: drawn }] : [];
    });
  r.looks = different();
  // A time on the screen differs in every run. A second run shows what is only that.
  if (r.looks.length && (await again()).ok) {
    takeOver(platform, f, second);
    r.looks = different(second);
  }
  // The same steps should not make the app work much harder: a list that draws every row again for each letter typed feels slow on a cheap phone.
  const were = (id) => Math.max(0, ...old.map((p) => p.runs?.[id] ?? 0)) || undefined;
  r.harder = Object.entries(r.runs).filter(([id, n]) => n > 300 && n > 2 * (were(id) ?? n)).map(([id, n]) => ({ id, n, was: were(id) })).sort((a, b) => b.n - a.n);
  if (process.env.E2E_DAY) return; // another day is an extra look, not the normal check
  savePass(platform, f, {
    when: new Date().toISOString(), everything: code.everything, test: code.files[f.file].rest, uses, runs: r.runs, seconds: r.seconds,
    looks: r.looks, harder: r.harder?.length ? r.harder : undefined, pictures: fs.existsSync(pictures) ? pictures : null, shaky: r.shaky
  });
}

/** Moves the pictures of the last run to this folder, and says which there are. */
function takeOver(platform, f, to) {
  const from = path.join(OUT, 'pictures', platform);
  const files = fs.existsSync(from) ? fs.readdirSync(from).filter((x) => x.startsWith(`${f.slug}--`)) : [];
  if (files.length) fs.mkdirSync(to, { recursive: true });
  return files.map((file) => {
    const label = file.slice(f.slug.length + 2, -4);
    fs.renameSync(path.join(from, file), path.join(to, `${label}.png`));
    return label;
  });
}

const everRan = (code, flows) => new Set(flows.flatMap((f) => Object.keys(PHONES).flatMap((p) => Object.keys(passOf(code, p, f).pass?.runs || {}))));

function untested(code, flows) {
  const ran = everRan(code, flows);
  const never = Object.entries(code.files).map(([f, x]) => [f, x.functions.filter((y) => !y.ui && !ran.has(`${f}#${y.name}`))]).filter(([, x]) => x.length);
  const total = Object.values(code.files).reduce((s, x) => s + x.functions.filter((y) => !y.ui).length, 0);
  for (const [f, x] of never.sort((a, b) => b[1].length - a[1].length)) say(`${f}\n${x.map((y) => `    ${y.line}  ${y.name}`).join('\n')}`);
  say(`${total - never.reduce((s, [, x]) => s + x.length, 0)} of ${total} functions ran in some test.`);
}

function report(code, before, flows, results, linted) {
  const bad = results.filter((r) => !r.ok);
  const looks = [...new Set(results.flatMap((r) => (r.looks || []).map((l) => l.see)))];
  const shaky = results.filter((r) => r.shaky);
  if (!linted.ok) say(`\nLint found new problems:\n${linted.output}`);
  if (before) {
    const ran = everRan(code, flows);
    const loose = changedFunctions(code, before).filter((x) => x.file.startsWith('src/') && !x.ui && !ran.has(`${x.file}#${x.name}`));
    if (loose.length) say(`\nYou changed these, but no test runs them:\n${loose.slice(0, 15).map((x) => `  ${x.file}:${x.line}  ${x.name}`).join('\n')}${loose.length > 15 ? `\n  and ${loose.length - 15} more` : ''}`);
  }
  forgetRequests(flows);
  if (results.some((r) => r.asked)) say(`\nThe app now asks the server something new. Commit ${requestsFolder} together with your change.`);
  if (shaky.length) say(`\nOnly passed the second time. Look at these before they become real: ${shaky.map((r) => r.name).join(', ')}`);
  if (looks.length) say(`\n${looks.length} screens look different. Before is on the left, now on the right:\n${looks.map((l) => `  ${l}`).join('\n')}\nIf that is what you wanted: npm run check -- --looks-right`);
  const harder = results.flatMap((r) => (r.harder || []).map((h) => ({ ...h, in: `${r.name} (${PHONES[r.platform]})` })));
  if (harder.length) say(`\nThe app works much harder than before, which members feel as lag:\n${harder.slice(0, 10).map((h) => `  ${h.id.replace('#', '  ')} ran ${h.n} times, was ${h.was}: ${h.in}`).join('\n')}\nIf that cannot be helped: npm run check -- --looks-right`);
  const left = Object.keys(PHONES).flatMap((p) => flows.filter((f) => runsOn(f, p) && !passOf(code, p, f).pass));
  if (bad.length) return fail(`\n${bad.length} failed: ${bad.map((r) => `${r.name} (${PHONES[r.platform]})`).join(', ')}\nPictures and steps: ${path.join(OUT, 'failures')}`);
  if (!linted.ok) return fail('');
  if (left.length) return say(`\nPassed. Run npm run check for the other ${left.length} before you push.`);
  if (isRelease('HEAD') && !Object.keys(PHONES).every((p) => speedPassed(code, p))) return say('\nPassed. The version number changed, so this also needs: npm run speed');
  if (looks.length || harder.length) return say('\nPassed. Accept what is different, or change it, then this code can be pushed.');
  say('\nPassed. This code can be pushed.');
  tellIfPushed();
}

for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(130));
await main().catch((e) => fail(e.stack));
process.exit(process.exitCode || 0);
