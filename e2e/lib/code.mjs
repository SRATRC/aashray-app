// Knows the app's code function by function, so a change to one button only runs the tests that press that button.
// Comments, types and moved lines do not count as a change.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { CACHE, ROOT, git, hash, lines, trackedFiles } from './common.mjs';

const require = createRequire(import.meta.url);
const babel = require('@babel/core');
const generate = require('@babel/generator').default;
const hits = require('../app/hits.babel.cjs');

const CODE = /^src\/.*\.(js|jsx|ts|tsx)$/;
/** A change here can change every screen. */
const EVERYTHING = /^(global\.css|tailwind\.config\.js|babel\.config\.js|metro\.config\.js|app\.config\.js|package-lock\.json|eas\.json|patches\/|e2e\/app\/(?!meter)|e2e\/lib\/(flow|lane|driver|phones|native|bundle)\.)/;
const READER = 4;
const KEPT = path.join(CACHE, `read-files-${READER}.json`);

const blobOf = (text) => hash(text);
const short = (text) => hash(text).slice(0, 10);

/** What one file is made of: its functions, everything outside them, and what it imports. */
function readFile(file, text) {
  if (!/\.(js|jsx|ts|tsx)$/.test(file)) return { functions: [], rest: short(text), imports: [] };
  const found = [];
  const imports = new Set();
  const { ast } = babel.transformSync(text, {
    filename: path.join(ROOT, file), root: ROOT, configFile: false, babelrc: false, ast: true, code: false, comments: false,
    plugins: [[require.resolve('@babel/plugin-transform-typescript'), { isTSX: /\.(tsx|jsx)$/.test(file), allExtensions: true }], require.resolve('@babel/plugin-syntax-jsx')]
  });
  const print = (node) => generate(node, { comments: false, compact: true, retainLines: false }).code;
  // Inner functions are cut out first, so changing one does not change the function around it.
  babel.traverse(ast, {
    CallExpression({ node }) {
      const from = node.arguments[0];
      if ((node.callee.type === 'Import' || node.callee.name === 'require') && from?.type === 'StringLiteral') imports.add(from.value);
    },
    'ImportDeclaration|ExportNamedDeclaration|ExportAllDeclaration'({ node }) {
      if (node.source) imports.add(node.source.value);
    },
    Function: {
      exit(fn) {
        const { node } = fn;
        if (!node.loc) return;
        const id = hits.nameOf(fn);
        found.push({ name: id, line: node.loc.start.line, code: short(print(node)), ui: hits.onUiThread(fn) || undefined });
        node.body = babel.types.blockStatement([]);
        node.params = [];
      }
    }
  });
  return { functions: found, rest: short(print(ast)), imports: [...imports] };
}

/** The whole app at this moment, or at a commit. */
export function readCode(commit) {
  const kept = fs.existsSync(KEPT) ? JSON.parse(fs.readFileSync(KEPT)) : {};
  const files = {};
  let read = 0;
  const names = (commit ? lines(git('ls-tree', '-r', '--name-only', commit)) : trackedFiles()).sort();
  const text = commit ? show(commit, names.filter((f) => CODE.test(f) || EVERYTHING.test(f) || /^(src\/|e2e\/flows\/)/.test(f))) : (f) => fs.readFileSync(path.join(ROOT, f));
  const everything = [];
  for (const f of names) {
    if (EVERYTHING.test(f)) {
      everything.push(f, f === 'app.config.js' ? String(text(f)).replace(/version(Code)?\s*:.*/g, '') : text(f));
    } else if (/^src\//.test(f)) {
      const body = text(f);
      const key = `${f}:${blobOf(body)}`;
      if (!kept[key]) (kept[key] = { ...readFile(f, String(body)), text: blobOf(body) }), read++;
      files[f] = kept[key];
    } else if (/^e2e\/flows\/[^_]/.test(f)) {
      // A test file counts together with the shared steps it uses.
      const body = String(text(f));
      const steps = [...body.matchAll(/from '\.\/(_[\w-]+\.mjs)'/g)].map((m) => text(`e2e/flows/${m[1]}`));
      files[f] = { functions: [], rest: short([body, ...steps].join('\n')), imports: [] };
    }
  }
  if (read) {
    const mine = new Set(Object.entries(files).map(([f, x]) => `${f}:${x.text}`));
    if (Object.keys(kept).length > 4000) for (const k of Object.keys(kept)) if (!mine.has(k)) delete kept[k];
    fs.writeFileSync(`${KEPT}.part`, JSON.stringify(kept));
    fs.renameSync(`${KEPT}.part`, KEPT);
  }
  return withEdges({ files, everything: hash(...everything) });
}

