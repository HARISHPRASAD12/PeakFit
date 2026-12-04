import { trackerRouter } from './tracker.js';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';

export function createApp({ origin = 'http://localhost:5173', databaseReady = () => false, databaseConfigured = false } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  const allowedOrigins = [origin];
  const localOrigins = ['http://localhost:5173', 'http://127.0.0.1:5173'];
  if (process.env.NODE_ENV !== 'production' && localOrigins.includes(origin)) {
    allowedOrigins.push(...localOrigins.filter(value => value !== origin));
  }
  app.use(cors({ origin: allowedOrigins, credentials: true }));
  app.use(express.json({ limit: '64kb' }));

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
  app.use('/api', trackerRouter({ allowedOrigins, databaseReady }));
  app.use((_req, res) => res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found.' } }));
  app.use((error, _req, res, _next) => {
    if (error.type === 'entity.parse.failed') {
      return res.status(400).json({ error: { code: 'INVALID_JSON', message: 'Malformed JSON body.' } });
    }
    if (error.type === 'entity.too.large') {
      return res.status(413).json({ error: { code: 'BODY_TOO_LARGE', message: 'Request body exceeds 64 KB.' } });
    }
    console.error('Unhandled request error', error.name);
    return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Unexpected server error.' } });
  });
  return app;
}
