// Where a test build starts. It first asks the checks how to begin (signed in as whom, at what time), then runs the real app.
import '@expo/metro-runtime';
import { useEffect, useState, type ComponentType } from 'react';
import { registerRootComponent } from 'expo';
import { MMKV } from 'react-native-mmkv';
import { ask, tell } from './link';
import { Meter } from './meter';
import { PaymentSheet } from './razorpay';

const g = globalThis as any;

// Which functions ran, and how often.
const runs = new Map<string, number>();
const fresh = new Set<string>();
g.__hit = (id: string) => {
  const n = runs.get(id) || 0;
  runs.set(id, n + 1);
  fresh.add(id);
  if (!n && /^src\/app\/(\(tabs\)\/index|\(auth\)\/sign-in|\(onboarding\))/.test(id)) g.__hit_home = true;
};
const flush = () => {
  if (!fresh.size) return;
  const now = [...fresh].map((id) => [id, runs.get(id)]);
  fresh.clear();
  tell('/hits', { runs: now });
};

// Anything that breaks out of sight.
const problem = (kind: string, text: unknown) => tell('/problem', { kind, text: String(text).slice(0, 600) });
const crash = g.ErrorUtils.getGlobalHandler();
g.ErrorUtils.setGlobalHandler((e: Error, fatal?: boolean) => {
  problem(fatal ? 'crash' : 'error', `${e?.message}\n${e?.stack}`);
  crash(e, fatal);
});
g.HermesInternal?.enablePromiseRejectionTracker?.({
  allRejections: true,
  onUnhandled: (_: number, e: Error) => problem('promise', `${e?.message ?? e}\n${e?.stack ?? ''}`),
});
const logError = console.error;
console.error = (...args: unknown[]) => {
  problem('console', args.map((a: any) => a?.stack || a?.message || String(a)).join(' '));
  logError(...args);
};

// Nothing may leave this Mac.
const { open } = g.XMLHttpRequest.prototype;
g.XMLHttpRequest.prototype.open = function (method: string, url: string, ...rest: unknown[]) {
  const inside = /^(https?:\/\/(localhost|127\.0\.0\.1)[:/]|file:|content:|blob:|data:|asset)/.test(url);
  if (!inside) problem('outside', `${method} ${url}`);
  this.addEventListener('load', () => this.status >= 500 && problem('server', `${this.status} ${method} ${url}`));
  return open.call(this, method, inside ? url : 'http://localhost:9005/refused', ...rest);
};

type Start = { storage: Record<string, string> | null; clock: number; at?: string };
function begin({ storage, clock }: Start) {
  if (storage) {
    const store = new MMKV();
    store.clearAll();
    for (const [k, v] of Object.entries(storage)) store.set(k, v);
  }
  // The same thought of the day, the same colours: pictures must not differ by chance.
  let seed = 1;
  Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  if (clock) {
    const Real = Date;
    const Moved: any = function (this: unknown, ...a: any[]) {
      if (!(this instanceof Moved)) return new Real(Real.now() + clock).toString();
      return Reflect.construct(Real, a.length ? a : [Real.now() + clock], new.target);
    };
    Object.setPrototypeOf(Moved, Real);
    Moved.prototype = Real.prototype;
    Real.prototype.constructor = Moved;
    Moved.now = () => Real.now() + clock;
    g.Date = Moved;
  }
}

/** Goes straight to a screen, the way a link or a notification would. */
async function openWhenReady(at: string) {
  const { router } = require('expo-router');
  while (!g.__hit_home) await new Promise((r) => setTimeout(r, 50));
  router.push(at);
}

function TestApp() {
  const [App, setApp] = useState<ComponentType | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setInterval>;
    (async () => {
      const start: Start = await ask('/start');
      begin(start);
      setApp(() => require('expo-router/build/qualified-entry').App);
      if (start.at) openWhenReady(start.at);
      timer = setInterval(flush, 400);
    })();
    return () => clearInterval(timer);
  }, []);
  if (!App) return null;
  return (
    <>
      <App />
      <PaymentSheet />
      {Meter && <Meter />}
    </>
  );
}

registerRootComponent(TestApp);
