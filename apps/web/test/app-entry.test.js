import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = new URL('../src/', import.meta.url);

test('production entrypoint mounts the authenticated application', async () => {
  const main = await readFile(new URL('main.tsx', source), 'utf8');
  const authApp = await readFile(new URL('AuthApp.tsx', source), 'utf8');
  assert.match(main, /from ['"]\.\/AuthApp['"]/);
  assert.doesNotMatch(main, /from ['"]\.\/App['"]/);
  assert.match(authApp, /export default function AuthApp\s*\(/);
});

test('the retired mock demo is not present in the source tree', async () => {
  await assert.rejects(readFile(new URL('App.tsx', source), 'utf8'), { code: 'ENOENT' });
});
