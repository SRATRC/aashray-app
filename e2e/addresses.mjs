// Every backend address written in the app must exist in the backend, with the right method.
//   npm run check:addresses
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, trackedFiles } from './lib/common.mjs';
import { BACKEND } from './lib/lane.mjs';

const babel = createRequire(import.meta.url)('@babel/core');

/** '/stay/bookings', `/wifi/${id}` or one of two: every address this piece of code can mean. "*" is an unknown part. */
function addresses(node) {
  switch (node?.type) {
    case 'StringLiteral': return [node.value];
    case 'TemplateLiteral': return [node.quasis.map((q) => q.value.cooked).join('*')];
    case 'ConditionalExpression': return [...addresses(node.consequent), ...addresses(node.alternate)];
    case 'LogicalExpression': return [...addresses(node.left), ...addresses(node.right)];
    case 'BinaryExpression': return addresses(node.left).flatMap((a) => (addresses(node.right).length ? addresses(node.right) : ['*']).map((b) => a + b));
    default: return [];
  }
}

const used = [];
const unread = [];
for (const file of trackedFiles().filter((f) => /^src\/.*\.(js|jsx|ts|tsx)$/.test(f))) {
  const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
  if (!text.includes('handleAPICall')) continue;
  const ast = babel.parseSync(text, { filename: path.join(ROOT, file), configFile: false, babelrc: false, parserOpts: { plugins: ['typescript', 'jsx'] } });
  babel.traverse(ast, {
    CallExpression({ node, scope }) {
      if (node.callee.name !== 'handleAPICall') return;
      const value = (x) => (x?.type === 'Identifier' ? scope.getBinding(x.name)?.path.node.init : x);
      const [method, address] = [value(node.arguments[0]), value(node.arguments[1])];
      const where = `${file}:${node.loc.start.line}`;
      const found = addresses(address);
      if (!found.length) unread.push(where);
      for (const a of found) used.push({ where, method: method?.value, path: `/api/v1${a.split('?')[0]}` });
    }
  });
}

const fits = (asked, route) => {
  if (asked.method && ![asked.method.toUpperCase(), 'ANY'].includes(route.method)) return false;
  const [a, r] = [asked.path, route.path].map((p) => p.split('/').filter(Boolean));
  return a.length === r.length && a.every((part, i) => part === '*' || r[i].startsWith(':') || part === r[i]);
};
const { startStack } = await import(pathToFileURL(path.join(BACKEND, 'e2e/stack.mjs')).href);
const stack = await startStack({ port: Number(process.env.E2E_PORT || 9060) });
const routes = await stack.control('GET /routes');
await stack.stop();
const missing = used.filter((a) => !routes.some((r) => fits(a, r)));
for (const m of missing) console.log(`✗ ${m.where}  the backend has no ${m.method || ''} ${m.path}`);
for (const u of unread) console.log(`? ${u}  this address could not be read from the code`);
console.log(`${used.length} addresses checked, ${missing.length} missing in the backend.`);
process.exit(missing.length || used.length < 30 ? 1 : 0);
