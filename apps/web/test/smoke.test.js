import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
test('student app contains all primary learning areas', async () => {
  const source = await readFile(resolve(root, 'src/App.tsx'), 'utf8');
  for (const section of ['Overview', 'My subjects', 'Practice exam', 'AI tutor', 'Study plan']) assert.ok(source.includes(section));
});
test('PWA manifest and service worker are present', async () => {
  const manifest = JSON.parse(await readFile(resolve(root, 'public/manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.name, 'EthioPrep AI');
  const worker = await readFile(resolve(root, 'public/sw.js'), 'utf8');
  assert.ok(worker.includes('addEventListener'));
});