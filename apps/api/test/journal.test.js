import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { registerModels } from '../src/models/index.js';

test('private accounts and daily journal round trip', { skip: !process.env.PEAKFIT_TEST_MONGODB_URI }, async t => {
  await mongoose.connect(process.env.PEAKFIT_TEST_MONGODB_URI, { dbName: 'journal_test_' + randomUUID().replaceAll('-', '') });
  t.after(async () => { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });
  await Promise.all(Object.values(registerModels()).map(model => model.init()));
  const server = createApp({ databaseReady: () => true }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port + '/api/';
  const request = (path, data, cookie = '') => fetch(base + path, { method: data ? 'POST' : 'GET', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: data && JSON.stringify(data) });
  const account = { email: 'runner@example.org', name: 'Runner', password: 'password-long-enough' };
  const register = await request('auth/register', account);
  assert.equal(register.status, 201);
  const cookie = register.headers.get('set-cookie').split(';')[0];
  assert.equal((await request('auth/register', account)).status, 409);
  const entries = [
    { kind: 'water', value: 250 }, { kind: 'weight', value: 70.5 },
    { kind: 'workout', label: 'Walk', value: 25 },
    { kind: 'meal', label: 'Dal', meal: 'lunch', value: 200, grams: 180, protein: 8, carbs: 24, fat: 3 },
  ];
  for (const entry of entries) assert.equal((await request('journal', entry, cookie)).status, 201);
  assert.equal((await request('journal', { kind: 'water', value: -1 }, cookie)).status, 400);
  const date = new Intl.DateTimeFormat('en-CA', { timeZone:'Asia/Kolkata', year:'numeric', month:'2-digit', day:'2-digit' }).format(new Date());
  const path = 'journal?date=' + date;
  assert.equal((await (await request(path, undefined, cookie)).json()).length, 4);
  const other = await request('auth/register', { ...account, email: 'other@example.org' });
  assert.deepEqual(await (await request(path, undefined, other.headers.get('set-cookie').split(';')[0])).json(), []);
  assert.equal((await request('auth/logout', {}, cookie)).status, 204);
  assert.equal((await request(path, undefined, cookie)).status, 401);
  assert.equal((await request('auth/login', { ...account, password: 'incorrect' })).status, 401);
  assert.equal((await request('auth/login', account)).status, 200);
});
