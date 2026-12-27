import test from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/app.js';

test('health endpoint returns service status', async () => {
  const server = app.listen(0);
  try {
    const address = server.address();
    const response = await fetch(`http://127.0.0.1:${address.port}/api/health`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.status, 'ok');
    assert.equal(body.service, 'ethioprep-api');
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
