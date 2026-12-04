import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createApp } from '../src/app.js';

test('API smoke contract', async (t) => {
  let connected = false;
  const server = createApp({ databaseConfigured: true, databaseReady: () => connected }).listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())));
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const live = await fetch(base + '/api/health', { headers: { Origin: 'http://localhost:5173' } });
  assert.equal(live.status, 200);
  assert.equal(live.headers.get('access-control-allow-origin'), 'http://localhost:5173');
  assert.equal(live.headers.get('x-content-type-options'), 'nosniff');
  assert.deepEqual(await live.json(), { status: 'ok', service: 'peakfit-api' });
  const offline = await fetch(base + '/api/ready');
  assert.equal(offline.status, 503);
  assert.deepEqual(await offline.json(), { status: 'unavailable', database: 'disconnected' });
  connected = true;
  const ready = await fetch(base + '/api/ready');
  assert.equal(ready.status, 200);
  assert.deepEqual(await ready.json(), { status: 'ready', database: 'connected' });
  const missing = await fetch(base + '/api/missing');
  assert.equal(missing.status, 404);
  const malformed = await fetch(base + '/api/missing', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' });
  assert.equal(malformed.status, 400);
});
