// Runs by itself on every git push (.githooks/pre-push). It lets the push through only when lint and every test the pushed code
// can affect have passed on an iPhone and an Android phone, then tells GitHub so, and GitHub lets the pull request be merged.
//   npm run check:push            would this commit be let through?
//   npm run check:push -- --tell  tells GitHub about a commit that is already there
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readCode } from './lib/code.mjs';
import { ROOT, git, lines, say, wait } from './lib/common.mjs';
import { lintPassed, passOf, speedPassed, testsIn } from './lib/store.mjs';

const PHONES = { ios: 'iPhone', android: 'Android' };

const versionAt = (commit) => git('show', `${commit}:app.config.js`).match(/version: '([^']+)'/)?.[1];
export function isRelease(commit) {
  try {
    return versionAt(commit) !== versionAt(git('merge-base', commit, 'origin/main'));
  } catch {
    return false; // the main branch is not here
  }
}

/** What still has to happen before this commit may go to GitHub. Empty when nothing. */
export function lacking(commit) {
  const code = readCode(commit);
  const list = [];
  let count = 0;
  if (!lintPassed(code)) list.push('lint has not passed on this code');
  // A new version number means a new version in the stores.
  if (isRelease(commit)) for (const p of Object.keys(PHONES)) if (!speedPassed(code, p)) list.push(`the version number changed, and npm run speed has not passed on ${PHONES[p]}`);
  for (const file of Object.keys(code.files).filter((f) => /^e2e\/flows\/[^_][^/]*\.mjs$/.test(f))) {
    const tests = testsIn(file, code.files[file].rest);
    if (!tests) list.push(`the tests in ${file} have not run`);
    for (const t of tests || [])
      for (const p of Object.keys(PHONES)) {
        if (t.only && t.only !== p) continue;
        count++;
        const { pass, why } = passOf(code, p, { slug: t.slug, file });
        if (!pass) list.push(`${t.name} on ${PHONES[p]}: ${why}`);
        else if (pass.looks?.length) list.push(`${t.name} on ${PHONES[p]}: ${pass.looks.map((l) => l.label).join(', ')} looks different and nobody said that is right`);
        else if (pass.harder) list.push(`${t.name} on ${PHONES[p]}: the app works much harder than before`);
      }
  }
  return { list, count };
}

const gh = (...args) => execFileSync('gh', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
function tell(commit, count) {
  gh('api', '-X', 'POST', `repos/{owner}/{repo}/statuses/${commit}`, '-f', 'state=success', '-f', 'context=phones', '-f', `description=${count} tests passed on an iPhone and an Android phone`);
}
export const isOnGitHub = (commit) => lines(git('branch', '-r', '--contains', commit)).length > 0;

/** After npm run check: when this exact commit is already on GitHub, it hears the news at once. */
export function tellIfPushed() {
  const commit = git('rev-parse', 'HEAD');
  if (git('status', '--porcelain') || !isOnGitHub(commit)) return;
  const { list, count } = lacking(commit);
  if (list.length) return;
  try {
    tell(commit, count);
    say('GitHub knows that this commit passed.');
  } catch {
    say('Could not tell GitHub. Sign in with: gh auth login, then: npm run check:push -- --tell');
  }
}

async function main() {
  // The second half of a push: started by the first half, waits until the commit has arrived, then tells GitHub.
  if (process.argv[2] === '--after') {
    const [commit, count] = process.argv.slice(3);
    for (let i = 0; i < 60; i++) {
      try {
        gh('api', `repos/{owner}/{repo}/git/commits/${commit}`, '--jq', '.sha');
        return tell(commit, count);
      } catch {
        await wait(3000);
      }
    }
    return;
  }
  const byGit = !process.stdin.isTTY && !process.argv.includes('--tell') && process.argv.includes('--hook');
  const commits = byGit
    ? lines(fs.readFileSync(0, 'utf8')).map((l) => l.split(' ')).filter(([, sha, to]) => !/^0+$/.test(sha) && to.startsWith('refs/heads/')).map(([, sha]) => sha)
    : [git('rev-parse', 'HEAD')];
  for (const commit of new Set(commits)) {
    const { list, count } = lacking(commit);
    if (list.length) {
      say(`${byGit ? 'Not pushed. ' : ''}This code has not passed yet:\n${list.slice(0, 8).map((l) => `  - ${l}`).join('\n')}${list.length > 8 ? `\n  - and ${list.length - 8} more` : ''}\n\nRun: npm run check\n(git push --no-verify pushes unfinished work; GitHub will not let it be merged.)`);
      process.exitCode = 1;
      return;
    }
    say(`✓ ${count} phone tests and lint passed on this code.`);
    if (byGit) spawn(process.execPath, [fileURLToPath(import.meta.url), '--after', commit, String(count)], { cwd: ROOT, detached: true, stdio: 'ignore' }).unref();
    else if (process.argv.includes('--tell')) tell(commit, count);
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
