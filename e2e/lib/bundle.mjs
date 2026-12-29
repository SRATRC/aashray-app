// The JavaScript half of the app: bundled from the code as it is now and put into the native app that is already built.
import fs from 'node:fs';
import path from 'node:path';
import { CACHE, ROOT, NODE, hash, run, trackedFiles } from './common.mjs';
import { buildEnv, nativeApp } from './native.mjs';

const REAL_SERVERS = ['aashray.vitraagvigyaan.org/api', 'aashray-backend.onrender.com/api', 'rzp_live_'];

/** Changes when anything that ends up in the JavaScript changes. */
export function codeHash(mode = 'flows') {
  const files = trackedFiles().filter((f) => (mode === 'speed' || f !== 'e2e/app/meter.tsx') && /^(src\/|e2e\/app\/|package-lock\.json|global\.css|(babel|metro|tailwind|app)\.config\.js)/.test(f));
  return hash(mode, ...files.flatMap((f) => [f, fs.readFileSync(path.join(ROOT, f))]));
}

/**
 * Makes the test app for a phone. mode "flows" marks every function that runs; mode "speed" is the plain release code
 * plus the speed meter; mode "ship" is the code exactly as the store build has it.
 */
export async function testApp(platform, mode = 'flows') {
  const native = await nativeApp(platform);
  const ios = platform === 'ios';
  const code = codeHash(mode);
  const app = path.join(CACHE, 'apps', `${platform}-${mode}-${hash(path.basename(native), code)}.${ios ? 'app' : 'apk'}`);
  if (fs.existsSync(app)) return app;
  const js = await bundle(platform, mode, code);
  fs.mkdirSync(path.dirname(app), { recursive: true });
  fs.rmSync(`${app}.part`, { recursive: true, force: true });
  await run('cp', ['-Rc', native, `${app}.part`]);
  if (ios) {
    await run('cp', ['-R', `${js}/assets/.`, js + '/main.jsbundle', `${app}.part/`]);
    await run('codesign', ['-s', '-', '-f', '--deep', '--preserve-metadata=entitlements', `${app}.part`]);
  } else await repackAndroid(`${app}.part`, js);
  fs.renameSync(`${app}.part`, app);
  prune(path.dirname(app), `${platform}-${mode}`, 4);
  return app;
}

/** Bundles the JavaScript and turns it into what the phone runs. Fails when a real server address got in. */
export async function bundle(platform, mode, code = codeHash(mode)) {
  const to = path.join(CACHE, 'js', `${platform}-${mode}-${code}`);
  if (fs.existsSync(path.join(to, 'done'))) return to;
  fs.rmSync(to, { recursive: true, force: true });
  fs.mkdirSync(path.join(to, 'assets'), { recursive: true });
  const plain = mode === 'ship';
  const env = { ...buildEnv(), CI: '1', E2E_BUILD: mode, ...(!plain && { EXPO_OVERRIDE_METRO_CONFIG: path.join(ROOT, 'e2e/app/metro.config.cjs') }) };
  await run(NODE('npx'), [
    'expo', 'export:embed', '--platform', platform, '--dev', 'false', '--minify', plain ? 'true' : 'false',
    '--entry-file', plain ? 'node_modules/expo-router/entry.js' : 'e2e/app/entry.tsx',
    '--bundle-output', path.join(to, 'bundle.js'), '--assets-dest', path.join(to, 'assets')
  ], { env, log: path.join(to, 'log') });
  const text = fs.readFileSync(path.join(to, 'bundle.js'), 'utf8');
  const real = REAL_SERVERS.filter((s) => text.includes(s));
  if (real.length) throw new Error(`The test app would talk to a real server (${real.join(', ')}). Look for a fixed address in the code or a .env file.`);
  const compiler = ['hermes-compiler/hermesc/osx-bin/hermesc', 'react-native/sdks/hermesc/osx-bin/hermesc', 'hermes-compiler/hermesc/linux64-bin/hermesc']
    .map((p) => path.join(ROOT, 'node_modules', p)).find((p) => fs.existsSync(p) && (process.platform === 'darwin') === p.includes('osx'));
  await run(compiler, ['-O', '-emit-binary', '-w', '-out', path.join(to, platform === 'ios' ? 'main.jsbundle' : 'index.android.bundle'), path.join(to, 'bundle.js')]);
  fs.writeFileSync(path.join(to, 'done'), '');
  prune(path.dirname(to), `${platform}-${mode}`, 4);
  return to;
}

async function repackAndroid(apk, js) {
  const sdk = path.join(process.env.ANDROID_HOME || path.join(process.env.HOME, 'Library/Android/sdk'), 'build-tools');
  const tools = path.join(sdk, fs.readdirSync(sdk).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).pop());
  const work = `${apk}.work`;
  fs.rmSync(work, { recursive: true, force: true });
  fs.mkdirSync(path.join(work, 'assets'), { recursive: true });
  fs.copyFileSync(path.join(js, 'index.android.bundle'), path.join(work, 'assets/index.android.bundle'));
  await run('zip', ['-dq', apk, 'assets/index.android.bundle', 'META-INF/*.SF', 'META-INF/*.RSA', 'META-INF/*.MF'], { allowFail: true });
  await run('zip', ['-0q', apk, 'assets/index.android.bundle'], { cwd: work });
  await run(path.join(tools, 'zipalign'), ['-f', '-P', '16', '4', apk, `${apk}.aligned`]);
  const key = path.join(CACHE, 'native-build/android/android/app/debug.keystore');
  await run(path.join(tools, 'apksigner'), ['sign', '--ks', key, '--ks-pass', 'pass:android', '--out', apk, `${apk}.aligned`]);
  for (const f of [`${apk}.aligned`, `${apk}.idsig`, work]) fs.rmSync(f, { recursive: true, force: true });
}

function prune(folder, start, keep) {
  const all = fs.readdirSync(folder).filter((f) => f.startsWith(start) && !f.includes('.part')).map((f) => path.join(folder, f));
  for (const f of all.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs).slice(keep)) fs.rmSync(f, { recursive: true, force: true });
}
