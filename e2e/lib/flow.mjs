// How a test of the app is written. A test acts like a member: it looks for words on the screen and taps them.
//   flow('Pays for a stay', { as: 'asha' }, async ({ tap, see, db, world }) => { … });
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { OUT, busy, wait } from './common.mjs';

export { assert };
export const flows = [];
/**
 * as      who is signed in (a name from the backend's e2e/world.mjs); null starts at the sign-in screen
 * at      the address the app starts on, for example '/wifi'; without it the app starts at home
 * time    the time in India, for example '19:45'; without it 10:00
 * before  what to change in the database first: ({ db, world }) => …
 * known   a fault the app has today, in plain words: the test must fail until someone fixes it
 * expected  problems behind the scenes this test causes on purpose, for example /server 500/
 * only    'ios' or 'android' when the other phone cannot do this at all
 */
export const flow = (name, options, body) => flows.push({ name, options, body, file: flow.file });

const exact = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// An iPhone reads a card as one text: "pending checkin, Paid, 14th January". 'Paid' finds that too, but never a tab of the bottom bar.
/** 'Pay Now' is exactly that text; /pay/ is any text containing it; { id: 'day_2027-01-14' } is a test id. */
const find = (target) => {
  if (typeof target === 'string') return { text: `(?s)(?!.*, tab, \\d)(.*, )?${exact(target)}(, .*)?` };
  if (target instanceof RegExp) return { text: `(?s)${target.source.startsWith('^') ? '' : '.*'}(${target.source.replace(/^\^|\$$/g, '')})${target.source.endsWith('$') ? '' : '.*'}` };
  const { text, id, below, above, near, ...rest } = target;
  return {
    ...rest,
    ...(text && find(text)), ...(id && { id: typeof id === 'string' ? exact(id) : `.*${id.source}.*` }),
    ...(below && { below: find(below) }), ...(above && { above: find(above) }), ...(near && { rightOf: find(near) })
  };
};

