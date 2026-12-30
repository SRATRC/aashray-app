// Moves the phone like a person: taps, types and looks at the screen. One Maestro program stays running per phone,
// so a step takes a fraction of a second and a test can check the database between two taps.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { APP_ID } from './phones.mjs';

export const MAESTRO = [process.env.MAESTRO, path.join(os.homedir(), '.maestro/bin/maestro'), '/opt/homebrew/bin/maestro'].find((p) => p && fs.existsSync(p));

export async function startDriver(phone) {
  if (!MAESTRO) throw new Error('Maestro is needed to tap on the phones. Install it with: curl -fsSL https://get.maestro.mobile.dev | bash');
  const child = spawn(MAESTRO, ['mcp', '--no-viewer'], { stdio: ['pipe', 'pipe', 'ignore'], detached: true, env: { ...process.env, MAESTRO_CLI_NO_ANALYTICS: '1', MAESTRO_DRIVER_STARTUP_TIMEOUT: '120000' } });
  const waiting = new Map();
  let buffer = '';
  let next = 0;
  child.stdout.on('data', (d) => {
    buffer += d;
    for (let i; (i = buffer.indexOf('\n')) >= 0; buffer = buffer.slice(i + 1)) {
      try {
        const m = JSON.parse(buffer.slice(0, i));
        waiting.get(m.id)?.(m);
        waiting.delete(m.id);
      } catch {}
    }
  });
  const ask = (method, params) =>
    new Promise((ok) => {
      waiting.set(++next, ok);
      child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: next, method, params })}\n`);
    });
  await ask('initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'aashray', version: '1' } });
  child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`);
  const tool = async (name, args) => {
    const m = await ask('tools/call', { name, arguments: { device_id: phone.id, ...args } });
    const text = m.result?.content?.find((c) => c.type === 'text')?.text;
    if (m.error || m.result?.isError) throw new Error(m.error?.message || text || 'the phone did not answer');
    return m.result.content;
  };
  return {
    /** Runs Maestro steps, given as plain objects. */
    async run(steps) {
      const yaml = `appId: ${APP_ID}\n---\n${steps.map((s) => `- ${typeof s === 'string' ? s : JSON.stringify(s)}`).join('\n')}\n`;
      const [answer] = await tool('run', { yaml });
      const result = JSON.parse(answer.text);
      if (result.success === false) throw new Error(result.error || result.message || answer.text);
      return result;
    },
    async picture() {
      const image = (await tool('take_screenshot', {})).find((c) => c.type === 'image');
      return Buffer.from(image.data, 'base64');
    },
    async screen() {
      return JSON.parse((await tool('inspect_screen', {})).find((c) => c.type === 'text').text);
    },
    /** Whether something with this id, or part of it, is on the screen right now. */
    async has(id) {
      return JSON.stringify(await this.screen()).includes(id);
    },
    /** Where a text is on the screen, in percent: { x, y } of its middle. */
    async where(text) {
      const screen = await this.screen();
      const all = [];
      const read = (n) => {
        const [x1, y1, x2, y2] = (n.b || '').match(/\d+/g)?.map(Number) || [];
        if (x2) all.push({ x1, y1, x2, y2, text: n.txt || n.a11y || '' });
        (n.c || []).forEach(read);
      };
      [screen.elements ?? screen].flat().forEach(read);
      // The screen itself. On an iPhone it comes first, and a page can go on below it. On Android nothing goes on below it, and a small bar comes first.
      const { x2: width, y2: height } = phone.platform === 'ios' ? all.find((e) => !e.x1 && !e.y1) : { x2: Math.max(...all.map((e) => e.x2)), y2: Math.max(...all.map((e) => e.y2)) };
      const found = all.find((e) => e.text === text) || all.find((e) => e.text.includes(text));
      if (!found) throw new Error(`"${text}" is not on the screen`);
      return { x: Math.round(((found.x1 + found.x2) / 2 / width) * 100), y: Math.round(((found.y1 + found.y2) / 2 / height) * 100) };
    },
    /** Also stops the helper Maestro started on the phone. */
    stop() {
      try {
        process.kill(-child.pid);
      } catch {}
    }
  };
}
