import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import test from 'node:test';

const uri = process.env.PEAKFIT_TEST_MONGODB_URI;

test('server reports ready after connecting to MongoDB', { skip: !uri, timeout: 15_000 }, async (t) => {
  const port = process.env.PEAKFIT_TEST_PORT || '33001';
  const server = spawn(process.execPath, ['src/server.js'], {
    env: { ...process.env, MONGODB_URI: uri, HOST: '127.0.0.1', PORT: port, NODE_ENV: 'test' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const exited = once(server, 'exit');
  t.after(async () => {
    if (server.exitCode === null && server.signalCode === null) server.kill();
    await exited;
  });
  await Promise.race([
    (async () => {
      for await (const chunk of server.stdout) {
        if (chunk.toString().includes('PeakFit API listening')) return;
      }
      throw new Error('The server closed stdout before readiness.');
    })(),
    exited.then(([code]) => { throw new Error('The server exited during startup with code ' + code); }),
  ]);
  const response = await fetch('http://127.0.0.1:' + port + '/api/ready');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ready', database: 'connected' });
});