// All files of a commit in one go.
function show(commit, names) {
  const out = execFileSync('git', ['cat-file', '--batch'], { cwd: ROOT, input: names.map((n) => `${commit}:${n}`).join('\n'), maxBuffer: 1 << 29 });
  const all = new Map();
  let at = 0;
  for (const n of names) {
    const end = out.indexOf(10, at);
    const size = Number(out.subarray(at, end).toString().split(' ')[2]);
    all.set(n, out.subarray(end + 1, end + 1 + size));
    at = end + 1 + size + 1;
  }
  return (n) => all.get(n);
}

function withEdges(code) {
  const { files } = code;
  const resolve = (from, name) => {
    const base = name.startsWith('.') ? path.posix.join(path.posix.dirname(from), name) : name.startsWith('@/') ? name.slice(2) : null;
    if (!base) return null;
    for (const p of [base, `src/${base}`]) for (const end of ['', '.ts', '.tsx', '.js', '.jsx', '/index.ts', '/index.tsx', '/index.js']) if (files[p + end]) return p + end;
    return null;
  };
  code.next = (f) => files[f].imports.map((i) => resolve(f, i)).filter(Boolean);
  return code;
}

/** What a test depends on, from the functions it ran: those functions, and everything outside functions in the files behind them. */
export function usedBy(code, ran) {
  const uses = {};
  const queue = [];
  const missing = [];
  for (const id of ran) {
    const [file, name] = id.split('#');
    const its = code.files[file]?.functions || [];
    let all = its.filter((x) => x.name === name);
    if (!all.length) all = its.filter((x) => name.endsWith(`line ${x.line}`)); // a type cast around a function hides its name on the phone
    if (!all.length) {
      missing.push(id);
      continue;
    }
    if (!uses[file]) queue.push(file);
    uses[file] ??= new Set();
    for (const x of all) uses[file].add(x.code);
  }
  const seen = new Set(queue);
  while (queue.length) for (const n of code.next(queue.pop())) if (!seen.has(n)) seen.add(n), queue.push(n);
  const out = {};
  for (const f of seen) {
    // Functions that run on the phone's drawing thread cannot be marked, so a file's own ones always count.
    const ui = uses[f] ? code.files[f].functions.filter((x) => x.ui).map((x) => x.code) : [];
    out[f] = [code.files[f].rest, ...new Set([...(uses[f] || []), ...ui])];
  }
  return { uses: out, missing };
}

/** Whether nothing a test depends on has changed. Gives the first file that did. */
export function changedFor(code, uses) {
  for (const [f, [rest, ...functions]] of Object.entries(uses)) {
    const now = code.files[f];
    if (!now) return f;
    if (now.rest !== rest) return f;
    const have = new Set(now.functions.map((x) => x.code));
    if (functions.some((x) => !have.has(x))) return f;
  }
  return null;
}

/** The functions that are new or different since other code. */
export function changedFunctions(code, before) {
  const out = [];
  for (const [f, { functions }] of Object.entries(code.files)) {
    const old = new Set(before.files[f]?.functions.map((x) => x.code));
    for (const x of functions) if (!old.has(x.code)) out.push({ file: f, ...x });
  }
  return out;
}
