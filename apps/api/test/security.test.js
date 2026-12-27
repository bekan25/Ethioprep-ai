import test from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/app.js';

async function withServer(run) {
  const server = app.listen(0);
  try { await run(`http://127.0.0.1:${server.address().port}`); }
  finally { await new Promise(resolve => server.close(resolve)); }
}

test('public registration rejects invalid payload before database access', async () => {
  await withServer(async base => {
    const response = await fetch(base + '/api/auth/register', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'A', email: 'not-an-email', password: 'short' })
    });
    assert.equal(response.status, 400);
  });
});

test('admin dashboard requires authentication', async () => {
  await withServer(async base => {
    const response = await fetch(base + '/api/admin/overview');
    assert.equal(response.status, 401);
    assert.equal((await response.json()).error, 'Authentication required.');
  });
});

test('examination history requires authentication', async () => {
  await withServer(async base => {
    const response = await fetch(base + '/api/exams/history');
    assert.equal(response.status, 401);
  });
});
