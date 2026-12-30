// For writing tests: keeps a phone ready and runs lines of a test on it while you look.
//   node e2e/play.mjs ios           then, in another window:
//   curl -s localhost:9009 -d "await start({ as: 'asha' })"
//   curl -s localhost:9009 -d "await tap('Book Now'); await see('Adhyayan Booking')"
//   curl -s localhost:9009 -d "test('wifi')"  runs the tests with this word, as they are in the files right now
//   curl -s localhost:9009 -d "look()"        what is on the screen, in words; the picture is in e2e/.out/play.png
import fs from 'node:fs';
import http from 'node:http';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { testApp } from './lib/bundle.mjs';
import { OUT } from './lib/common.mjs';
import { flow, flows, person } from './lib/flow.mjs';
import { begin, openLane, runFlow, words } from './lib/lane.mjs';

// A test file is read again before every run, and so are the steps it shares with other tests.
registerHooks({ resolve: (what, from, next) => next(/\/_[^/]+$/.test(what) && from.parentURL?.includes('?') ? `${what}?${from.parentURL.split('?')[1]}` : what, from) });

const platform = process.argv[2] || 'ios';
const lane = await openLane(platform, await testApp(platform));
lane.slug = 'play';
const me = person(lane);
const more = {
  start: (options = {}) => begin(lane, { options, slug: 'play' }, me),
  look: async () => {
    fs.writeFileSync(path.join(OUT, `play-${platform}.png`), await lane.driver.picture());
    return `${words(await lane.driver.screen())}\n${lane.problems.map((p) => `! ${p.kind}: ${p.text.slice(0, 300)}`).join('\n')}`;
  },
  test: async (word) => {
    flows.length = 0;
    lane.person = (await import(`./lib/flow.mjs?${Date.now()}`)).person; // the steps as they are in the file right now
    const folder = new URL('flows/', import.meta.url);
    for (const f of fs.readdirSync(folder).filter((x) => !x.startsWith('_'))) {
      flow.file = f;
      await import(`${new URL(f, folder)}?${Date.now()}`);
    }
    const out = [];
    for (const f of flows.filter((x) => (!x.options.only || x.options.only === platform) && `${x.file} ${x.name}`.toLowerCase().includes(word.toLowerCase()))) {
      f.slug = 'play';
      const r = await runFlow(lane, f);
      fs.writeFileSync(path.join(OUT, `steps-${platform}.txt`), lane.steps.join('\n'));
      out.push(`${r.known ? '! known fault, failed as expected:' : r.ok ? '✓' : '✗'} ${f.name} ${r.seconds}s${r.ok && !r.known ? '' : `\n  ${r.error}\n${r.see ? fs.readFileSync(r.see.replace('.png', '.txt'), 'utf8').split('On the screen:')[1] : ''}`}`);
    }
    return out.join('\n');
  },
  lane
};
const port = platform === 'ios' ? 9009 : 9049;
http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', async () => {
    const { person: fresh } = await import(`./lib/flow.mjs?${Date.now()}`);
    const all = { ...fresh(lane), ...more };
    const started = Date.now();
    try {
      const line = /^\s*(return|await|const|let|for|if)\b|;/.test(body) ? body : `return ${body}`;
      const answer = await new (Object.getPrototypeOf(async () => {}).constructor)(...Object.keys(all), line)(...Object.values(all));
      res.end(`${answer === undefined ? 'ok' : typeof answer === 'string' ? answer : JSON.stringify(answer, null, 1)}  (${Date.now() - started} ms)\n`);
    } catch (e) {
      res.end(`FAILED ${e.message}\n`);
    }
  });
}).listen(port, () => console.log(`${platform} is ready on ${port}`));
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => lane.close().finally(() => process.exit()));
