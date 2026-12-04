import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';

const root = fileURLToPath(new URL('../', import.meta.url));
process.chdir(root);
if (existsSync('apps/api/.env')) process.loadEnvFile('apps/api/.env');
const children = new Set();
let closing = false;
function stop(code = 0) {
  if (closing) return;
  closing = true;
  process.exitCode = code;
  for (const child of children) child.kill();
}
function start(file, args, cwd, env = process.env) {
  const child = spawn(file, args, { cwd, env, stdio: 'inherit', windowsHide: true });
  children.add(child);
  child.once('error', error => { console.error(error.message); stop(1); });
  child.once('exit', code => { children.delete(child); stop(code ?? 1); });
}
process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());

async function launch() {
  let uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    const mongo = resolve('.tooling/mongo-local/MongoDB/Server/7.0/bin/mongod.exe');
    if (process.platform !== 'win32' || !existsSync(mongo)) throw new Error('Set MONGODB_URI in apps/api/.env to start the journal.');
    const path = resolve('.tooling/peakfit-data');
    mkdirSync(path, { recursive: true });
    uri = 'mongodb://127.0.0.1:28763/peakfit';
    const probe = mongoose.createConnection(uri, { serverSelectionTimeoutMS: 800 });
    let running = false;
    try { await probe.asPromise(); running = true; } catch { /* Start the local database below. */ } finally { await probe.close(); }
    if (!running) start(mongo, ['--bind_ip', '127.0.0.1', '--port', '28763', '--dbpath', path], root);
    const connection = mongoose.createConnection(uri, { serverSelectionTimeoutMS: 12000 });
    try { await connection.asPromise(); } finally { await connection.close(); }
  }
  if (closing) return;
  start(process.execPath, ['src/server.js'], resolve('apps/api'), { ...process.env, MONGODB_URI: uri });
  start(process.execPath, [resolve('node_modules/vite/bin/vite.js')], resolve('apps/web'), { ...process.env, PEAKFIT_PROXY_PORT: process.env.PORT || '3001' });
}
launch().catch(error => { console.error('PeakFit startup failed:', error.name === 'MongoServerSelectionError' ? 'MongoDB is unavailable.' : error.message); stop(1); });
