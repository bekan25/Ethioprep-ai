import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('real authenticated app contains the primary learning areas', async () => {
  const authApp = await readFile(resolve(root, 'src/AuthApp.tsx'), 'utf8');
  const studentPage = await readFile(resolve(root, 'src/pages/StudentPage.tsx'), 'utf8');
  const adminPage = await readFile(resolve(root, 'src/pages/AdminPage.tsx'), 'utf8');
  const authPage = await readFile(resolve(root, 'src/pages/AuthPage.tsx'), 'utf8');
  assert.ok(authApp.includes('StudentPage') && authApp.includes('AdminPage'));
  for (const section of ['Timed practice exam', 'Offline question packs', 'AI study tutor', 'Exam history']) {
    assert.ok(studentPage.includes(section), `Missing student learning area: ${section}`);
  }
  assert.ok(adminPage.includes('Admin dashboard'));
  for (const mode of ['login', 'register', 'forgot', 'reset', 'offline']) assert.ok(authPage.includes(mode));
});

test('PWA manifest and generated service worker registration are configured', async () => {
  const manifest = JSON.parse(await readFile(resolve(root, 'public/manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.name, 'EthioPrep AI');
  const entry = await readFile(resolve(root, 'src/main.tsx'), 'utf8');
  assert.ok(entry.includes("register('/sw.js'"));
  const viteConfig = await readFile(resolve(root, 'vite.config.ts'), 'utf8');
  assert.ok(viteConfig.includes("fileName: 'sw.js'"));
  assert.ok(viteConfig.includes('PRECACHE_URLS'));
  assert.ok(viteConfig.includes("url.pathname.startsWith('/api/')"));
});
