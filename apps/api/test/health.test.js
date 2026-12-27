import test from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/app.js';

test('health endpoint reports database connectivity accurately', async () => {
  const server = app.listen(0);
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/health`);
    assert.ok(response.status === 200 || response.status === 503);
    const body = await response.json();
    assert.equal(body.service, 'ethioprep-api');
    if (response.status === 200) {
      assert.equal(body.status, 'ok');
      assert.equal(body.database, 'connected');
    } else {
      assert.equal(body.status, 'error');
      assert.equal(body.database, 'unavailable');
    }
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('unknown routes return JSON 404', async () => {
  const server = app.listen(0);
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/missing`);
    assert.equal(response.status, 404);
    assert.equal((await response.json()).error, 'Route not found.');
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
