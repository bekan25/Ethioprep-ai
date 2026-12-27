import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { app } from '../src/app.js';

async function withServer(run) {
  const server = app.listen(0);
  try { await run(`http://127.0.0.1:${server.address().port}`); }
  finally { await new Promise(resolve => server.close(resolve)); }
}

test('refresh endpoint requires the HttpOnly refresh cookie', async () => {
  await withServer(async base => {
    const response = await fetch(base + '/api/auth/refresh', { method: 'POST' });
    assert.equal(response.status, 401);
    assert.ok(response.headers.get('set-cookie')?.includes('ethioprep_refresh='));
  });
});

test('login throttling is per normalized account, not shared IP', async () => {
  await withServer(async base => {
    const emailA = `rate-a-${randomUUID()}@example.test`;
    const emailB = `rate-b-${randomUUID()}@example.test`;
    async function attempt(email) {
      return fetch(base + '/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password: 'incorrect-password' })
      });
    }
    for (let i = 0; i < 8; i++) assert.notEqual((await attempt(emailA)).status, 429);
    assert.equal((await attempt(emailA)).status, 429);
    for (let i = 0; i < 8; i++) assert.notEqual((await attempt(emailB)).status, 429);
  });
});

test('password reset rejects malformed confirmation before database access', async () => {
  await withServer(async base => {
    const response = await fetch(base + '/api/auth/password-reset/confirm', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: 'short', password: 'short' })
    });
    assert.equal(response.status, 400);
  });
});
