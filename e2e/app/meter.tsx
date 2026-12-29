// Speed builds only. Works the app from the inside, so no test tool slows it down, and measures every action:
// how late the frames were, the longest time the code kept the app busy, and how long a person waited for an answer.
// It asks the Mac for steps (e2e/speed.mjs) and sends one row back per action.
import { useEffect, useRef } from 'react';
import { View } from 'react-native';
// @ts-expect-error React Native gives no types for this
import Scroll from 'react-native/Libraries/Components/ScrollView/ScrollViewCommands';
import { router } from 'expo-router';
import { useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import { ask, tell } from './link';

const FRAME = 1000 / 60;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const nextFrame = async () => {
  await new Promise((r) => requestAnimationFrame(r));
  await sleep(0);
};
const event = { nativeEvent: {}, preventDefault() {}, stopPropagation() {}, persist() {}, currentTarget: null };
type Host = { node: any; props: any; type: string; text: string };

export function Meter() {
  const ref = useRef<any>(null);
  const frames = useSharedValue({ on: false, ms: 0, late: 0, worst: 0 });
  const code = useRef({ last: 0, worst: 0, on: false });

  useFrameCallback((f) => {
    'worklet';
    const v = frames.value;
    const gap = f.timeSincePreviousFrame;
    if (!v.on || gap == null) return;
    v.ms += gap;
    if (gap > FRAME + 1.5) {
      v.late += gap - FRAME;
      if (gap > v.worst) v.worst = gap;
    }
  });

  useEffect(() => {
    let alive = true;
    const beat = () => {
      const now = performance.now();
      if (code.current.on) code.current.worst = Math.max(code.current.worst, now - code.current.last);
      code.current.last = now;
      if (alive) setTimeout(beat, 8);
    };
    beat();

    const start = () =>
      new Promise<void>((done) => {
        const ready = () => {
          code.current = { worst: 0, last: performance.now(), on: true };
          done();
        };
        scheduleOnUI(() => {
          'worklet';
          frames.value = { on: true, ms: 0, late: 0, worst: 0 };
          scheduleOnRN(ready);
        });
      });
    const stop = () =>
      new Promise<any>((done) => {
        const ready = (v: any) => {
          code.current.on = false;
          done({ ...v, code: code.current.worst });
        };
        scheduleOnUI(() => {
          'worklet';
          const { ms, late, worst } = frames.value;
          frames.value = { on: false, ms: 0, late: 0, worst: 0 };
          scheduleOnRN(ready, { ms, late, worst });
        });
      });

    const root = () => {
      let f = ref.current.__internalInstanceHandle;
      while (f.return) f = f.return;
      return f.stateNode.current;
    };
    /** Everything drawn on the screen in front, from top to bottom. */
    const drawn = () => {
      const out: Host[] = [];
      const walk = (first: any, text: string[]) => {
        for (let n = first; n; n = n.sibling) {
          if (n.tag === 6) {
            text.push(String(n.memoizedProps));
            continue;
          }
          const p = n.memoizedProps || {};
          if (n.tag === 22 && n.memoizedState) continue; // a screen that waits behind this one
          if (typeof n.type !== 'string') {
            walk(n.child, text);
            continue;
          }
          if (/Screen$|ScreenView$/.test(n.type) && (p.activityState === 0 || p['aria-hidden'] || p.isFocused === false)) continue;
          const mine: string[] = [];
          const at = out.push(null as any) - 1;
          if (n.type === 'RNSScreenStack') {
            let top: any = null;
            const seek = (c: any) => {
              for (; c; c = c.sibling)
                if (typeof c.type === 'string' && /^RNS.*Screen/.test(c.type)) top = c;
                else seek(c.child);
            };
            seek(n.child);
            if (top) {
              const { sibling } = top;
              top.sibling = null;
              try {
                walk(top, mine);
              } finally {
                top.sibling = sibling;
              }
            }
          } else if (typeof p.children === 'string' && !n.child) mine.push(p.children);
          else walk(n.child, mine);
          out[at] = { node: n, props: p, type: n.type, text: mine.join('') };
          text.push(mine.join(''));
        }
      };
      walk(root().child, []);
      return out;
    };
    const view = (h: Host) => h.node.stateNode?.canonical?.publicInstance ?? h.node.stateNode?.canonical;
    const press = (h: Host) => {
      for (let f = h.node; f; f = f.return) {
        const p = f.memoizedProps;
        if (typeof p?.onPress === 'function' && !p.disabled) return p.onPress(event);
      }
      throw Error('cannot be pressed');
    };
    /** The button next to a text, such as the plus of an add-on. */
    const pressNear = (h: Host) => {
      for (let f = h.node; f; f = f.return) {
        let hit: any = null;
        const seek = (c: any) => {
          for (; c && !hit; c = c.sibling)
            if (typeof c.memoizedProps?.onPress === 'function') hit = c;
            else seek(c.child);
        };
        seek(f.child);
        if (hit) return hit.memoizedProps.onPress(event);
      }
      throw Error('nothing to press nearby');
    };
    const pick = (list: Host[], i = 0) => {
      const h = list.at(i);
      if (!h) throw Error('not on the screen');
      return h;
    };
    const texts = (re: string) => drawn().filter((h) => /Text$|Paragraph|VirtualText/.test(h.type) && !/Input/.test(h.type) && new RegExp(`^(?:${re})$`, 'i').test(h.text.trim()));
    const ids = (re: string) => drawn().filter((h) => new RegExp(re).test(h.props.testID || h.props.nativeID || '') || new RegExp(re).test(h.props.accessibilityLabel || ''));
    const inputs = (re: string) => drawn().filter((h) => /TextInput/.test(h.type) && new RegExp(re, 'i').test(h.props.placeholder || ''));
    const scroller = () => {
      const all = drawn();
      return all
        .map((h, i) => ({ h, i }))
        .filter(({ h }) => /ScrollView$/.test(h.type) && !/Content/.test(h.type) && !h.props.horizontal)
        .map(({ h, i }) => {
          const inside = all.slice(i + 1).find((x) => /ScrollContentView|^RCTView$|^View$/.test(x.type));
          return { box: view(h), content: inside ? view(inside) : view(h) };
        })
        .filter(({ box, content }) => content.clientHeight > box.clientHeight + 4 && box.clientHeight > 80)
        .at(-1);
    };

    let typed = 0;
    const type = (what: string, text: string, i: number) => pick(inputs(what), i).props.onChange({ nativeEvent: { text, eventCount: ++typed, target: 0 } });
    const measure = async (act: () => any, hold: number) => {
      await start();
      const t = performance.now();
      act();
      await nextFrame();
      const waited = performance.now() - t;
      await sleep(hold);
      return { ...(await stop()), waited };
    };

    const run = async (steps: any[]) => {
      let section = '';
      for (const [op, a, b, c] of steps) {
        const row = (r: object) => tell('/speed/row', { section, step: [op, a, b].filter((x) => x !== undefined).join(' '), kind: op, ...r });
        try {
          if (op === 'section') section = a;
          else if (op === 'wait') await sleep(a);
          else if (op === 'until') {
            for (const end = Date.now() + (b || 20000); !texts(a).length && !ids(a).length; await sleep(100)) if (Date.now() > end) throw Error('never showed');
          } else if (op === 'go') press(pick(texts(a), b)), await sleep(c ?? 900); // not measured
          else if (op === 'fill') type(a, b, c ?? 0), await sleep(200); // not measured
          else if (op === 'still') await row(await measure(() => {}, a));
          else if (op === 'type') {
            const sum = { ms: 0, late: 0, worst: 0, code: 0, waited: 0 };
            for (let n = 1; n <= b.length; n++) {
              const r = await measure(() => type(a, b.slice(0, n), c ?? 0), 130);
              sum.ms += r.ms;
              sum.late += r.late;
              for (const k of ['worst', 'code', 'waited'] as const) sum[k] = Math.max(sum[k], r[k]);
            }
            await row(sum);
          } else if (op === 'scroll') {
            // Steps of `a` points down to the end, at most `b` of them, then the same way up.
            const found = scroller();
            if (!found) {
              await row({ note: 'fits on the screen' });
              continue;
            }
            const { box, content } = found;
            const end = () => content.clientHeight - box.clientHeight;
            let y = box.scrollTop;
            let n = 0;
            const to = async (v: number) => {
              y = v;
              Scroll.scrollTo(box, 0, v, true);
              await sleep(380);
            };
            await start();
            for (; n < b && y < end() - 1; n++) await to(Math.min(end(), y + a));
            for (; y > 0 && n > 0; n--) await to(Math.max(0, y - a));
            await row(await stop());
          } else {
            const target = ({ tap: () => pick(texts(a), b), near: () => pick(texts(a), b), tapId: () => pick(ids(a), b), focus: () => pick(inputs(a), b) } as Record<string, () => Host>)[op]?.();
            const act = {
              tap: () => press(target!), tapId: () => press(target!), near: () => pressNear(target!), focus: () => view(target!).focus(),
              blur: () => inputs('').forEach((h) => view(h).blur()),
              open: () => router.push(a), tab: () => router.navigate(a), back: () => router.back(),
            }[op as string];
            if (!act) throw Error(`no such step: ${op}`);
            await row(await measure(act, c ?? (['open', 'tab'].includes(op) ? b ?? 1500 : 900)));
          }
        } catch (e: any) {
          await row({ error: String(e?.message ?? e) });
        }
      }
      await tell('/speed/done', {});
    };

    /** How fast this phone is right now: the same sum every time. */
    const sum = () => {
      const t = performance.now();
      let x = 0;
      for (let i = 0; i < 3e6; i++) x = (x * 31 + i) | 0;
      return performance.now() - t + (x === 1 ? 1 : 0);
    };
    (async () => {
      while (alive) {
        const job = await ask('/speed/steps').catch(() => null);
        if (job?.sum) await tell('/speed/sum', { ms: sum() });
        if (job?.steps) await run(job.steps);
        await sleep(400);
      }
    })();
    return () => {
      alive = false;
    };
  }, [code, frames]);

  return <View ref={ref} collapsable={false} pointerEvents="none" style={{ position: 'absolute', width: 1, height: 1 }} />;
}
