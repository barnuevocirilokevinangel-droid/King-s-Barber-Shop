const key = 'kings:access:v1';
export async function api(body) {
  const res = await fetch(
    '/api/billing',
    body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : { cache: 'no-store' },
  );
  if (!res.ok)
    throw Error(
      res.status === 429
        ? 'Demasiados intentos. Espera 10 minutos.'
        : 'Acceso denegado o configuración incorrecta.',
    );
  return res.json();
}
export async function access() {
  if (location.hostname === '127.0.0.1' || location.hostname === 'localhost') return { enabled: false };
  return api();
}
export function firstUse() {
  return !localStorage.getItem(key);
}
export async function verify(password, server, creating) {
  if (server) return (await api({ action: 'login', password })).logged;
  const stored = JSON.parse(localStorage.getItem(key));
  if (creating === !!stored) return false;
  const salt = stored?.salt || crypto.randomUUID();
  const encode = (s) => new TextEncoder().encode(s);
  const material = await crypto.subtle.importKey('raw', encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bytes = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt: encode(salt) },
    material,
    256,
  );
  const hash = btoa(String.fromCharCode(...new Uint8Array(bytes)));
  if (creating) localStorage.setItem(key, JSON.stringify({ salt, hash }));
  return creating || hash === stored.hash;
}
