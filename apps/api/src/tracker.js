import { wellnessRouter } from './wellness.js';
import { Router } from 'express';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { registerModels } from './models/index.js';

const derive = promisify(scrypt);
const digest = token => createHash('sha256').update(token).digest('hex');
const duration = 7 * 86400000;
const cookie = { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/api' };
const invalid = (res, message) => res.status(400).json({ error: { message } });
const tokenOf = req => req.headers.cookie?.match(/(?:^|;\s*)peakfit_session=([a-f0-9]{64})(?:;|$)/)?.[1];

export function trackerRouter({ allowedOrigins, databaseReady }) {
  const router = Router();
  const { User, WaterLog, Workout, WeightRecord, FoodLog } = registerModels();
  const trackers = {
    water: { model: WaterLog, field: 'volumeMl' },
    workout: { model: Workout, field: 'durationMinutes' },
    weight: { model: WeightRecord, field: 'weightKg' },
    meal: { model: FoodLog, field: 'consumed.caloriesKcal' },
  };
  router.use(['/auth', '/journal', '/wellness'], (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!databaseReady()) return res.status(503).json({ error: { message: 'The database is offline. Please try again shortly.' } });
    if (req.method !== 'GET' && (req.headers.origin && !allowedOrigins.includes(req.headers.origin) || !req.is('application/json'))) {
      return res.status(403).json({ error: { message: 'Request origin or content type is invalid.' } });
    }
    next();
  });
  const attempts = new Map();
  router.post(['/auth/register', '/auth/login', '/auth/forgot', '/auth/reset'], (req, res, next) => {
    const now = Date.now();
    for (const [ip, attempt] of attempts) if (attempt.until <= now) attempts.delete(ip);
    const attempt = attempts.get(req.ip) ?? { count: 0, until: now + 600000 };
    attempts.set(req.ip, attempt);
    if (++attempt.count > 30) return res.status(429).json({ error: { message: 'Too many attempts. Try again in ten minutes.' } });
    next();
  });
  router.post('/auth/forgot', async (req, res) => {
    const email = req.body?.email;
    if (typeof email !== 'string' || email.length > 254) return invalid(res, 'Enter a valid email.');
    if (!process.env.RESEND_API_KEY || !process.env.RESET_FROM_EMAIL) {
      return res.status(503).json({ error: { message: 'Password-reset email is not configured.' } });
    }
    const token = randomBytes(32).toString('hex');
    const account = await User.findOneAndUpdate({ email: email.trim().toLowerCase() }, {
      resetDigest: digest(token), resetExpiresAt: new Date(Date.now() + 1800000),
    }).select('email');
    if (account) {
      const link = new URL('/forgot-password', allowedOrigins[0]);
      link.hash = token;
      try {
        const sent = await fetch('https://api.resend.com/emails', {
          method:'POST', signal:AbortSignal.timeout(10000),
          headers:{ Authorization:'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type':'application/json' },
          body:JSON.stringify({ from:process.env.RESET_FROM_EMAIL, to:account.email, subject:'Reset your PeakFit password', text:'Open this link within 30 minutes to reset your password.\n' + link.href }),
        });
        if (!sent.ok) throw new Error('Delivery failed');
      } catch {
        await User.updateOne({ _id:account.id, resetDigest:digest(token) }, { $unset:{resetDigest:1,resetExpiresAt:1} });
        console.error('Password reset email delivery failed.');
      }
    }
    res.sendStatus(204);
  });
  router.post('/auth/reset', async (req,res) => {
    const {token,password} = req.body ?? {};
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token) || typeof password !== 'string' || password.length < 10 || password.length > 256) return invalid(res,'Check the reset link and password.');
    const salt = randomBytes(16).toString('hex');
    const hash = await derive(password,salt,64);
    const updated = await User.updateOne({resetDigest:digest(token),resetExpiresAt:{$gt:new Date()}}, {
      $set:{passwordHash:salt + '.' + hash.toString('hex')}, $unset:{resetDigest:1,resetExpiresAt:1,sessionDigest:1,sessionExpiresAt:1},
    });
    if (!updated.modifiedCount) return invalid(res,'This link is invalid or has expired.');
    res.sendStatus(204);
  });
  router.post(['/auth/register', '/auth/login'], async (req,res) => {
    const now = Date.now();
    const { name, email, password } = req.body ?? {};
    if (typeof email !== 'string' || !email.trim() || email.length > 254 || typeof password !== 'string' || password.length > 256) return invalid(res, 'Enter a valid email and password.');
    const address = email.trim().toLowerCase();
    const token = randomBytes(32).toString('hex');
    const session = { sessionDigest: digest(token), sessionExpiresAt: new Date(now + duration) };
    let account;
    if (req.path === '/auth/register') {
      if (typeof name !== 'string' || !name.trim() || password.length < 10) return invalid(res, 'Enter your name and a password of at least 10 characters.');
      const salt = randomBytes(16).toString('hex');
      const hash = await derive(password, salt, 64);
      try {
        account = await User.create({ name, email: address, passwordHash: salt + '.' + hash.toString('hex'), ...session });
      } catch (error) {
        if (error.code === 11000) return res.status(409).json({ error: { message: 'This email already has an account.' } });
        if (error.name === 'ValidationError') return invalid(res, 'Check your name and email.');
        throw error;
      }
    } else {
      account = await User.findOne({ email: address }).select('+passwordHash');
      const [salt, hash] = account?.passwordHash.split('.') ?? ['peakfit', ''];
      const candidate = await derive(password, salt, 64);
      if (hash.length !== 128 || !timingSafeEqual(candidate, Buffer.from(hash, 'hex'))) return res.status(401).json({ error: { message: 'Email or password is incorrect.' } });
      const updated = await User.updateOne({ _id: account._id, passwordHash: account.passwordHash }, session);
      if (!updated.matchedCount) return res.status(401).json({ error: { message: 'Please sign in again.' } });
    }
    res.cookie('peakfit_session', token, { ...cookie, maxAge: duration }).status(req.path === '/auth/register' ? 201 : 200).json({ id: account.id, name: account.name });
  });
  router.use(['/auth/me', '/auth/logout', '/journal', '/wellness'], async (req, res, next) => {
    const token = tokenOf(req);
    req.account = token && await User.findOne({ sessionDigest: digest(token), sessionExpiresAt: { $gt: new Date() } }).select('name');
    if (!req.account) return res.status(401).json({ error: { message: 'Please sign in.' } });
    next();
  });
  router.get('/auth/me', (req, res) => res.json({ id: req.account.id, name: req.account.name }));
  router.post('/auth/logout', async (req, res) => {
    await User.updateOne({ _id: req.account._id, sessionDigest: digest(tokenOf(req)) }, { $unset: { sessionDigest: 1, sessionExpiresAt: 1 } });
    res.clearCookie('peakfit_session', cookie).sendStatus(204);
  });
  router.get('/journal', async (req, res) => {
    const day = req.query.date;
    if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return invalid(res, 'Choose a valid date.');
    const midnight = new Date(day + 'T00:00:00Z');
    if (!Number.isFinite(+midnight) || midnight.toISOString().slice(0, 10) !== day) return invalid(res, 'Choose a valid date.');
    const start = new Date(+midnight - 19800000);
    const query = { userId: req.account._id, occurredAt: { $gte: start, $lt: new Date(+start + 86400000) } };
    const groups = await Promise.all(Object.entries(trackers).map(async ([kind, { model, field }]) =>
      (await model.find(query)).map(row => ({ id: row.id, kind, time: row.occurredAt, value: row.get(field), label: row.foodName ?? row.type, ...(kind === 'meal' && { nutrients: row.consumed }) }))
    ));
    res.json(groups.flat().sort((a, b) => b.time - a.time));
  });
  router.post('/journal', async (req, res) => {
    const { kind, value, label, meal, grams, protein, carbs, fat } = req.body ?? {};
    if (typeof kind !== 'string' || !Object.hasOwn(trackers, kind) || !Number.isFinite(value)) return invalid(res, 'Choose a tracker and a valid amount.');
    const fields = { userId: req.account._id, occurredAt: new Date() };
    if (kind === 'meal') {
      if (typeof label !== 'string' || ![grams, protein, carbs, fat].every(Number.isFinite)) return invalid(res, 'Enter the meal details.');
      Object.assign(fields, { meal, foodName: label, serving: { label: 'portion', grams }, servings: 1, consumed: { caloriesKcal: value, proteinG: protein, carbsG: carbs, fatG: fat }, provenance: { source: 'User entry', estimated: true } });
    } else {
      fields[trackers[kind].field] = value;
      if (kind === 'workout') fields.type = typeof label === 'string' ? label : '';
    }
    try {
      const row = await trackers[kind].model.create(fields);
      res.status(201).json({ id: row.id });
    } catch (error) {
      if (error.name === 'ValidationError') return invalid(res, 'Check the amounts and required fields.');
      throw error;
    }
  });
  router.use('/wellness', wellnessRouter());
  return router;
}
