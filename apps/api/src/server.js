import mongoose from 'mongoose';
import { createApp } from './app.js';
import { registerModels } from './models/index.js';
import { securityConfig } from './security.js';

const port = Number(process.env.PORT || 3001);
const uri = process.env.MONGODB_URI?.trim();
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
if (process.env.NODE_ENV === 'production' && (!uri || !process.env.WEB_ORIGIN)) {
  throw new Error('Production requires MONGODB_URI and WEB_ORIGIN');
}
const config = securityConfig();
if (uri) {
  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
      autoIndex: process.env.NODE_ENV !== 'production',
      autoCreate: process.env.NODE_ENV !== 'production',
    });
  } catch {
    console.error('MongoDB connection failed. Check the URI, credentials and network access.');
    process.exit(1);
  }
}
const models = registerModels();
if (uri) {
  try {
    await Promise.all(Object.values(models).map(model => model.init()));
  } catch (error) {
    console.error('PeakFit database initialization failed.', error.name, error.code ?? '');
    await mongoose.disconnect();
    process.exit(1);
  }
}
const server = createApp({
  config,
  databaseConfigured: Boolean(uri),
  databaseReady: () => mongoose.connection.readyState === 1,
}).listen(port, process.env.HOST || '127.0.0.1', () => {
  console.log('PeakFit API listening on port', port);
  process.send?.('listening');
});

function shutdown() {
  server.close(async (error) => {
    try {
      await mongoose.disconnect();
      if (error) process.exitCode = 1;
    } catch {
      process.exitCode = 1;
    }
  });
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);



