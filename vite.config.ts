import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { readFile, writeFile, rename } from 'node:fs/promises';

// Helyi mód: a dev szerver a ../data mappát (vagy PORTFOLIO_DATA_DIR-t) szolgálja ki,
// így gépen futtatva nem kell GitHub token. Élesben (GitHub Pages) ez nem létezik.
const DATA_DIR = process.env.PORTFOLIO_DATA_DIR ?? path.resolve(__dirname, '../data');

function localApi(): Plugin {
  const file = (name: string) => path.join(DATA_DIR, name);
  const readJson = async (name: string) => {
    try {
      return JSON.parse(await readFile(file(name), 'utf8'));
    } catch {
      return null;
    }
  };
  const writeJson = async (name: string, obj: unknown) => {
    const tmp = file(name + '.tmp');
    await writeFile(tmp, JSON.stringify(obj, null, 2) + '\n', 'utf8');
    await rename(tmp, file(name));
  };
  const body = (req: import('node:http').IncomingMessage) =>
    new Promise<string>((resolve, reject) => {
      let s = '';
      req.setEncoding('utf8');
      req.on('data', (c) => (s += c));
      req.on('end', () => resolve(s));
      req.on('error', reject);
    });

  return {
    name: 'portfolio-local-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/local-api', async (req, res) => {
        const send = (code: number, obj: unknown) => {
          res.statusCode = code;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify(obj));
        };
        try {
          if (req.url === '/data' && req.method === 'GET') {
            return send(200, { data: await readJson('data.json'), prices: await readJson('prices.json') });
          }
          if (req.url === '/data' && req.method === 'PUT') {
            const data = JSON.parse(await body(req));
            await writeJson('data.json', data);
            return send(200, { ok: true });
          }
          if (req.url === '/refresh' && req.method === 'POST') {
            // @ts-expect-error – sima JS modul
            const { fetchPrices } = await import('./scripts/fetch-prices.mjs');
            const data = await readJson('data.json');
            const prices = await fetchPrices(data ?? {});
            if (!prices.fx.EURHUF || !prices.fx.USDHUF) return send(502, { error: 'Devizaárfolyam nem érhető el', prices });
            await writeJson('prices.json', prices);
            return send(200, prices);
          }
          send(404, { error: 'not found' });
        } catch (e) {
          send(500, { error: String((e as Error).message ?? e) });
        }
      });
    },
  };
}

export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 1200 },
  plugins: [react(), localApi()],
  server: { port: 5180 },
});