export function person(lane) {
  const { driver, phone, stack } = lane;
  const ios = phone.platform === 'ios';
  const say = (what) => {
    const now = Date.now();
    if (lane.steps.length && lane.last) lane.steps[lane.steps.length - 1] += `  (${((now - lane.last) / 1000).toFixed(1)} s)`;
    lane.last = now;
    lane.steps.push(what);
  };
  const name = (t) => (typeof t === 'string' ? t : t instanceof RegExp ? String(t) : JSON.stringify(t, (_, v) => (v instanceof RegExp ? String(v) : v)));
  // On a busy Mac everything on the phone takes longer, so every limit moves along.
  const longer = (x) => (Array.isArray(x) ? x.map(longer) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, /timeout/i.test(k) && v > 0 ? Math.round(v * busy()) : longer(v)])) : x);
  const act = async (what, steps) => {
    say(what);
    try {
      await driver.run(longer(steps));
    } catch (e) {
      throw Object.assign(new Error(`${what}: ${e.message.split('\n')[0]}`), { stack: '' });
    }
  };
  // Animations are off on Android, so there is little to wait for after a tap; the next step waits for what it needs.
  const touch = (t) => ({ tapOn: { ...find(t), retryTapIfNoChange: false, ...(!ios && { waitToSettleTimeoutMs: 400 }) } });
  const shown = (t, timeout = 15000) => ({ extendedWaitUntil: { visible: find(t), timeout } });
  const me = {
    ios, assert, world: lane.world, wait: (ms) => wait(ms * busy()),
    /** The day this many days from today in India, as 2027-01-14. */
    day: (n = 0) => new Date(Date.parse(`${lane.world.today}T00:00:00Z`) + n * 86400e3).toISOString().slice(0, 10),

    tap: (t, { times = 1 } = {}) => act(`tap ${name(t)}`, [shown(t), ...Array(times).fill(touch(t))]),
    /** Picks a day in the calendar on the screen, counted from today, and turns the page when needed. */
    pick: async (n) => {
      const id = `day_${me.day(n)}`;
      for (let i = 0; i < 12 && !(await driver.has(id)); i++) await driver.run([{ tapOn: { id: '.*rightArrow.*' } }]);
      await me.tap({ id: new RegExp(id) });
    },
    /** Goes to a page of the bar at the bottom: Home, Book Now, Bookings, Profile. */
    tab: (t) => me.tap(ios ? new RegExp(`^${t}, tab, `) : new RegExp(`^.{0,3}, ${t}$`)),
    /** Taps the icon at the right end of the row with this text, such as the plus of an add-on. The icons have no name. */
    tapIcon: async (t, x = 90) => {
      await me.see(t);
      let { y } = await driver.where(t);
      if (y > 85) {
        await me.reach(t);
        ({ y } = await driver.where(t));
      }
      await act(`tap the icon next to ${t}`, [{ tapOn: { point: `${x}%,${y}%` } }]);
    },
    /** Taps twice as fast as a finger can, to check that nothing happens twice. */
    tapTwice: (t) => act(`tap twice ${name(t)}`, [shown(t), { doubleTapOn: { ...find(t), delay: 60 } }]),
    see: (...all) => act(`see ${all.map(name).join(', ')}`, all.map((t) => shown(t))),
    gone: (...all) => act(`do not see ${all.map(name).join(', ')}`, all.map((t) => ({ extendedWaitUntil: { notVisible: find(t), timeout: 8000 } }))),
    /** Scrolls to a button and taps it. Use it for what may be below the fold on a smaller phone. */
    press: async (t) => {
      const bar = await me.reach(t);
      await me.tap(bar ? { ...(typeof t === 'object' && !(t instanceof RegExp) ? t : { text: t }), above: bar } : t);
    },
    /** Scrolls until this can be seen, clear of the bar at the bottom. */
    reach: async (t, { up } = {}) => {
      const bar = (await driver.has(ios ? 'Home, tab, 1' : ', Profile"')) && (ios ? /^Home, tab, / : /^.{0,3}, Home$/);
      await act(`scroll to ${name(t)}`, [{ scrollUntilVisible: { element: { ...find(t), ...(bar && { above: find(bar) }) }, direction: up ? 'UP' : 'DOWN', timeout: 25000, speed: 60, visibilityPercentage: 100, centerElement: false } }]);
      return bar;
    },
    type: (t, text) => act(`type "${text}" in ${name(t)}`, [shown(t), touch(t), { inputText: String(text) }]),
    clear: (t, letters = 40) => act(`clear ${name(t)}`, [touch(t), { eraseText: letters }]),
    /** Puts the keyboard away. */
    done: () => (ios ? act('close the keyboard', [{ pressKey: 'Enter' }]) : lane.phone.closeKeyboard()),
    /** The back button of Android, or the swipe from the edge on an iPhone. */
    back: () => act('go back', [ios ? { swipe: { start: '1%,50%', end: '90%,50%', duration: 250 } } : { pressKey: 'back' }]),
    swipe: (start, end, duration = 300) => act(`swipe ${start} to ${end}`, [{ swipe: { start, end, duration } }]),
    pull: () => act('pull down to refresh', [{ swipe: { start: '50%,35%', end: '50%,85%', duration: 500 } }]),
    /** Any Maestro steps, for the rare thing the words above cannot say. */
    steps: (...steps) => act('steps', steps),
    /** Closes the app and starts it again, still signed in. */
    restart: async (at) => {
      // Only once the app has kept who is signed in; closed before that, it would forget.
      for (let i = 0; !lane.started && i < 600; i++) await wait(100);
      await wait(1000);
      say('restart the app');
      lane.next = { storage: null, at };
      await lane.launch();
    },
    /** Keeps a picture of the screen. The same screen is compared with the main branch's later. */
    picture: async (label) => {
      say(`picture ${label}`);
      const file = path.join(OUT, 'pictures', phone.platform, `${lane.slug}--${label.replace(/\W+/g, '-')}.png`);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, await driver.picture());
    },

    db: (sql, values) => stack.control('POST /sql', { sql, values }),
    sent: () => stack.control('GET /sent'),
    /** Calls the backend the way a staff member's or another member's app would. */
    api: (...a) => lane.api(...a),
    /** 'down' refuses everything, 'slow' waits { ms }, 'hang' never answers, 'up' is normal. { match } limits it to some addresses. */
    network: (mode, more = {}) => stack.control('POST /network', { mode, ...more }),
    /** Moves the backend's clock. The phone follows the next time the app starts. */
    later: async (move) => {
      const before = Date.now();
      const { now } = await stack.control('POST /clock', move);
      lane.clock = Date.parse(now) - before;
    },
    jobs: (when) => stack.control('POST /jobs', { when }),
    /** Waits until a check of the database or the messages holds. */
    until: async (what, check, timeout = 10000) => {
      say(`until ${what}`);
      for (const end = Date.now() + timeout * busy(); ; await wait(200)) {
        const answer = await check();
        if (answer && (!Array.isArray(answer) || answer.length)) return answer;
        if (Date.now() > end) throw Object.assign(new Error(`never happened: ${what}`), { stack: '' });
      }
    }
  };
  return me;
}
