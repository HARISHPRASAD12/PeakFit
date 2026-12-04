import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { isIP } from 'node:net';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { ipKeyGenerator } from 'express-rate-limit';

const derive = promisify(scrypt);
const legacyHash = /^[0-9a-f]{32}\.[0-9a-f]{128}$/;
const longPasswordOptions = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const sessionSeconds = 7 * 86400;
const issuer = 'peakfit-api';
const audience = 'peakfit';
export const digest = value => createHash('sha256').update(value).digest('hex');
export const validEmail = value => typeof value === 'string' && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
export const validPassword = value => typeof value === 'string' && value.length >= 10 && value.length <= 256;

export function onlyFields(...names) {
  const allowed = new Set(names);
  return (req, res, next) => {
    if (Object.keys(req.body).some(name => !allowed.has(name))) {
      return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Request contains an unrecognized field.' } });
    }
    next();
  };
}

export function securityConfig(env = process.env, origin = env.WEB_ORIGIN || 'http://localhost:5173') {
  const production = env.NODE_ENV === 'production';
  if (!URL.canParse(origin) || new URL(origin).origin !== origin || !/^https?:\/\//.test(origin) || (production && !origin.startsWith('https://'))) {
    throw new Error('Set WEB_ORIGIN to the exact site origin. Production requires HTTPS.');
  }
  const configured = env.JWT_SECRET;
  if ((configured || production) && !/^[a-fA-F0-9]{64}$/.test(configured || '')) {
    throw new Error('JWT_SECRET must contain 32 random bytes encoded as 64 hexadecimal characters.');
  }
  const trustedProxies = (env.TRUSTED_PROXY_IPS || '').split(',').map(value => value.trim()).filter(Boolean);
  if (!trustedProxies.every(value => isIP(value))) throw new Error('TRUSTED_PROXY_IPS requires literal proxy IP addresses.');
  const localOrigins = ['http://localhost:5173', 'http://127.0.0.1:5173'];
  return {
    allowedOrigins: !production && localOrigins.includes(origin) ? [...new Set([origin, ...localOrigins])] : [origin],
    key: configured ? Buffer.from(configured, 'hex') : randomBytes(32),
    cookie: { httpOnly: true, sameSite: 'strict', secure: production, path: '/api' },
    trustedProxies,
  };
}

export async function hashPassword(password) {
  // bcrypt accepts 72 UTF-8 bytes. Preserve every byte of longer passphrases.
  if (!bcrypt.truncates(password)) return bcrypt.hash(password, 12);
  const salt = randomBytes(16).toString('hex');
  const hash = await derive(password, salt, 64, longPasswordOptions);
  return 'scrypt-v2:' + salt + '.' + hash.toString('hex');
}

export async function checkPassword(password, stored) {
  if (typeof stored === 'string' && stored.startsWith('$2')) {
    return !bcrypt.truncates(password) && await bcrypt.compare(password, stored);
  }
  const modern = stored?.startsWith('scrypt-v2:');
  const encoded = modern ? stored.slice(10) : stored;
  if (!legacyHash.test(encoded || '')) {
    // Spend the normal password-check cost even for an unknown account.
    await bcrypt.compare(password, '$2b$12$......................4BpP8gVCmKoUkMUHu5F7jQ9CsFBeuMO');
    return false;
  }
  const [salt, hash] = encoded.split('.');
  const candidate = await derive(password, salt, 64, modern ? longPasswordOptions : {});
  return timingSafeEqual(candidate, Buffer.from(hash, 'hex'));
}

export function needsPasswordUpgrade(stored) {
  return legacyHash.test(stored);
}

export function issueSession(accountId, key) {
  const token = jwt.sign({}, key, {
    algorithm: 'HS256', issuer, audience, subject: String(accountId),
    jwtid: randomBytes(16).toString('hex'), expiresIn: sessionSeconds,
  });
  return { token, state: { sessionDigest: digest(token), sessionExpiresAt: new Date(jwt.decode(token).exp * 1000) } };
}

export function readSession(req, key) {
  const token = req.headers.cookie?.match(/(?:^|;\s*)peakfit_session=([^;\s]+)(?:;|$)/)?.[1];
  if (!token || token.length > 1024) return null;
  try {
    const claims = jwt.verify(token, key, { algorithms: ['HS256'], issuer, audience, maxAge: sessionSeconds });
    if (!Number.isInteger(claims.exp) || !/^[a-f0-9]{24}$/.test(claims.sub) || !/^[a-f0-9]{32}$/.test(claims.jti)) return null;
    return { _id: claims.sub, sessionDigest: digest(token), sessionExpiresAt: { $gt: new Date() } };
  } catch {
    return null;
  }
}

// Fixed-window counters are shared by API instances. MongoDB expires old buckets.
export function databaseLimit(model, key, { scope, max, periodMs, perUser = false }) {
  return async (req, res, next) => {
    const now = Date.now();
    const until = (Math.floor(now / periodMs) + 1) * periodMs;
    const identity = perUser ? req.account.id : ipKeyGenerator(req.ip);
    const id = createHmac('sha256', key).update([scope, identity, until].join('|')).digest('hex');
    const counter = await model.findOneAndUpdate({ _id: id }, {
      $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(until) },
    }, { upsert: true, new: true }).select('count').lean();
    if (counter.count <= max) return next();
    res.set('Retry-After', String(Math.ceil((until - now) / 1000)));
    res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Too many requests. Try again later.' } });
  };
}
