import { wellnessRouter } from './wellness.js';
import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { registerModels } from './models/index.js';
import { checkPassword, databaseLimit, digest, hashPassword, issueSession, needsPasswordUpgrade, onlyFields, readSession, validEmail, validPassword } from './security.js';
import { photoRouter } from './photos.js';

const invalid = (res, message) => res.status(400).json({ error: { code: 'INVALID_INPUT', message } });

export function trackerRouter({ allowedOrigins, key, cookie, databaseReady }) {
  const router = Router();
  const models = registerModels();
  const { User, WaterLog, Workout, WeightRecord, FoodLog, RateBucket } = models;
  const trackers = {
    water: { model: WaterLog, field: 'volumeMl' },
    workout: { model: Workout, field: 'durationMinutes' },
    weight: { model: WeightRecord, field: 'weightKg' },
    meal: { model: FoodLog, field: 'consumed.caloriesKcal' },
  };
  router.use(['/auth', '/journal', '/wellness', '/photos'], (req, res, next) => {
    if (!databaseReady()) return res.status(503).json({ error: { message: 'The database is offline. Please try again shortly.' } });
    if (req.method === 'POST') {
      if (!req.is('application/json')) return res.status(415).json({ error: { message: 'Send the request as JSON.' } });
      if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) return invalid(res, 'Send a JSON object.');
    }
    next();
  });
  router.post(['/auth/register', '/auth/login', '/auth/forgot', '/auth/reset'],
    databaseLimit(RateBucket, key, { scope: 'auth', max: 30, periodMs: 600000 }));
  router.post('/auth/forgot', onlyFields('email'), async (req, res) => {
    const email = req.body?.email;
    if (!validEmail(email)) return invalid(res, 'Enter a valid email.');
    if (!process.env.RESEND_API_KEY || !process.env.RESET_FROM_EMAIL) {
      return res.status(503).json({ error: { message: 'Password-reset email is not configured.' } });
    }
    const token = randomBytes(32).toString('hex');
    const account = await User.findOneAndUpdate({
      email: email.trim().toLowerCase(),
      $or: [{ resetExpiresAt: { $exists: false } }, { resetExpiresAt: { $lte: new Date(Date.now() + 29 * 60000) } }],
    }, {
      resetDigest: digest(token), resetExpiresAt: new Date(Date.now() + 1800000),
    }).select('email');
    // Keep the acknowledgement independent of the email provider and account existence.
    res.sendStatus(204);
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
        try {
          await User.updateOne({ _id:account.id, resetDigest:digest(token) }, { $unset:{resetDigest:1,resetExpiresAt:1} });
        } catch { console.error('Unable to clear an undelivered password reset.'); }
        console.error('Password reset email delivery failed.');
      }
    }
  });
  router.post('/auth/reset', onlyFields('token', 'password'), async (req,res) => {
    const {token,password} = req.body ?? {};
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token) || !validPassword(password)) return invalid(res,'Check the reset link and password.');
    const filter = { resetDigest: digest(token), resetExpiresAt: { $gt: new Date() } };
    if (!await User.exists(filter)) return invalid(res,'This link is invalid or has expired.');
    const passwordHash = await hashPassword(password);
    const updated = await User.updateOne({...filter, resetExpiresAt: { $gt: new Date() }}, {
      $set:{passwordHash}, $unset:{resetDigest:1,resetExpiresAt:1,sessionDigest:1,sessionExpiresAt:1},
    });
    if (!updated.modifiedCount) return invalid(res,'This link is invalid or has expired.');
    res.sendStatus(204);
  });
  router.post(['/auth/register', '/auth/login'], onlyFields('name', 'email', 'password'), async (req,res) => {
    const registering = req.path.replace(/\/$/, '').toLowerCase() === '/auth/register';
    const { name, email, password } = req.body ?? {};
    if (!validEmail(email) || typeof password !== 'string' || !password.length || password.length > 256) return invalid(res, 'Enter a valid email and password.');
    const address = email.trim().toLowerCase();
    let session;
    let account;
    if (registering) {
      if (typeof name !== 'string' || !name.trim() || name.trim().length > 120 || !validPassword(password)) return invalid(res, 'Enter your name and a password of 10 to 256 characters.');
      account = new User({ name, email: address, passwordHash: await hashPassword(password) });
      session = issueSession(account.id, key);
      account.set(session.state);
      try {
        await account.save();
      } catch (error) {
        if (error.code === 11000) return res.status(409).json({ error: { message: 'This email already has an account.' } });
        if (error.name === 'ValidationError') return invalid(res, 'Check your name and email.');
        throw error;
      }
    } else {
      account = await User.findOne({ email: address }).select('+passwordHash');
      if (!await checkPassword(password, account?.passwordHash)) return res.status(401).json({ error: { message: 'Email or password is incorrect.' } });
      session = issueSession(account.id, key);
      if (needsPasswordUpgrade(account.passwordHash)) session.state.passwordHash = await hashPassword(password);
      const updated = await User.updateOne({ _id: account._id, passwordHash: account.passwordHash }, { $set: session.state });
      if (!updated.matchedCount) return res.status(401).json({ error: { message: 'Please sign in again.' } });
    }
    res.cookie('peakfit_session', session.token, { ...cookie, expires: session.state.sessionExpiresAt }).status(registering ? 201 : 200).json({ id: account.id, name: account.name });
  });
  router.use(['/auth', '/journal', '/wellness', '/photos'], async (req, res, next) => {
    req.sessionFilter = readSession(req, key);
    req.account = req.sessionFilter && await User.findOne(req.sessionFilter).select('name');
    if (!req.account) return res.status(401).json({ error: { message: 'Please sign in.' } });
    next();
  });
  router.get('/auth/me', (req, res) => res.json({ id: req.account.id, name: req.account.name }));
  router.post('/auth/logout', async (req, res) => {
    await User.updateOne(req.sessionFilter, { $unset: { sessionDigest: 1, sessionExpiresAt: 1 } });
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
  router.post('/journal', onlyFields('kind','value','label','meal','grams','protein','carbs','fat'), async (req, res) => {
    const { kind, value, label, meal, grams, protein, carbs, fat } = req.body ?? {};
    if (typeof kind !== 'string' || !Object.hasOwn(trackers, kind) || !Number.isFinite(value)) return invalid(res, 'Choose a tracker and a valid amount.');
    const fields = { userId: req.account._id, occurredAt: new Date() };
    if (kind === 'meal') {
      if (typeof label !== 'string' || typeof meal !== 'string' || ![grams, protein, carbs, fat].every(Number.isFinite)) return invalid(res, 'Enter the meal details.');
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
  router.use('/photos', photoRouter(models, key));
  return router;
}
