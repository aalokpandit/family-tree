import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const sampleDataPath = path.resolve(__dirname, '../data/sample-tree.json');

function localSampleApiPlugin(): Plugin {
  const useLocalApi = process.env.USE_LOCAL_API === 'true';
  return {
    name: 'local-sample-api',
    configureServer(server) {
      if (useLocalApi) return;
      server.middlewares.use('/api/tree', (_req, res) => {
        const json = fs.readFileSync(sampleDataPath, 'utf8');
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('ETag', '"local-sample-dev"');
        res.end(json);
      });
      server.middlewares.use('/.auth/me', (_req, res) => {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(
          JSON.stringify({
            clientPrincipal: {
              identityProvider: 'local-dev',
              userId: 'local-dev-user',
              userDetails: 'Local Developer (Sample Data)',
              userRoles: ['anonymous', 'authenticated', 'family'],
            },
          }),
        );
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), localSampleApiPlugin()],
  server: {
    port: 5173,
    proxy:
      process.env.USE_LOCAL_API === 'true'
        ? {
            '/api': {
              target: 'http://127.0.0.1:7071',
              changeOrigin: true,
            },
          }
        : undefined,
  },
  test: {
    environment: 'jsdom',
    globals: true,
  },
});
