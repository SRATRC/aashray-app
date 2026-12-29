// The native half of the app, built once and kept until something native changes (a package, a permission, an icon).
// A run then only swaps in the new JavaScript, so testing a change does not mean building the app again.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { CACHE, ROOT, NODE, run, say, trackedFiles } from './common.mjs';
import { APP_ID } from './phones.mjs';

const require = createRequire(import.meta.url);
const WORK = path.join(CACHE, 'native-build');
// Goes up when the way this file builds the app changes.
const HOW = { ios: '', android: '-2' };

/** Changes only when the native app would change. The version number alone does not count. */
export async function fingerprint(platform) {
  const { createFingerprintAsync, SourceSkips } = require('@expo/fingerprint');
  const { hash } = await createFingerprintAsync(ROOT, {
    platforms: [platform],
    silent: true,
    sourceSkips: SourceSkips.PackageJsonScriptsAll | SourceSkips.ExpoConfigVersions | SourceSkips.ExpoConfigRuntimeVersionIfString | SourceSkips.GitIgnore,
    nativeModuleSourceType: 'package',
    configPluginSourceType: 'package',
    ignorePaths: ['ios/**', 'android/**', 'e2e/**'],
    // Android compiles pictures into the app, so a new picture needs a new build there.
    extraSources: platform === 'android' ? [{ type: 'dir', filePath: 'src/assets', reasons: ['pictures'] }] : []
  });
  return hash.slice(0, 16);
}

/** The path of the built .app or .apk for the code as it is now. Builds it when there is none yet (about 5 minutes). */
export async function nativeApp(platform) {
  const file = path.join(CACHE, 'native', `${platform}-${await fingerprint(platform)}${HOW[platform]}.${platform === 'ios' ? 'app' : 'apk'}`);
  if (fs.existsSync(file)) return file;
  say(`Building the ${platform === 'ios' ? 'iPhone' : 'Android'} app once, because something native changed. This takes some minutes.`);
  const started = Date.now();
  copyProject(platform);
  const cwd = path.join(WORK, platform);
  const log = path.join(CACHE, `native-${platform}.log`);
  fs.rmSync(log, { force: true });
  const env = { ...buildEnv(), CI: '1' };
  await run(NODE('npx'), ['expo', 'prebuild', '--platform', platform, '--no-install'], { cwd, env, log });
  const built = platform === 'ios' ? await buildIphone(cwd, env, log) : await buildAndroid(cwd, env, log);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await run('cp', ['-Rc', built, `${file}.part`]);
  fs.renameSync(`${file}.part`, file);
  // Only the last few are worth keeping: one for the main branch, one or two for the work in hand.
  const old = fs.readdirSync(path.dirname(file)).filter((f) => f.startsWith(platform)).map((f) => path.join(path.dirname(file), f))
    .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs).slice(3);
  for (const f of old) fs.rmSync(f, { recursive: true, force: true });
  say(`Built in ${Math.round((Date.now() - started) / 60000)} minutes.`);
  return file;
}

// The build happens in a copy, so the ios and android folders you may have here stay as they are.
function copyProject(platform) {
  const to = path.join(WORK, platform);
  fs.mkdirSync(to, { recursive: true });
  for (const f of fs.readdirSync(to)) if (!['ios', 'android', 'node_modules'].includes(f)) fs.rmSync(path.join(to, f), { recursive: true, force: true });
  for (const f of trackedFiles().filter((x) => !x.startsWith('e2e/'))) {
    fs.mkdirSync(path.dirname(path.join(to, f)), { recursive: true });
    fs.copyFileSync(path.join(ROOT, f), path.join(to, f));
  }
  const lock = path.join(ROOT, 'node_modules/.package-lock.json');
  const seen = path.join(to, 'node_modules/.package-lock.json');
  if (!fs.existsSync(seen) || fs.readFileSync(seen, 'utf8') !== fs.readFileSync(lock, 'utf8')) {
    fs.rmSync(path.join(to, 'node_modules'), { recursive: true, force: true });
    return run('cp', ['-Rc', path.join(ROOT, 'node_modules'), path.join(to, 'node_modules')], { sync: true });
  }
}

