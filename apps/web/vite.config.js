import { defineConfig, loadEnv } from 'vite';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';

const webRoot = fileURLToPath(new URL('.', import.meta.url));
const modules = fileURLToPath(new URL('../../node_modules', import.meta.url));

export default defineConfig(({ mode }) => {
  const origin = loadEnv(mode, webRoot, 'VITE_API_ORIGIN').VITE_API_ORIGIN || '';
  if (origin && (!/^https?:\/\//.test(origin) || !URL.canParse(origin) || new URL(origin).origin !== origin.replace(/\/$/, ''))) {
    throw new Error('VITE_API_ORIGIN must be a public HTTP(S) origin.');
  }
  return {
    plugins: [tailwindcss()],
    envPrefix: [],
    define: { 'import.meta.env.VITE_API_ORIGIN': JSON.stringify(origin) },
    server: {
      host: '127.0.0.1', port: 5173, strictPort: true,
      fs: { strict: true, allow: [webRoot, modules], deny: ['.env', '.env.*', '*.{crt,pem,key}', '**/.git/**', '**/apps/api/**'] },
      proxy: { '/api': 'http://127.0.0.1:' + (process.env.PEAKFIT_PROXY_PORT || '3001') },
    },
  };
});
