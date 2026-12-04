import assert from 'node:assert/strict';
import { randomBytes, randomUUID, scryptSync } from 'node:crypto';
import { once } from 'node:events';
import test from 'node:test';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import sharp from 'sharp';
import { createApp } from '../src/app.js';
import { registerModels } from '../src/models/index.js';
import { applyCollectionValidator } from '../src/models/validation.js';
import { checkPassword, hashPassword, issueSession, readSession, securityConfig } from '../src/security.js';

test('production settings require a signing key and an HTTPS site', () => {
  const env = { NODE_ENV: 'production', WEB_ORIGIN: 'https://peakfit.example' };
  assert.throws(() => securityConfig(env), /JWT_SECRET/);
  assert.throws(() => securityConfig({ ...env, JWT_SECRET: 'short' }), /JWT_SECRET/);
  env.JWT_SECRET = randomBytes(32).toString('hex');
  assert.throws(() => securityConfig(env, 'http://peakfit.example'), /HTTPS/);
  assert.throws(() => securityConfig({ ...env, TRUSTED_PROXY_IPS: 'true' }), /proxy IP/);
  const config = securityConfig(env);
  assert.equal(config.cookie.secure, true);
  assert.deepEqual(config.allowedOrigins, [env.WEB_ORIGIN]);
});

test('signed sessions check expiry and signing key', t => {
  const key = randomBytes(32);
  const id = new mongoose.Types.ObjectId().toString();
  const session = issueSession(id, key);
  const req = { headers: { cookie: 'peakfit_session=' + session.token } };
  const claims = jwt.verify(session.token, key);
  assert.deepEqual(Object.keys(claims).sort(), ['aud','exp','iat','iss','jti','sub']);
  assert.equal(readSession(req, key)._id, id);
  assert.equal(readSession(req, randomBytes(32)), null);
  t.mock.timers.enable({ apis: ['Date'], now: session.state.sessionExpiresAt.getTime() });
  assert.equal(readSession(req, key), null);
});

test('long Unicode passphrases retain differences after byte 72', async () => {
  const prefix = '界'.repeat(25);
  const hash = await hashPassword(prefix + 'one');
  assert.equal(await checkPassword(prefix + 'one', hash), true);
  assert.equal(await checkPassword(prefix + 'two', hash), false);
});

test('private photos, existing accounts, request limits and database validation', { skip: !process.env.PEAKFIT_TEST_MONGODB_URI }, async t => {
  await mongoose.connect(process.env.PEAKFIT_TEST_MONGODB_URI, { dbName: 'security_' + randomUUID().replaceAll('-', '') });
  t.after(async () => { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });
  const models = registerModels();
  await Promise.all(Object.values(models).map(model => model.init()));
  const config = securityConfig({ JWT_SECRET: randomBytes(32).toString('hex') });
  async function serve() {
    const server = createApp({ config, databaseReady: () => true }).listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise(resolve => server.close(resolve)));
    return 'http://127.0.0.1:' + server.address().port + '/api/';
  }
  const base = await serve();
  const post = (path, data, cookie = '', baseURL = base) => fetch(baseURL + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify(data),
  });
  const cookieOf = result => result.headers.get('set-cookie').split(';')[0];
  const password = 'sample user passphrase';
  const email = 'existing@example.test';
  const salt = randomBytes(16).toString('hex');
  const oldHash = salt + '.' + scryptSync(password, salt, 64).toString('hex');
  const existing = await models.User.create({ email, name: 'Existing', passwordHash: oldHash });
  const login = await post('auth/login', { email, password });
  assert.equal(login.status, 200);
  assert.match(login.headers.get('set-cookie'), /HttpOnly/i);
  assert.match(login.headers.get('set-cookie'), /SameSite=Strict/i);
  const owner = cookieOf(login);
  const stored = await models.User.findById(existing.id).select('+passwordHash +sessionDigest');
  assert.match(stored.passwordHash, /^\$2b\$12\$/);
  assert.equal(stored.toJSON().passwordHash, undefined);
  assert.ok(stored.sessionDigest && !owner.includes(stored.sessionDigest));
  const other = cookieOf(await post('auth/register', { email: 'other@example.test', name: 'Other', password }));
  assert.equal((await post('wellness/profile', { name: 'Ok', role: 'admin' }, owner)).status, 400);
  assert.equal((await post('wellness/profile', { age: '25' }, owner)).status, 400);
  assert.equal((await post('journal', [], owner)).status, 400);
  const untrusted = await fetch(base + 'wellness/profile', { headers: { Origin: 'https://other.example', Cookie: owner } });
  assert.equal(untrusted.status, 403);
  assert.equal(untrusted.headers.get('access-control-allow-origin'), null);
  const preflight = await fetch(base + 'photos/before', {
    method: 'OPTIONS', headers: { Origin: 'http://127.0.0.1:5173', 'Access-Control-Request-Method': 'PUT' },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-credentials'), 'true');

  const photo = (method, cookie = '', body, type = 'image/png') => fetch(base + 'photos/before', {
    method, headers: { Cookie: cookie, 'Content-Type': type }, body,
  });
  assert.equal((await photo('GET')).status, 401);
  const png = await sharp({ create: { width: 16, height: 12, channels: 3, background: 'green' } }).withMetadata().png().toBuffer();
  assert.equal((await photo('PUT', owner, png)).status, 204);
  assert.equal((await photo('PUT', owner, png, 'image/jpeg')).status, 415);
  assert.equal((await photo('PUT', owner, Buffer.alloc(4 * 1024 * 1024 + 1))).status, 413);
  const list = await (await fetch(base + 'photos', { headers: { Cookie: owner } })).json();
  assert.deepEqual(Object.keys(list[0]).sort(), ['slot','updatedAt']);
  assert.equal((await photo('GET', other)).status, 404);
  assert.equal((await photo('DELETE', other)).status, 204);
  const image = await photo('GET', owner);
  assert.equal(image.status, 200);
  assert.equal(image.headers.get('cache-control'), 'no-store');
  assert.match(image.headers.get('content-type'), /image\/jpeg/);
  const meta = await sharp(Buffer.from(await image.arrayBuffer())).metadata();
  assert.equal(meta.format, 'jpeg');
  assert.equal(meta.exif, undefined);
  assert.equal((await photo('DELETE', owner)).status, 204);
  assert.equal((await photo('GET', owner)).status, 404);

  // Confirm both new collection validation and repeatable setup for existing collections.
  const invalidLog = { userId: existing._id, occurredAt: new Date(), volumeMl: -1 };
  await assert.rejects(models.WaterLog.collection.insertOne(invalidLog), { code: 121 });
  await applyCollectionValidator(models.WaterLog);
  await applyCollectionValidator(models.WaterLog);
  await assert.rejects(models.WaterLog.collection.insertOne({ ...invalidLog, volumeMl: '250' }), { code: 121 });
  assert.equal((await post('auth/logout', {}, owner)).status, 204);
  assert.equal((await photo('GET', owner)).status, 401);

  // Fill the current bucket, then check that a separate API instance enforces it too.
  const otherBase = await serve();
  let limited;
  for (let i = 0; i < 31; i++) {
    limited = await post('auth/login', { email: '', password: '' });
    if (limited.status === 429) break;
  }
  assert.equal(limited.status, 429);
  const shared = await post('auth/login', { email: '', password: '' }, '', otherBase);
  assert.equal(shared.status, 429);
  assert.ok(Number(shared.headers.get('retry-after')) > 0);
});
