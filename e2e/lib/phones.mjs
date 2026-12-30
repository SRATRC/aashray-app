// The two test phones on this Mac: an iPhone simulator and an Android emulator. Started without a window, and put back
// the way they were found.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CACHE, busy, run, say, wait } from './common.mjs';

/** Not the real app's name, so the one you are working on stays installed next to it. */
export const APP_ID = 'org.vitraagvigyaan.aashray.e2e';
const SDK = process.env.ANDROID_HOME || path.join(os.homedir(), 'Library/Android/sdk');
const ADB = path.join(SDK, 'platform-tools/adb');
const sh = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 28 });

export async function startPhone(platform) {
  return platform === 'ios' ? iphone() : android();
}

/** Always the same phone, because pictures of two different phones cannot be compared. The newest and largest is picked the first time. */
function theIphone() {
  const wanted = process.env.E2E_IPHONE;
  const all = Object.entries(JSON.parse(sh('xcrun', ['simctl', 'list', 'devices', 'available', '-j'])).devices)
    .flatMap(([system, list]) => list.filter((d) => /^iPhone/.test(d.name)).map((d) => ({ ...d, system: Number(system.match(/iOS-(\d+)/)?.[1] || 0) })));
  const file = path.join(CACHE, 'iphone');
  const last = fs.existsSync(file) && fs.readFileSync(file, 'utf8');
  const model = (d) => Number(d.name.match(/\d+/)?.[0] || 0) + (/Max/.test(d.name) ? 0.5 : 0);
  const phone = wanted ? all.find((d) => d.udid === wanted || d.name === wanted) : all.find((d) => d.udid === last) || all.sort((a, b) => b.system - a.system || model(b) - model(a))[0];
  if (!phone) throw new Error(wanted ? `There is no iPhone simulator called ${wanted}.` : 'No iPhone simulator on this Mac. Add one in Xcode: Settings > Components.');
  if (!wanted) fs.writeFileSync(file, phone.udid);
  return phone;
}

async function iphone() {
  const phone = theIphone();
  const id = phone.udid;
  const started = phone.state !== 'Booted';
  if (started) sh('xcrun', ['simctl', 'boot', id]);
  await run('xcrun', ['simctl', 'bootstatus', id]);
  return {
    platform: 'ios', id, name: phone.name,
    install: async (app) => {
      await run('xcrun', ['simctl', 'install', id, app]);
    },
    launch: () => run('xcrun', ['simctl', 'launch', '--terminate-running-process', id, APP_ID]),
    pid: async () => sh('xcrun', ['simctl', 'spawn', id, 'launchctl', 'list']).split('\n').find((l) => l.includes(APP_ID)).split('\t')[0],
    release: async () => started && run('xcrun', ['simctl', 'shutdown', id], { allowFail: true })
  };
}

/** False when Android itself has died on a running emulator, which happens on a very busy Mac. A minute is enough to finish a start. */
async function alive(id) {
  for (let i = 0; i < 30; i++) {
    try {
      if (/package:/.test(execFileSync(ADB, ['-s', id, 'shell', 'pm', 'path', 'android'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 10_000 }))) return true;
    } catch {
      // not yet
    }
    await wait(2000);
  }
  return false;
}