/** Never the real server, the real payment key or the real error tracker. */
export function buildEnv() {
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (/^(EXPO_PUBLIC_|SENTRY|GOOGLE_)/.test(k)) delete env[k];
  return {
    ...env,
    EXPO_NO_DOTENV: '1',
    EXPO_NO_TELEMETRY: '1',
    EXPO_PUBLIC_BASE_URL: 'http://localhost:9000/api/v1',
    EXPO_PUBLIC_DEV_BASE_URL: 'http://localhost:9000/api/v1',
    EXPO_PUBLIC_RAZORPAY_KEY_ID: 'rzp_test_e2e',
    SENTRY_DISABLE_AUTO_UPLOAD: 'true',
    NODE_ENV: 'production',
    LANG: 'en_US.UTF-8',
    LC_ALL: 'en_US.UTF-8',
    ANDROID_HOME: process.env.ANDROID_HOME || path.join(process.env.HOME, 'Library/Android/sdk'),
    PATH: `${path.dirname(NODE('node'))}:${process.env.PATH}`
  };
}

async function buildIphone(cwd, env, log) {
  // Xcode 27.3's compiler crashes on one line of Expo. This says the same thing in a way it accepts. Remove when Expo changes it.
  const line = path.join(cwd, 'node_modules/expo-modules-core/ios/Core/Functions/AsyncFunctionDefinition.swift');
  if (fs.existsSync(line)) fs.writeFileSync(line, fs.readFileSync(line, 'utf8').replace('case .failure(let error as any Error):', 'case .failure(let error):'));
  await run('pod', ['install'], { cwd: path.join(cwd, 'ios'), env, log });
  const target = path.join(cwd, 'ios/build');
  await run('xcodebuild', [
    '-workspace', 'Aashray.xcworkspace', '-scheme', 'Aashray', '-configuration', 'Release', '-sdk', 'iphonesimulator',
    '-destination', 'generic/platform=iOS Simulator', 'ARCHS=arm64', '-derivedDataPath', target, 'CODE_SIGNING_ALLOWED=NO', '-quiet', 'build'
  ], { cwd: path.join(cwd, 'ios'), env, log });
  const app = path.join(target, 'Build/Products/Release-iphonesimulator/Aashray.app');
  await run('/usr/libexec/PlistBuddy', ['-c', `Set :CFBundleIdentifier ${APP_ID}`, '-c', 'Set :CFBundleDisplayName Aashray test', path.join(app, 'Info.plist')]);
  return app;
}

async function buildAndroid(cwd, env, log) {
  const manifest = path.join(cwd, 'android/app/src/main/AndroidManifest.xml');
  const xml = fs.readFileSync(manifest, 'utf8');
  // The test server has no certificate; Android refuses it unless the app says plain connections are fine.
  // "debuggable" lets the speed check slow the app down. The code inside stays the release code.
  if (!/usesCleartextTraffic/.test(xml)) fs.writeFileSync(manifest, xml.replace('<application ', '<application android:usesCleartextTraffic="true" android:debuggable="true" tools:ignore="HardcodedDebugMode" '));
  const gradle = path.join(cwd, 'android/app/build.gradle');
  fs.writeFileSync(gradle, fs.readFileSync(gradle, 'utf8').replace(/applicationId '[^']+'/, `applicationId '${APP_ID}'`));
  await run('./gradlew', [':app:assembleRelease', '-PreactNativeArchitectures=arm64-v8a', '--console=plain', '-q'], { cwd: path.join(cwd, 'android'), env, log });
  return path.join(cwd, 'android/app/build/outputs/apk/release/app-release.apk');
}
