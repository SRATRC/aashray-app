// Lint for the app: broken names, wrong types, and mistakes it has shipped before.
//   npm run check:lint               fails on anything new
//   npm run check:lint -- --all      also shows the mistakes that were already there (kept in existing.json)
//   npm run check:lint -- --prune    forgets mistakes that are gone; run it after fixing some
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { NODE, ROOT, run, trackedFiles } from '../lib/common.mjs';

const require = createRequire(import.meta.url);
const { ESLint } = require('eslint');
const LIST = new URL('existing.json', import.meta.url);
const files = trackedFiles().filter((f) => /^(src\/.*|[^/]+)\.(js|jsx|ts|tsx)$/.test(f) && !f.endsWith('.d.ts'));
const found = [];
const lineOf = (f, n) => fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n')[n - 1]?.trim() ?? '';

const names = JSON.parse(fs.readFileSync(path.join(ROOT, '.eslintrc.undef.json')));
const eslint = new ESLint({
  cwd: ROOT, useEslintrc: false, allowInlineConfig: false,
  plugins: { aashray: require('./rules.cjs') },
  overrideConfig: {
    root: true,
    parser: '@typescript-eslint/parser',
    parserOptions: { ecmaVersion: 2022, sourceType: 'module', ecmaFeatures: { jsx: true } },
    settings: { react: { version: '19' } },
    plugins: ['react', 'react-hooks', 'aashray'],
    env: names.env,
    globals: names.globals,
    rules: {
      'react-hooks/rules-of-hooks': 'error', 'react/jsx-key': 'error', 'no-dupe-keys': 'error', 'no-const-assign': 'error', 'no-unreachable': 'error', 'no-self-assign': 'error',
      'aashray/india-date': 'error', 'aashray/api-call-order': 'error', 'aashray/show-failures': 'error', 'aashray/no-fixed-server': 'error', 'aashray/focus-from-router': 'error',
      'no-restricted-syntax': ['error', {
        selector: 'JSXOpeningElement[name.property.name="Protected"]:not(:has(JSXAttribute[name.name="redirectTo"]))',
        message: 'Give this redirectTo: without it a member who may not see the screen gets stuck on a blank one.'
      }]
    },
    overrides: [
      { files: ['**/*.js', '**/*.jsx'], rules: { 'no-undef': 'error', 'react/jsx-no-undef': 'error' } }, // TypeScript finds these in .ts and .tsx
      ...names.overrides
    ]
  }
});

const [linted, typed] = await Promise.all([
  eslint.lintFiles(files),
  run(NODE('npx'), ['tsc', '--noEmit', '-p', '.', '--incremental', '--tsBuildInfoFile', 'node_modules/.cache/e2e-tsc.json', '--pretty', 'false'], { allowFail: true })
]);
for (const f of linted) {
  const file = path.relative(ROOT, f.filePath);
  for (const m of f.messages) found.push({ file, line: m.line, rule: (m.ruleId || 'broken-code').replace('aashray/', ''), message: m.message, text: lineOf(file, m.line) });
}
for (const m of typed.output.matchAll(/^(src\/[^(\n]+|[^(\s]+)\((\d+),\d+\): error (TS\d+): (.*)$/gm)) found.push({ file: m[1], line: Number(m[2]), rule: m[3], message: m[4], text: `${m[3]} ${lineOf(m[1], Number(m[2]))}` });

const idOf = (f) => crypto.createHash('sha1').update(`${f.rule}|${f.file}|${f.text.replace(/\s+/g, ' ')}`).digest('hex').slice(0, 10);
const existing = fs.existsSync(LIST) ? JSON.parse(fs.readFileSync(LIST)) : {};
const first = process.argv.includes('--first');
const left = structuredClone(existing);
const kept = {};
const fresh = [];
found.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
for (const f of found) {
  const id = idOf(f);
  const at = left[f.rule]?.[f.file]?.indexOf(id) ?? -1;
  if (at === -1 && !first) fresh.push(f);
  else {
    if (at !== -1) left[f.rule][f.file].splice(at, 1);
    ((kept[f.rule] ??= {})[f.file] ??= []).push(id);
  }
}
if (first || process.argv.includes('--prune')) fs.writeFileSync(LIST, `${JSON.stringify(kept, null, 1)}\n`);
const count = (o) => Object.values(o).flatMap((x) => Object.values(x)).flat().length;
for (const f of process.argv.includes('--all') ? found : fresh) {
  console.log(`${f.file}:${f.line}  ${f.message}  [${f.rule}]`);
  if (process.env.GITHUB_ACTIONS) console.log(`::error file=${f.file},line=${f.line},title=${f.rule}::${f.message}`);
}
const gone = count(existing) - count(kept);
console.log(`${files.length} files checked: ${fresh.length} new, ${count(kept)} from before${gone > 0 && !process.argv.includes('--prune') ? `, ${gone} fixed (npm run check:lint -- --prune forgets them)` : ''}.`);
process.exitCode = fresh.length ? 1 : 0;
