import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const APP_URL = process.env.E2E_APP_URL || 'http://127.0.0.1:4175';
const TEST_EMAIL = `e2e-sync-${Date.now()}@habitat.local`;
const TEST_PASSWORD = 'habitat-e2e-password-123';

function log(step, detail = '') {
  const ts = new Date().toISOString().slice(11, 23);
  console.log(`[${ts}] ${step}${detail ? ` — ${detail}` : ''}`);
}

async function waitForHttp(url, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return;
    } catch {
      // Retry until ready
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function signInOnDevice(page, label, email, password) {
  log(label, `Opening ${APP_URL}/?emulator=1`);
  await page.goto(`${APP_URL}/?emulator=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('input[aria-label="Emulator email"]', { timeout: 20000 });
  await page.fill('input[aria-label="Emulator email"]', email);
  await page.fill('input[aria-label="Emulator password"]', password);
  await page.click('button:has-text("Sign in Emulator Account")');
  await page
    .locator(
      'button:has-text("Skip Wizard"), button:has-text("+ New"), button:has-text("Menu")'
    )
    .first()
    .waitFor({ state: 'visible', timeout: 25000 });
  log(label, 'Signed in successfully');
}

async function createHabitViaUi(page, name) {
  const ackBtn = page.locator('button:has-text("Acknowledge")').first();
  if (await ackBtn.isVisible().catch(() => false)) {
    await ackBtn.click();
  }
  const plusNew = page.locator('button:has-text("+ New")').first();
  if (await plusNew.isVisible().catch(() => false)) {
    await plusNew.click();
  } else {
    await page.goto(`${APP_URL}/habits/new?emulator=1`, { waitUntil: 'domcontentloaded' });
  }
  const input = page.locator('input[placeholder*="Drink" i], input[aria-label*="Habit Name" i], form input[type="text"]').first();
  await input.waitFor({ state: 'visible', timeout: 10000 });
  await input.fill(name);
  await page.click('button:has-text("Create Habit")');
  await page.waitForSelector(`text=${name}`, { timeout: 15000 });
}

async function ensureEmulatorTestUser(email, password, displayName = 'Emulator Tester') {
  const res = await fetch(
    'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-emulator-api-key',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password,
        displayName,
        returnSecureToken: true,
      }),
    }
  );
  if (!res.ok) {
    const body = await res.text();
    if (!body.includes('EMAIL_EXISTS')) {
      throw new Error(`Failed to pre-create emulator user: ${res.status} ${body}`);
    }
  }
}

async function main() {
  log('Setup', 'Starting Vite dev server on port 4175 with Firebase Emulator enabled');
  const viteProc = spawn(
    process.execPath,
    ['./node_modules/vite/bin/vite.js', '--port', '4175', '--host', '127.0.0.1', '--bypass-lock'],
    {
      env: {
        ...process.env,
        VITE_USE_FIREBASE_EMULATOR: 'true',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );

  viteProc.stdout.on('data', (d) => {
    const s = d.toString().trim();
    if (s) console.log(`[vite] ${s}`);
  });
  viteProc.stderr.on('data', (d) => {
    const s = d.toString().trim();
    if (s) console.error(`[vite:err] ${s}`);
  });

  const browser = await chromium.launch();
  const errors = [];

  try {
    await waitForHttp(`${APP_URL}/`);
    await waitForHttp('http://127.0.0.1:9099/');
    await waitForHttp('http://127.0.0.1:8080/');
    await ensureEmulatorTestUser(TEST_EMAIL, TEST_PASSWORD);
    log('Setup', 'Vite + Auth Emulator (9099) + Firestore Emulator (8080) ready');

    // Device A & Device B: two completely isolated browser contexts
    const contextA = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const contextB = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();

    let allowOfflineConsoleErrors = false;
    pageA.on('pageerror', (err) => errors.push(`A pageerror: ${err.message}`));
    pageB.on('pageerror', (err) => errors.push(`B pageerror: ${err.message}`));
    pageA.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (allowOfflineConsoleErrors && text.includes('ERR_INTERNET_DISCONNECTED')) {
          return;
        }
        errors.push(`A console.error: ${text}`);
      }
    });
    pageB.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`B console.error: ${msg.text()}`);
    });

    // Sign both devices into the EXACT same test user in Auth Emulator
    await signInOnDevice(pageA, 'Device A', TEST_EMAIL, TEST_PASSWORD);
    const skipBtn = pageA.locator('button:has-text("Skip Wizard")');
    if (await skipBtn.isVisible().catch(() => false)) {
      await skipBtn.click();
      await pageA.waitForSelector('button:has-text("+ New")', { timeout: 15000 });
    }

    await signInOnDevice(pageB, 'Device B', TEST_EMAIL, TEST_PASSWORD);
    // Ensure Device B exited setup cleanly via cloud onboardingCompleted: true
    await pageB.waitForSelector('button:has-text("+ New")', { timeout: 15000 });
    assert.equal(
      await pageB.locator('button:has-text("Skip Wizard")').count(),
      0,
      'Device B must not remain stuck in OnboardingWizard after Device A finished onboarding'
    );

    // 1. Create on A -> appears on B
    log('Test 1', 'Device A creates "Morning Cold Plunge"');
    await createHabitViaUi(pageA, 'Morning Cold Plunge');
    await pageB.waitForSelector('text=Morning Cold Plunge', { timeout: 10000 });
    log('Test 1 PASS', '"Morning Cold Plunge" synced to Device B');

    // 2. Complete on B -> appears on A
    log('Test 2', 'Device B completes "Morning Cold Plunge"');
    await pageB.click('button[aria-label="Complete Morning Cold Plunge"]');
    await pageA.waitForSelector('button[aria-label="Undo Morning Cold Plunge"]', {
      timeout: 10000,
    });
    log('Test 2 PASS', 'Completion on Device B synced to Device A');

    // 3. Edit on A -> appears on B
    log('Test 3', 'Device A edits "Morning Cold Plunge" -> "Morning Cold Plunge v2"');
    await pageA.goto(`${APP_URL}/habits?emulator=1`, { waitUntil: 'domcontentloaded' });
    await pageA.waitForSelector('text=Morning Cold Plunge', { timeout: 10000 });
    await pageA.locator('.retro-window', { hasText: 'Morning Cold Plunge' }).locator('button:has-text("Edit")').click();
    const editInput = pageA.locator('input[placeholder*="Drink" i]').first();
    await editInput.waitFor({ state: 'visible', timeout: 10000 });
    await editInput.fill('Morning Cold Plunge v2');
    await pageA.click('button:has-text("Save Changes")');
    await pageB.waitForSelector('text=Morning Cold Plunge v2', { timeout: 10000 });
    log('Test 3 PASS', 'Habit rename synced to Device B');

    // 4. Create on B -> Delete on B -> disappears on A
    log('Test 4', 'Device B creates and deletes "Evening Walk"');
    await createHabitViaUi(pageB, 'Evening Walk');
    await pageA.locator('nav button:has-text("Today")').first().click();
    await pageA.waitForSelector('text=Evening Walk', { timeout: 10000 });

    await pageB.goto(`${APP_URL}/habits?emulator=1`, { waitUntil: 'domcontentloaded' });
    const eveningCard = pageB.locator('.retro-window', { hasText: 'Evening Walk' }).first();
    await eveningCard.waitFor({ state: 'visible', timeout: 10000 });
    await eveningCard.locator('button:has-text("Delete")').click();
    await pageB.locator('.retro-modal-backdrop button:has-text("Delete")').click();
    await pageA.waitForFunction(
      () => !document.body.innerText.includes('Evening Walk'),
      null,
      { timeout: 10000 }
    );
    log('Test 4 PASS', 'Delete on Device B propagated as tombstone and disappeared on Device A');

    // 5. Offline A edits + Online B edits -> Reconnect -> converge with zero duplicates/loss
    log('Test 5', 'Device A goes OFFLINE and creates "Offline Journal"; Device B creates "Online Stretching"');
    allowOfflineConsoleErrors = true;
    await contextA.setOffline(true);
    await pageA.evaluate(() => window.dispatchEvent(new Event('offline')));
    await createHabitViaUi(pageA, 'Offline Journal');

    await createHabitViaUi(pageB, 'Online Stretching');
    await pageB.waitForSelector('text=Online Stretching', { timeout: 10000 });

    log('Test 5', 'Reconnecting Device A to network');
    await contextA.setOffline(false);
    await pageA.evaluate(() => window.dispatchEvent(new Event('online')));

    await pageA.waitForSelector('text=Online Stretching', { timeout: 20000 });
    await pageA.waitForSelector('text=Offline Journal', { timeout: 15000 });
    allowOfflineConsoleErrors = false;
    await pageB.goto(`${APP_URL}/?emulator=1`, { waitUntil: 'domcontentloaded' });
    await pageB.waitForSelector('text=Offline Journal', { timeout: 20000 });
    await pageB.waitForSelector('text=Online Stretching', { timeout: 15000 });

    // Assert zero duplicate occurrences of any habit on both A and B
    for (const [name, p] of [
      ['Device A', pageA],
      ['Device B', pageB],
    ]) {
      for (const hTitle of ['Morning Cold Plunge v2', 'Offline Journal', 'Online Stretching']) {
        const count = await p.locator(`article[aria-label="Habit: ${hTitle}"]`).count();
        assert.equal(count, 1, `${name} expected exactly 1 card for "${hTitle}", found ${count}`);
      }
    }
    log('Test 5 PASS', 'Offline A + Online B converged cleanly with zero duplicates and zero lost writes');

    // 6. Fresh 3rd Device C signs into the same account -> never runs onboarding or overwrites existing data
    log('Test 6', 'Fresh Device C signing in');
    const contextC = await browser.newContext({ viewport: { width: 412, height: 915 } });
    const pageC = await contextC.newPage();
    pageC.on('pageerror', (err) => errors.push(`C pageerror: ${err.message}`));
    await signInOnDevice(pageC, 'Device C', TEST_EMAIL, TEST_PASSWORD);

    await pageC.waitForSelector('text=Morning Cold Plunge v2', { timeout: 15000 });
    await pageC.waitForSelector('text=Offline Journal', { timeout: 15000 });
    await pageC.waitForSelector('text=Online Stretching', { timeout: 15000 });
    assert.equal(
      await pageC.locator('button:has-text("Skip Wizard")').count(),
      0,
      'Fresh Device C must never show OnboardingWizard when remote data exists'
    );
    await pageC.waitForSelector('button[aria-label="Undo Morning Cold Plunge v2"]', {
      timeout: 10000,
    });

    // Open Sync Lab on Device C to verify live diagnostics
    await pageC.goto(`${APP_URL}/settings?emulator=1`, { waitUntil: 'domcontentloaded' });
    await pageC.waitForSelector('text=Sync Lab — Cloud Diagnostics', { timeout: 10000 });
    await pageC.waitForSelector('text=local=3 / server=3', { timeout: 10000 });
    const syncLabText = await pageC.locator('.retro-window', { hasText: 'Sync Lab' }).innerText();
    assert.ok(syncLabText.includes('EMULATOR'), 'Sync Lab must show EMULATOR active');
    assert.ok(syncLabText.includes(TEST_EMAIL), 'Sync Lab must show signed-in email');
    assert.ok(syncLabText.includes('local=3 / server=3'), `Sync Lab habits count mismatch:\n${syncLabText}`);
    await pageC.click('button:has-text("Force pull")');
    await contextC.close();
    log('Test 6 PASS', 'Fresh Device C pulled all 3 habits + check-in without overwriting server data');

    // Verify Device A still sees all 3 habits and zero duplicates after C signed in
    await pageA.reload({ waitUntil: 'domcontentloaded' });
    await pageA.waitForSelector('text=Morning Cold Plunge v2', { timeout: 10000 });
    await pageA.waitForSelector('text=Offline Journal', { timeout: 10000 });
    await pageA.waitForSelector('text=Online Stretching', { timeout: 10000 });

    if (errors.length > 0) {
      throw new Error(`Console/page errors detected:\n${errors.join('\n')}`);
    }
    log('ALL PASS', 'Two-device + offline/reconnect + fresh third device E2E test passed cleanly!');
  } catch (err) {
    try {
      const contexts = browser.contexts();
      for (let i = 0; i < contexts.length; i++) {
        for (const p of contexts[i].pages()) {
          const text = await p.evaluate(() => document.body?.innerText?.slice(0, 600)).catch(() => '');
          console.error(`[DEBUG ctx${i} ${p.url()}] BODY:\n${text}`);
        }
      }
      if (errors.length > 0) {
        console.error('[DEBUG ERRORS]:\n' + errors.join('\n'));
      }
    } catch {
      // Ignore debug dump error
    }
    throw err;
  } finally {
    await browser.close();
    viteProc.kill();
  }
}

main().catch((err) => {
  console.error('E2E SYNC TEST FAILED:', err);
  process.exit(1);
});
