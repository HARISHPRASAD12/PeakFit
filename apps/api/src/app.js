import { trackerRouter } from './tracker.js';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { securityConfig } from './security.js';

export function createApp({ origin, config = securityConfig(process.env, origin), databaseReady = () => false, databaseConfigured = false } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  if (config.trustedProxies.length) app.set('trust proxy', config.trustedProxies);
  app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  app.use('/api', rateLimit({
    windowMs: 60000, limit: 240, standardHeaders: 'draft-8', legacyHeaders: false,
    message: { error: { code: 'RATE_LIMITED', message: 'Too many requests. Try again in a minute.' } },
  }));
  app.use('/api', (req, res, next) => {
    if (req.headers.origin && !config.allowedOrigins.includes(req.headers.origin)) {
      return res.status(403).json({ error: { code: 'ORIGIN_DENIED', message: 'This origin is not allowed.' } });
    }
    next();
  }, cors({ origin: config.allowedOrigins, credentials: true, methods: ['GET','HEAD','POST','PUT','DELETE','OPTIONS'], allowedHeaders: ['Content-Type'] }));
  app.use(express.json({ limit: '64kb', inflate: false }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'peakfit-api' });
  });
  app.get('/api/ready', (_req, res) => {
    const ready = databaseReady();
    res.status(ready ? 200 : 503).json({
      status: ready ? 'ready' : 'unavailable',
      database: ready ? 'connected' : databaseConfigured ? 'disconnected' : 'not_configured',
    });
  });
  app.use('/api', trackerRouter({ ...config, databaseReady }));
  app.use((_req, res) => res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found.' } }));
  app.use((error, _req, res, _next) => {
    if (error.type === 'entity.parse.failed') {
      return res.status(400).json({ error: { code: 'INVALID_JSON', message: 'Malformed JSON body.' } });
    }
    if (error.type === 'entity.too.large') {
      return res.status(413).json({ error: { code: 'BODY_TOO_LARGE', message: 'Request exceeds the size limit for this endpoint.' } });
    }
    if (error.status === 415) return res.status(415).json({ error: { code: 'UNSUPPORTED_MEDIA', message: 'Unsupported request encoding.' } });
    if (error.status === 400 || ['ValidationError','CastError','StrictModeError'].includes(error.name) || error.code === 121) {
      return res.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Check the values and try again.' } });
    }
    if (error.code === 11000) return res.status(409).json({ error: { code: 'CONFLICT', message: 'A record with these details already exists.' } });
    if (['MongoNetworkError','MongoServerSelectionError','MongoTopologyClosedError'].includes(error.name)) {
      return res.status(503).json({ error: { code: 'DATABASE_UNAVAILABLE', message: 'The database is temporarily unavailable.' } });
    }
    console.error('Unhandled request error', error.name);
    return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Unexpected server error.' } });
  });
  return app;
}
