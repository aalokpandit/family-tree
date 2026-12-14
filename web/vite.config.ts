import fs from 'node:fs';
import type { IncomingMessage } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const privateDataPath = path.resolve(__dirname, '../data/private/tree.json');

const STARTER_TREE = {
  schemaVersion: 1,
  meta: {
    title: 'My Family Tree',
    defaultRootId: 'I1',
    updatedAt: new Date().toISOString(),
  },
  indis: [
    {
      id: 'I1',
      firstName: 'First',
      lastName: 'Person',
      sex: 'U',
      birth: null,
      death: null,
      famc: null,
      fams: [],
      bio: 'Click Edit Details to rename this person, then use + Add Parent, + Add Spouse, or + Add Child to build your tree.',
      notes: [],
    },
  ],
  fams: [],
};

function ensurePrivateDataFile(): void {
  if (!fs.existsSync(privateDataPath)) {
    fs.mkdirSync(path.dirname(privateDataPath), { recursive: true });
    fs.writeFileSync(privateDataPath, `${JSON.stringify(STARTER_TREE, null, 2)}\n`, 'utf8');
  }
}

function readRequestBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function localPrivateApiPlugin(): Plugin {
  const useLocalApi = process.env.USE_LOCAL_API === 'true';
  return {
    name: 'local-private-api',
    configureServer(server) {
      if (useLocalApi) return;

      server.middlewares.use('/api/tree', async (req, res) => {
        try {
          ensurePrivateDataFile();

          if (req.method === 'GET') {
            const stat = fs.statSync(privateDataPath);
            const json = fs.readFileSync(privateDataPath, 'utf8');
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('Cache-Control', 'private, no-store');
            res.setHeader('ETag', `"local-${Math.floor(stat.mtimeMs)}"`);
            res.end(json);
            return;
          }

          if (req.method === 'PUT') {
            const rawBody = await readRequestBody(req);
            const parsed = JSON.parse(rawBody) as {
              schemaVersion?: unknown;
              meta?: { title?: unknown; defaultRootId?: unknown; updatedAt?: string };
              indis?: unknown;
              fams?: unknown;
            };

            if (
              !parsed ||
              typeof parsed !== 'object' ||
              parsed.schemaVersion !== 1 ||
              !parsed.meta ||
              typeof parsed.meta.title !== 'string' ||
              !Array.isArray(parsed.indis) ||
              parsed.indis.length === 0 ||
              !Array.isArray(parsed.fams)
            ) {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.end(JSON.stringify({ error: 'Invalid family tree payload.' }));
              return;
            }

            parsed.meta.updatedAt = new Date().toISOString();
            const formatted = `${JSON.stringify(parsed, null, 2)}\n`;
            fs.mkdirSync(path.dirname(privateDataPath), { recursive: true });
            fs.writeFileSync(privateDataPath, formatted, 'utf8');
            const stat = fs.statSync(privateDataPath);
            const etag = `"local-${Math.floor(stat.mtimeMs)}"`;

            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('Cache-Control', 'private, no-store');
            res.setHeader('ETag', etag);
            res.end(
              JSON.stringify({
                ok: true,
                updatedAt: parsed.meta.updatedAt,
                etag,
              }),
            );
            return;
          }

          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: 'Method not allowed' }));
        } catch (err: unknown) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(
            JSON.stringify({
              error: err instanceof Error ? err.message : 'Failed to process tree request.',
            }),
          );
        }
      });

      server.middlewares.use('/.auth/me', (_req, res) => {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(
          JSON.stringify({
            clientPrincipal: {
              identityProvider: 'local-dev',
              userId: 'local-dev-user',
              userDetails: 'Local Editor (data/private/tree.json)',
              userRoles: ['anonymous', 'authenticated', 'family', 'editor'],
            },
          }),
        );
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), localPrivateApiPlugin()],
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
