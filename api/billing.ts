import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  scryptSync,
  timingSafeEqual,
  createHash,
} from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { configSchema, saleSchema, sendBill } from '../src/services/sunatService.js';

const password = process.env.ADMIN_PASSWORD || '';
const enabled = password.length >= 12;
const key = enabled ? scryptSync(password, 'kings:billing:v1', 32) : null;
const failures = new Map<string, { count: number; until: number }>();
const hash = (s: string) => createHash('sha256').update(s).digest();
function seal(value: string, scope: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key!, iv);
  cipher.setAAD(Buffer.from(scope));
  return Buffer.concat([iv, cipher.update(value, 'utf8'), cipher.final(), cipher.getAuthTag()]).toString(
    'base64url',
  );
}
function unseal(value: string, scope: string) {
  try {
    const bytes = Buffer.from(value, 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', key!, bytes.subarray(0, 12));
    decipher.setAAD(Buffer.from(scope));
    decipher.setAuthTag(bytes.subarray(-16));
    return Buffer.concat([decipher.update(bytes.subarray(12, -16)), decipher.final()]).toString();
  } catch {
    return '';
  }
}
type Request = IncomingMessage & { body?: Record<string, unknown> };
export default async function handler(req: Request, res: ServerResponse) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json');
  const reply = (data: object, code = 200) => {
    res.statusCode = code;
    res.end(JSON.stringify(data));
  };
  const cookies = Object.fromEntries((req.headers.cookie || '').split('; ').map((v) => v.split('=')));
  const cookie = (name: string, value: string, seconds: number) =>
    res.setHeader(
      'Set-Cookie',
      name + '=' + value + '; HttpOnly; Secure; SameSite=Strict; Path=/api; Max-Age=' + seconds,
    );
  const logged = enabled && Number(unseal(cookies.kings, 'session')) > Date.now();
  if (req.method === 'GET') return reply({ enabled, logged });
  if (
    !enabled ||
    req.method !== 'POST' ||
    req.headers.origin !== 'https://' + req.headers.host ||
    !req.headers['content-type']?.startsWith('application/json')
  )
    return reply({}, 403);
  const body = req.body || {};
  if (body.action === 'login') {
    const ip = String(req.headers['x-real-ip'] || req.socket.remoteAddress);
    const attempts = failures.get(ip);
    if (attempts && attempts.until > Date.now() && attempts.count >= 6) return reply({}, 429);
    if (typeof body.password !== 'string' || !timingSafeEqual(hash(password), hash(body.password))) {
      failures.set(ip, {
        count: attempts && attempts.until > Date.now() ? attempts.count + 1 : 1,
        until: Date.now() + 600000,
      });
      return reply({}, 401);
    }
    failures.delete(ip);
    cookie('kings', seal(String(Date.now() + 8 * 3600000), 'session'), 28800);
    return reply({ logged: true });
  }
  if (!logged) return reply({}, 401);
  if (body.action === 'logout') {
    cookie('kings', '', 0);
    return reply({});
  }
  const config = configSchema.safeParse(body.issuer);
  if (!config.success) return reply({}, 422);
  const scope = JSON.stringify([
    config.data.ruc,
    config.data.provider,
    config.data.endpoint,
    config.data.personaId,
  ]);
  if (body.action === 'token') {
    if (typeof body.token !== 'string' || body.token.length > 1800 || /[\r\n"]/.test(body.token))
      return reply({}, 422);
    cookie('provider', body.token ? seal(body.token, scope) : '', body.token ? 2592000 : 0);
    return reply({ connected: !!body.token });
  }
  const token = unseal(cookies.provider, scope);
  if (body.action === 'check' || !token) return reply({ connected: !!token });
  const sale = saleSchema.safeParse(body);
  if (body.action !== 'send' || !sale.success) return reply({}, 422);
  try {
    return reply(await sendBill(sale.data, token));
  } catch {
    return reply({ status: 'Verificar envío' });
  }
}
