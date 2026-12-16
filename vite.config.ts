import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const LOCAL_API_ROUTES: Record<string, string> = {
  '/api/admin/auth': 'api/admin/auth.ts',
  '/api/admin/content': 'api/admin/content.ts',
  '/api/admin/roles': 'api/admin/roles.ts',
  '/api/admin/submissions': 'api/admin/submissions.ts',
  '/api/admin/upload': 'api/admin/upload.ts',
  '/api/public/content': 'api/public/content.ts',
  '/api/public/submit': 'api/public/submit.ts',
};

const MAX_DEV_BODY_BYTES = 5 * 1024 * 1024;

function parseRequestCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const cookies: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key) cookies[key] = val;
  }
  return cookies;
}

function readRawRequestBody(req: IncomingMessage, maxBytes: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;

    req.on('data', (chunk: Buffer | string) => {
      const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
      totalBytes += buf.length;
      if (totalBytes > maxBytes) {
        req.destroy();
        reject(new Error('PAYLOAD_TOO_LARGE'));
        return;
      }
      chunks.push(buf);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function createLocalApiDevPlugin(): Plugin {
  return {
    name: 'cnx-local-api-dev',
    apply: 'serve',
    configureServer(server) {
      const envMap = loadEnv(server.config.mode, process.cwd(), '');
      for (const [key, value] of Object.entries(envMap)) {
        if (key && process.env[key] === undefined) {
          process.env[key] = value;
        }
      }

      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url || '/';
        if (!rawUrl.startsWith('/api/')) {
          next();
          return;
        }

        const parsedUrl = new URL(rawUrl, 'http://localhost');
        const handlerRelPath = LOCAL_API_ROUTES[parsedUrl.pathname];
        if (!handlerRelPath) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: `API route not found: ${parsedUrl.pathname}` }));
          return;
        }

        try {
          const query: Record<string, string | string[]> = {};
          for (const [k, v] of parsedUrl.searchParams.entries()) {
            const existing = query[k];
            if (existing === undefined) {
              query[k] = v;
            } else if (Array.isArray(existing)) {
              existing.push(v);
            } else {
              query[k] = [existing, v];
            }
          }

          const method = (req.method || 'GET').toUpperCase();
          let body: unknown = undefined;
          if (method !== 'GET' && method !== 'HEAD') {
            const rawBody = await readRawRequestBody(req, MAX_DEV_BODY_BYTES);
            if (rawBody.trim()) {
              try {
                body = JSON.parse(rawBody);
              } catch {
                body = rawBody;
              }
            }
          }

          const vercelReq = Object.assign(req, {
            query,
            cookies: parseRequestCookies(req.headers.cookie),
            body,
          });

          const vercelRes = res as ServerResponse & {
            status: (code: number) => typeof vercelRes;
            json: (payload: unknown) => typeof vercelRes;
            send: (payload: unknown) => typeof vercelRes;
          };

          vercelRes.status = (code: number) => {
            vercelRes.statusCode = code;
            return vercelRes;
          };
          vercelRes.json = (payload: unknown) => {
            if (!vercelRes.headersSent) {
              vercelRes.setHeader('Content-Type', 'application/json; charset=utf-8');
            }
            vercelRes.end(JSON.stringify(payload));
            return vercelRes;
          };
          vercelRes.send = (payload: unknown) => {
            if (typeof payload === 'object' && payload !== null && !Buffer.isBuffer(payload)) {
              return vercelRes.json(payload);
            }
            vercelRes.end(payload === undefined ? '' : String(payload));
            return vercelRes;
          };

          const modulePath = path.resolve(process.cwd(), handlerRelPath);
          const mod = await server.ssrLoadModule(modulePath);
          const handler = mod?.default;
          if (typeof handler !== 'function') {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'Invalid API module handler.' }));
            return;
          }

          await handler(vercelReq, vercelRes);
        } catch (err) {
          if (err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE') {
            if (!res.headersSent) {
              res.statusCode = 413;
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.end(JSON.stringify({ error: 'Request payload exceeds size limit.' }));
            }
            return;
          }
          console.error('[cnx-local-api-dev]', err);
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'Local dev API execution failed.' }));
          }
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), createLocalApiDevPlugin()],
  esbuild: {
    drop: ['console', 'debugger'],
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          'motion-vendor': ['framer-motion'],
          'icons-vendor': ['lucide-react'],
          'lenis-vendor': ['lenis'],
        },
      },
    },
  },
});
