import { createServer } from 'vite';
import { randomUUID } from 'node:crypto';
import auth from '../api/auth.js';
import shop from '../api/shop.js';
import disponibilidad from '../api/bot/disponibilidad.js';
import reservar from '../api/bot/reservar.js';
if (process.env.VERCEL) throw Error('Solo para emulador local');
Object.assign(process.env, {
  FIRESTORE_EMULATOR_HOST: '127.0.0.1:8181',
  VITE_FIREBASE_EMULATOR: 'true',
  VITE_FIREBASE_PROJECT_ID: 'demo-kings-local',
  VITE_FIREBASE_API_KEY: 'emulator',
  VITE_FIREBASE_APP_ID: 'local',
  OWNER_USER: 'owner',
  MANAGER_USER: 'manager',
  OWNER_PASSWORD: randomUUID(),
  MANAGER_PASSWORD: randomUUID(),
  BOT_API_SECRET: randomUUID(),
});
const routes = {
  '/api/auth': auth,
  '/api/shop': shop,
  '/api/bot/disponibilidad': disponibilidad,
  '/api/bot/reservar': reservar,
};
export async function start() {
  const server = await createServer({
    server: { host: '127.0.0.1', port: 5194, strictPort: true },
    plugins: [
      {
        name: 'local-api',
        configureServer(s) {
          s.middlewares.use(async (req, res, next) => {
            const url = new URL(req.url, 'http://localhost');
            const route = routes[url.pathname];
            if (!route) return next();
            req.query = Object.fromEntries(url.searchParams);
            let raw = '';
            for await (const chunk of req) raw += chunk;
            if (raw) req.body = JSON.parse(raw);
            res.status = (code) => {
              res.statusCode = code;
              return res;
            };
            res.json = (data) => {
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify(data));
            };
            await route(req, res);
          });
        },
      },
    ],
  });
  await server.listen();
  return server;
}
