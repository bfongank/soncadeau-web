import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, loadEnv, Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const FUNCTIONS_URL = '/.netlify/functions/';
const FUNCTIONS_DIR = path.resolve('netlify/functions');

/**
 * En développement (`npm run dev`), sert les fonctions Netlify du dossier
 * netlify/functions (signature ImageKit, paiements…) pour que tout fonctionne
 * sans Netlify CLI. Les variables serveur sont lues dans `.env.local`.
 */
/** Adresse du site (fournie par Netlify à la construction) pour l'image d'aperçu des liens partagés. */
const siteUrl = (): Plugin => ({
  name: 'site-url',
  transformIndexHtml: (html) => html.replaceAll('%SITE_URL%', (process.env.URL || '').replace(/\/$/, '')),
});

const netlifyFunctionsDev = (): Plugin => ({
  name: 'netlify-functions-dev',
  apply: 'serve',
  configureServer(server) {
    const env = loadEnv(server.config.mode, process.cwd(), '');
    for (const [key, value] of Object.entries(env)) {
      if (process.env[key] === undefined) process.env[key] = value;
    }

    server.middlewares.use(async (req, res, next) => {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (!url.pathname.startsWith(FUNCTIONS_URL)) return next();
      const name = url.pathname.slice(FUNCTIONS_URL.length).replace(/\/$/, '');
      const file = path.join(FUNCTIONS_DIR, `${name}.mjs`);
      if (!/^[\w-]+$/.test(name) || !fs.existsSync(file)) {
        res.statusCode = 404;
        res.end(JSON.stringify({ error: `Fonction inconnue : ${name}` }));
        return;
      }
      try {
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(chunk as Buffer);
        const headers = new Headers();
        for (const [key, value] of Object.entries(req.headers)) {
          if (value !== undefined) headers.set(key, Array.isArray(value) ? value.join(', ') : value);
        }
        const hasBody = !['GET', 'HEAD'].includes(req.method || 'GET');
        // Chargée par Vite : une fonction modifiée (ou un de ses fichiers) est relue
        // sans redémarrer le serveur de développement
        const { default: handler } = await server.ssrLoadModule(file);
        const response: Response = await handler(
          new Request(url, { method: req.method, headers, body: hasBody ? Buffer.concat(chunks) : undefined }),
          {},
        );
        res.statusCode = response.status;
        response.headers.forEach((value, key) => res.setHeader(key, value));
        res.end(await response.text());
      } catch (error) {
        console.error(`[fonction ${name}]`, error);
        res.statusCode = 500;
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ error: 'Erreur de la fonction serveur (voir le terminal).' }));
      }
    });
  },
});

export default defineConfig({
  plugins: [react(), siteUrl(), netlifyFunctionsDev()],
  server: { port: 3000 },
  build: { outDir: 'build' },
});
