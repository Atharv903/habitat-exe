import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const mode = process.argv[2] === 'release' ? 'release' : 'debug';
const rootDir = process.cwd();
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const version = pkg.version || '1.0.0';

const env = { ...process.env };
if (!env.ANDROID_HOME && !env.ANDROID_SDK_ROOT) {
  const winSdk = 'C:\\Android\\Sdk';
  const localSdk = path.join(os.homedir(), 'AppData', 'Local', 'Android', 'Sdk');
  if (fs.existsSync(winSdk)) {
    env.ANDROID_HOME = winSdk;
    env.ANDROID_SDK_ROOT = winSdk;
  } else if (fs.existsSync(localSdk)) {
    env.ANDROID_HOME = localSdk;
    env.ANDROID_SDK_ROOT = localSdk;
  }
}

if (mode === 'release' && !env.HABITAT_KEYSTORE_PATH) {
  const defaultReleaseKs = path.join(os.homedir(), '.android', 'habitat-release.keystore');
  if (fs.existsSync(defaultReleaseKs)) {
    env.HABITAT_KEYSTORE_PATH = defaultReleaseKs;
    env.HABITAT_KEYSTORE_PASSWORD = env.HABITAT_KEYSTORE_PASSWORD || 'habitatRelease2026!';
    env.HABITAT_KEY_ALIAS = env.HABITAT_KEY_ALIAS || 'habitat-release';
    env.HABITAT_KEY_PASSWORD = env.HABITAT_KEY_PASSWORD || 'habitatRelease2026!';
  }
}

const run = (cmd, cwd = rootDir) => {
  console.log(`\n> ${cmd}`);
  execSync(cmd, { cwd, env, stdio: 'inherit' });
};

run('npm run build');
run('npx cap sync android');

const androidDir = path.join(rootDir, 'android');
const gradlew = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
if (mode === 'debug') {
  run(`${gradlew} assembleDebug`, androidDir);
} else {
  run(`${gradlew} assembleRelease bundleRelease`, androidDir);
}

const releaseDir = path.join(rootDir, 'release');
fs.mkdirSync(releaseDir, { recursive: true });

if (mode === 'debug') {
  const srcApk = path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
  const dstApk = path.join(releaseDir, `habitat-v${version}-debug.apk`);
  fs.copyFileSync(srcApk, dstApk);
  console.log(`\nBuilt debug APK: ${dstApk}`);
} else {
  const srcApk = path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk');
  const dstApk = path.join(releaseDir, `habitat-v${version}-release.apk`);
  fs.copyFileSync(srcApk, dstApk);
  console.log(`\nBuilt signed release APK: ${dstApk}`);

  const srcAab = path.join(androidDir, 'app', 'build', 'outputs', 'bundle', 'release', 'app-release.aab');
  if (fs.existsSync(srcAab)) {
    const dstAab = path.join(releaseDir, `habitat-v${version}-release.aab`);
    fs.copyFileSync(srcAab, dstAab);
    console.log(`Built signed release AAB: ${dstAab}`);
  }
}
