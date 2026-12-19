import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const FUNCTION_PATH = '/.netlify/functions/imagekit-auth';

/**
 * En développement (`npm run dev`), sert la fonction Netlify `imagekit-auth`
 * directement depuis Vite, pour que l'envoi de fichiers vers ImageKit fonctionne
 * sans Netlify CLI. Les variables sans préfixe VITE_ (IMAGEKIT_PRIVATE_KEY) sont
 * lues dans .env / .env.local et restent côté serveur.
 */
const imagekitAuthDev = (): Plugin => ({
  name: 'imagekit-auth-dev',
  apply: 'serve',
  configureServer(server) {
    const env = loadEnv(server.config.mode, process.cwd(), '');
    for (const key of ['IMAGEKIT_PRIVATE_KEY', 'FIREBASE_WEB_API_KEY']) {
      if (env[key] && !process.env[key]) process.env[key] = env[key];
    }

    server.middlewares.use(FUNCTION_PATH, async (req, res) => {
      try {
        const { default: handler } = await import('./netlify/functions/imagekit-auth.mjs');
        const response: Response = await handler(
          new Request(`http://localhost${FUNCTION_PATH}`, {
            headers: { authorization: String(req.headers.authorization || '') },
          }),
        );
        res.statusCode = response.status;
        response.headers.forEach((value, name) => res.setHeader(name, value));
        res.end(await response.text());
      } catch (error) {
        res.statusCode = 500;
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ error: `Fonction imagekit-auth : ${(error as Error).message}` }));
      }
    });
  },
});

export default defineConfig({
  plugins: [react(), imagekitAuthDev()],
  server: { port: 3000 },
  build: { outDir: 'build' },
});
