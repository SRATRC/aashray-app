// Small things every part of the checks needs.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ROOT = path.resolve(HERE, '..');
/** Builds, results and pictures are kept outside the project, shared by all its copies on this Mac. */
export const CACHE = path.join(process.env.AASHRAY_E2E_CACHE || path.join(os.homedir(), '.cache/aashray-e2e'), 'app');
export const OUT = path.join(HERE, '.out');
fs.mkdirSync(CACHE, { recursive: true });
fs.mkdirSync(OUT, { recursive: true });

export const say = (text) => console.log(text);
export const hash = (...parts) => {
  const h = crypto.createHash('sha1');
  for (const p of parts) h.update(p).update('\0');
  return h.digest('hex').slice(0, 16);
};
export const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 }).trim();
export const lines = (text) => text.split('\n').filter(Boolean);

/** Every file of the project as it is now: committed, changed and new ones, without the ignored ones. */
export const trackedFiles = () =>
  [...new Set(lines(git('ls-files', '--cached', '--others', '--exclude-standard')))].filter((f) => fs.existsSync(path.join(ROOT, f)) && fs.statSync(path.join(ROOT, f)).isFile());

/** The app is built with Node 22, so the checks use that one even when another is the default on this Mac. */
export const NODE = (tool) => {
  const wanted = fs.existsSync(path.join(ROOT, 'eas.json')) ? JSON.parse(fs.readFileSync(path.join(ROOT, 'eas.json'))).build.production.node.split('.')[0] : '22';
  if (process.versions.node.split('.')[0] === wanted) return path.join(path.dirname(process.execPath), tool);
  const all = path.join(os.homedir(), '.nvm/versions/node');
  const found = fs.existsSync(all) && fs.readdirSync(all).filter((v) => v.startsWith(`v${wanted}.`)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).pop();
  if (!found) throw new Error(`Node ${wanted} is needed for the app. Install it with: nvm install ${wanted}`);
  return path.join(all, found, 'bin', tool);
};

/** Runs a program. Its output goes to `log` when given; a failure shows the last lines. */
export function run(command, args, { cwd = ROOT, env = process.env, log, sync, quiet = true, allowFail, onLine } = {}) {
  if (sync) return spawnSync(command, args, { cwd, env, stdio: 'inherit' });
  return new Promise((ok, fail) => {
    const child = spawn(command, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
    let tail = '';
    const file = log && fs.createWriteStream(log, { flags: 'a' });
    const take = (chunk) => {
      tail = (tail + chunk).slice(-20000);
      file?.write(chunk);
      if (!quiet) process.stdout.write(chunk);
      if (onLine) for (const l of String(chunk).split('\n')) if (l.trim()) onLine(l);
    };
    child.stdout.on('data', take);
    child.stderr.on('data', take);
    child.on('error', fail);
    child.on('close', (code) => {
      file?.end();
      if (code && !allowFail) fail(new Error(`${path.basename(command)} ${args.slice(0, 3).join(' ')} failed${log ? ` (${log})` : ''}:\n${tail.split('\n').filter((l) => /error|fail|cannot|missing/i.test(l)).slice(-12).join('\n') || tail.slice(-1500)}`));
      else ok({ code, output: tail });
    });
  });
}

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let heat = { at: 0, level: 0 };
/** 0 or 1 is fine. From 2 on the Mac is so hot that it switches cores off and halves the speed of the rest. */
export function hot() {
  if (Date.now() - heat.at > 30_000) {
    const { stdout } = spawnSync('notifyutil', ['-g', 'com.apple.system.thermalpressurelevel'], { encoding: 'utf8' });
    heat = { at: Date.now(), level: Number(stdout?.trim().split(' ').pop()) || 0 };
  }
  return heat.level > 1;
}
/** How much slower than usual the phones are now, from 1 to 4, because of other work or heat. The tests wait that much longer. */
export const busy = () => Math.min(4, Math.max(hot() ? 3 : 1, os.loadavg()[0] / os.cpus().length));
