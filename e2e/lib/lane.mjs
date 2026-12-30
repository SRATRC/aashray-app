// One phone with its own backend and database. Runs tests on it one after the other.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { OUT, ROOT, say, wait } from './common.mjs';
import { startDriver } from './driver.mjs';
import { person } from './flow.mjs';
import { startPhone } from './phones.mjs';

// The app always asks for these two addresses; each phone is connected to its own pair on this Mac.
const APP_PORTS = [9000, 9005];
const MAC_PORT = { ios: 9000, android: 9040 };

export const BACKEND = [process.env.AASHRAY_BACKEND, '../aashray-backend', '../ci-be'].filter(Boolean).map((p) => path.resolve(ROOT, p)).find((p) => fs.existsSync(path.join(p, 'e2e/stack.mjs')));

/** Every test starts on the same made-up day, so pictures and dates can be compared. E2E_DAY=2027-03-31 or E2E_DAY=today changes it. */
const startOf = (time = '10:00') => {
  const day = process.env.E2E_DAY === 'today' ? new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10) : process.env.E2E_DAY || '2027-01-12';
  return Date.parse(`${day}T${time}:00+05:30`) - Date.now();
};

export async function openLane(platform, app, { fingers = true } = {}) {
  if (!BACKEND) throw new Error('Put aashray-backend next to this project, or set AASHRAY_BACKEND to its folder.');
  const port = MAC_PORT[platform];
  const { startStack } = await import(pathToFileURL(path.join(BACKEND, 'e2e/stack.mjs')).href);
  const lane = { platform, clock: startOf(), steps: [], problems: [], runs: new Map(), earlier: new Map(), next: null };
  const [phone, stack] = await Promise.all([startPhone(platform), startStack({ port, clockOffset: lane.clock, picture: `http://localhost:${APP_PORTS[1]}/face.png` })]);
  Object.assign(lane, { phone, stack, world: stack.world });
  const link = await answerTheApp(lane, port + 5);
  if (phone.connect) {
    phone.connect(APP_PORTS[0], port);
    phone.connect(APP_PORTS[1], port + 5);
  }
  await phone.install(app);
  if (fingers) lane.driver = await startDriver(phone);
  lane.launch = () => ((lane.started = false), (lane.earlier = new Map(lane.runs)), phone.launch()); // the app counts from zero again
  lane.api = async (method, address, body, headers) => {
    const r = await fetch(`${stack.url}/api/v1${address}`, { method, headers: { 'content-type': 'application/json', ...headers }, ...(body && { body: JSON.stringify(body) }) });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  lane.close = async () => {
    lane.driver?.stop();
    link.close();
    await Promise.all([stack.stop(), phone.release()]);
  };
  return lane;
}

/** Runs one test from a clean start. Returns what happened. */
export async function runFlow(lane, f) {
  const started = Date.now();
  const result = { flow: f.slug, name: f.name, platform: lane.platform };
  const me = (lane.person || person)(lane);
  try {
    await begin(lane, f, me);
    await f.body(me);
    await wait(500); // the last marks and problems are on their way
    const { refused } = await lane.stack.control('GET /sent');
    for (const r of refused || []) lane.problems.push({ kind: 'outside', text: `the backend tried to reach ${typeof r === 'string' ? r : JSON.stringify(r)}` });
    const allowed = f.options.expected || /^$/;
    const bad = lane.problems.filter((p) => (p.kind !== 'console' || /TypeError|ReferenceError|Cannot read|is not a function|Maximum update/.test(p.text)) && !allowed.test(`${p.kind} ${p.text}`));
    if (bad.length) throw Object.assign(new Error(`Everything looked right, but behind the scenes:\n${bad.map((p) => `  ${p.kind}: ${p.text.split('\n').slice(0, 3).join(' | ')}`).join('\n')}`), { stack: '' });
    result.ok = true;
  } catch (e) {
    result.ok = false;
    result.error = e.stack ? `${e.message}\n${e.stack.split('\n').filter((l) => /flows\//.test(l)).join('\n')}` : e.message;
    result.problems = lane.problems;
    const base = path.join(OUT, 'failures', `${lane.platform}--${f.slug}`);
    fs.mkdirSync(path.dirname(base), { recursive: true });
    await lane.driver.picture().then((p) => fs.writeFileSync(`${base}.png`, p)).catch(() => {});
    const screen = await lane.driver.screen().catch(() => null);
    fs.writeFileSync(`${base}.txt`, [`${f.name} (${lane.platform})`, '', 'Steps:', ...lane.steps.map((s) => `  ${s}`), '', result.error, '', 'Problems:', ...lane.problems.map((p) => `  ${p.kind}: ${p.text}`), '', `Backend log: ${lane.stack.log}`, '', 'On the screen:', words(screen)].join('\n'));
    result.see = `${base}.png`;
  }
  if (f.options.known) {
    if (result.ok) Object.assign(result, { ok: false, error: `This was a known fault (${f.options.known}) and now it works. Remove "known" from the test.` });
    else Object.assign(result, { ok: true, known: f.options.known });
  }
  result.requests = await lane.stack.control('GET /record').catch(() => []);
  result.runs = Object.fromEntries(lane.runs);
  result.seconds = Math.round((Date.now() - started) / 1000);
  return result;
}

/** The world as new, the app signed in and just started. */
export async function begin(lane, f, me) {
  const { as = 'asha', at, time, before } = f.options;
  Object.assign(lane, { steps: [], problems: [], runs: new Map(), slug: f.slug, clock: startOf(time) });
  await lane.stack.control('POST /reset');
  await lane.stack.control('POST /record');
  if (time) await lane.stack.control('POST /clock', { at: time });
  if (before) await before(me);
  lane.next = { storage: as ? await signedIn(lane, as) : {}, at };
  await lane.launch();
}

/** What the app keeps after signing in, taken from a real sign-in. */
async function signedIn(lane, who) {
  const { phone } = lane.world.people[who];
  const { status, body } = await lane.api('POST', '/client/verifyAndLogin', { mobno: phone, password: lane.world.password, token: null });
  if (status !== 200) throw new Error(`${who} could not sign in: ${body?.message}`);
  return { 'auth-store': JSON.stringify({ state: { user: body.data }, version: 0 }) };
}

/** The screen in words, once each, without the calendar grid and the status bar. */
export function words(screen) {
  const out = new Set();
  const read = (n) => {
    const text = (n.txt || n.a11y || n.hint || '').trim();
    const id = (n.rid || '').replace(/^undefined\./, '');
    const top = Number(n.b?.match(/,(\d+)/)?.[1] || 0);
    const noise = /^(header|container|assets|Toolbar|weekNumber)|^\d+%$/.test(id || text) || /^(Toolbar|\d+%|Vertical|Horizontal)/.test(text) || (/^day_/.test(id) && !/(-01|-15)$/.test(id));
    if ((text || id) && !noise && top > 30) out.add(`  ${text}${id && id !== text ? ` [${id}]` : ''}`);
    (n.c || []).forEach(read);
  };
  [screen?.elements ?? screen].flat().filter(Boolean).forEach(read);
  return [...out].join('\n');
}

const FACE = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGO8c+cOAwMDEwMDAwMDAwAkBgMBmjCi+wAAAABJRU5ErkJggg==', 'base64');

function answerTheApp(lane, port) {
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => (body += d));
    req.on('end', async () => {
      const send = (x) => res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(x));
      const data = body && req.headers['content-type']?.includes('json') ? JSON.parse(body) : {};
      switch (req.url) {
        case '/start': {
          const { storage = null, at } = lane.next || {};
          lane.next = null;
          lane.started = true;
          return send({ storage, at, clock: lane.clock });
        }
        case '/hits': for (const [id, n] of data.runs) lane.runs.set(id, (lane.earlier.get(id) || 0) + n); return send({});
        case '/problem': lane.problems.push(data); return send({});
        case '/pay': return send(await lane.stack.control('POST /pay', { orderId: data.orderId, status: data.status }).catch((e) => ({ error: e.message })));
        case '/speed/steps': { const job = lane.job || {}; lane.job = null; return send(job); }
        case '/speed/row': case '/speed/sum': case '/speed/done': lane.measured?.(req.url.slice(7), data); return send({});
        case '/face.png': return res.writeHead(200, { 'content-type': 'image/png' }).end(FACE);
        default: return res.writeHead(404).end();
      }
    });
  });
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok(server)));
}