async function android() {
  const online = () => sh(ADB, ['devices']).split('\n').filter((l) => /\tdevice$/.test(l)).map((l) => l.split('\t')[0]);
  const find = () => online().find((d) => d.startsWith('emulator-'));
  let id = find();
  let emulator;
  if (id && !(await alive(id))) {
    say('The Android emulator is on, but Android on it has stopped. Restarting it.');
    sh(ADB, ['-s', id, 'emu', 'kill']);
    for (let i = 0; find() && i < 30; i++) await wait(1000);
    await wait(3000);
    id = undefined;
  }
  if (!id) {
    const names = sh(path.join(SDK, 'emulator/emulator'), ['-list-avds']).split('\n').filter((l) => l && !/\s/.test(l));
    const name = names.find((n) => n === process.env.E2E_ANDROID) || names.find((n) => /test/i.test(n)) || names[0];
    if (!name) throw new Error('No Android emulator on this Mac. Add one in Android Studio: Device Manager.');
    const log = fs.openSync(path.join(CACHE, 'emulator.log'), 'w');
    // With the 2 GB a new emulator gets, Android runs out of memory after an hour of tests and dies.
    emulator = spawn(path.join(SDK, 'emulator/emulator'), ['-avd', name, '-memory', '3072', '-no-window', '-no-audio', '-no-boot-anim', '-no-snapshot'], { stdio: ['ignore', log, log], detached: true });
    emulator.unref();
    for (let i = 0; !id; i++) {
      if (i > 180) throw new Error(`The Android emulator did not start (${CACHE}/emulator.log).`);
      await wait(1000);
      id = find();
    }
  }
  // A busy Mac can lose the emulator for a moment. It comes back by itself.
  const adb = (...args) => {
    for (let i = 0; ; i++) {
      try {
        return sh(ADB, ['-s', id, ...args]);
      } catch (e) {
        if (i > 20 || !/offline|not found|closed|Can't find service/.test(`${e.stderr}`)) throw e;
        execFileSync('sleep', ['2']);
      }
    }
  };
  for (let i = 0; ; i++) {
    if (adb('shell', 'getprop', 'sys.boot_completed').trim() === '1' && /package:/.test(adb('shell', 'pm', 'path', 'android'))) break;
    if (i > 180) throw new Error('The Android emulator did not finish starting.');
    await wait(1000);
  }
  // Animations off: a test waits for what is on the screen, not for things to stop moving.
  for (const s of ['window_animation_scale', 'transition_animation_scale', 'animator_duration_scale']) adb('shell', 'settings', 'put', 'global', s, process.env.E2E_ANIMATIONS || '0');
  return {
    platform: 'android', id, name: 'Android emulator',
    install: async (apk) => {
      const r = await run(ADB, ['-s', id, 'install', '-r', '-d', apk], { allowFail: true });
      if (/INSTALL_FAILED/.test(r.output)) {
        await run(ADB, ['-s', id, 'uninstall', APP_ID], { allowFail: true });
        await run(ADB, ['-s', id, 'install', apk]);
      }
      adb('shell', 'pm', 'grant', APP_ID, 'android.permission.POST_NOTIFICATIONS');
    },
    /** The back gesture from the edge, as a member does it: it only hides the keyboard. A back or escape key sent from here would close a pop-up with it. */
    closeKeyboard: async () => {
      const shown = () => /true/.test(adb('shell', 'dumpsys input_method | grep -m1 mInputShown || true'));
      if (!shown()) return wait(300);
      const [w, h] = adb('shell', 'wm', 'size').match(/(\d+)x(\d+)\s*$/).slice(1).map(Number);
      adb('shell', 'input', 'swipe', '2', `${Math.round(h * 0.375)}`, `${Math.round(w * 0.46)}`, `${Math.round(h * 0.375)}`, '150');
      await wait(500 * busy());
      if (shown()) adb('shell', 'input', 'keyevent', '111'); // a phone with three buttons has no such gesture
      await wait(300);
    },
    app: APP_ID,
    pid: async () => adb('shell', 'pidof', APP_ID).trim(),
    shell: (...args) => run(ADB, ['-s', id, 'shell', ...args], { allowFail: true }),
    /** Runs a program from this Mac on the phone, as the app itself, because only the app may touch the app. */
    asApp: (program, command) => {
      adb('push', program, '/data/local/tmp/e2e-program');
      const [name] = command.split(' ');
      adb('shell', `cat /data/local/tmp/e2e-program | run-as ${APP_ID} sh -c 'cat > ./${name}; chmod 700 ./${name}'`);
      return spawn(ADB, ['-s', id, 'shell', `run-as ${APP_ID} ./${command}`], { stdio: 'ignore' });
    },
    /** Makes an address on the phone lead to this Mac. */
    connect: (onPhone, onMac) => adb('reverse', `tcp:${onPhone}`, `tcp:${onMac}`),
    launch: async () => {
      adb('shell', 'am', 'force-stop', APP_ID);
      adb('shell', 'am', 'start', '-n', `${APP_ID}/${APP_ID.replace('.e2e', '')}.MainActivity`);
    },
    release: async () => {
      for (const s of ['window_animation_scale', 'transition_animation_scale', 'animator_duration_scale']) adb('shell', 'settings', 'put', 'global', s, '1');
      adb('reverse', '--remove-all');
      if (emulator) adb('emu', 'kill');
    }
  };
}

/** Both phones need the Mac awake; closing the lid stops them. */
export function stayAwake() {
  const p = spawn('caffeinate', ['-ims', '-w', String(process.pid)], { stdio: 'ignore', detached: true });
  p.unref();
  say('Keeping the Mac awake while the phones run.');
}
