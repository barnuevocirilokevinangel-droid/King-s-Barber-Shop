import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { ZodError } from 'zod';

export class Problem extends Error {
  constructor(message, code = 400) {
    super(message);
    this.code = code;
  }
}
/** @returns {asserts condition} */
export function check(condition, message, code) {
  if (!condition) throw new Problem(message, code);
}
export function database() {
  const projectId = process.env.VITE_FIREBASE_PROJECT_ID;
  const email = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');
  const emulator = process.env.FIRESTORE_EMULATOR_HOST && !process.env.VERCEL;
  check(
    projectId && (emulator || (email && privateKey)),
    'Falta configurar Firebase en el servidor.',
    503,
  );
  if (!getApps().length)
    initializeApp({
      projectId,
      ...(emulator ? {} : { credential: cert({ projectId, clientEmail: email, privateKey }) }),
    });
  return getFirestore();
}
export const endpoint = (methods, fn) => async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    check(methods.includes(req.method), 'Método no permitido.', 405);
    if (req.method === 'POST') {
      check(req.headers['content-type']?.split(';')[0] === 'application/json', 'Envía JSON.', 415);
      check(
        !req.headers['sec-fetch-site'] || req.headers['sec-fetch-site'] === 'same-origin',
        'Origen no permitido.',
        403,
      );
      check(JSON.stringify(req.body || {}).length < 30000, 'Solicitud demasiado grande.', 413);
    }
    const result = await fn(req, res);
    res.status(200).json(result);
  } catch (e) {
    if (e instanceof ZodError)
      return res.status(400).json({
        error: 'Datos inválidos. Revisa ' + (e.issues[0].path.join('.') || 'los campos') + '.',
      });
    if (e instanceof Problem) return res.status(e.code).json({ error: e.message });
    const name = e instanceof Error ? e.name : 'UnknownError';
    const code = e instanceof Error && 'code' in e ? e.code : undefined;
    process.stderr.write(JSON.stringify({ event: 'shop_failure', name, code }) + '\n');
    res
      .status(503)
      .json({ error: 'No se pudo completar la operación. Verifica la conexión con Firestore.' });
  }
};
const hash = (s) => createHash('sha256').update(s).digest('hex');
const matches = (v, k) =>
  typeof v === 'string' && !!k && timingSafeEqual(Buffer.from(hash(v)), Buffer.from(hash(k)));
export function verifyBot(req) {
  check(matches(req.headers['x-api-key'], process.env.BOT_API_SECRET), 'Clave de bot inválida.', 401);
}
const token = (req) => req.headers.cookie?.match(/(?:^|;\s*)kings_session=([a-f0-9]{64})(?:;|$)/)?.[1];
const cookie = (res, s = '', seconds = 0) =>
  res.setHeader(
    'Set-Cookie',
    'kings_session=' +
      s +
      '; HttpOnly; SameSite=Strict; Path=/; Max-Age=' +
      seconds +
      (process.env.VERCEL ? '; Secure' : ''),
  );
function accounts() {
  const { OWNER_USER, OWNER_PASSWORD, MANAGER_USER, MANAGER_PASSWORD } = process.env;
  check(
    OWNER_USER &&
      OWNER_PASSWORD &&
      MANAGER_USER &&
      MANAGER_PASSWORD &&
      OWNER_USER !== MANAGER_USER &&
      OWNER_PASSWORD !== MANAGER_PASSWORD,
    'Configura las dos cuentas de acceso en Vercel con credenciales diferentes.',
    503,
  );
  return [
    { user: OWNER_USER, password: OWNER_PASSWORD, role: 'Dueño' },
    { user: MANAGER_USER, password: MANAGER_PASSWORD, role: 'Encargado' },
  ];
}
export async function session(req) {
  const key = token(req);
  if (!key) return null;
  const data = (
    await database()
      .doc('sessions/' + hash(key))
      .get()
  ).data();
  if (!data || data.expires.toMillis() <= Date.now()) return null;
  const account = accounts().find((a) => a.user === data.user && a.role === data.role);
  if (!account || !matches(data.binding, hash(key + account.password))) return null;
  return { user: data.user, role: data.role };
}
export async function limit(req, prefix, max) {
  const ip = req.headers['x-vercel-forwarded-for'] || req.socket?.remoteAddress || 'local';
  const db = database();
  const ref = db.doc('limits/' + hash(prefix + ip));
  await db.runTransaction(async (tx) => {
    const record = (await tx.get(ref)).data();
    const active = record && record.expires.toMillis() > Date.now();
    check(!active || record.count < max, 'Demasiados intentos. Vuelve a intentar en unos minutos.', 429);
    tx.set(
      ref,
      active
        ? { ...record, count: record.count + 1 }
        : { count: 1, expires: new Date(Date.now() + 600000) },
    );
  });
}
export async function auth(req, res) {
  if (req.method === 'GET') return { actor: await session(req) };
  if (req.body?.action === 'logout') {
    const key = token(req);
    if (key)
      await database()
        .doc('sessions/' + hash(key))
        .delete();
    cookie(res);
    return { actor: null };
  }
  const configured = accounts();
  await limit(req, 'login', 30);
  const a = configured.find((a) => matches(req.body?.password, a.password) && req.body?.user === a.user);
  check(a, 'Usuario o contraseña incorrectos.', 401);
  const actor = { user: a.user, role: a.role };
  const key = randomBytes(32).toString('hex');
  const ttl = 12 * 3600;
  await database()
    .doc('sessions/' + hash(key))
    .create({ ...actor, binding: hash(key + a.password), expires: new Date(Date.now() + ttl * 1000) });
  cookie(res, key, ttl);
  return { actor };
}
