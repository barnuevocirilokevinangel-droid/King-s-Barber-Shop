import { initializeApp } from 'firebase/app';
import { getFirestore, connectFirestoreEmulator, onSnapshot, doc } from 'firebase/firestore';
const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
const appId = import.meta.env.VITE_FIREBASE_APP_ID;
const apiKey = import.meta.env.VITE_FIREBASE_API_KEY;
export const configured = !!(projectId && appId && apiKey);
let db;
export function listen(update, error) {
  if (!db) {
    db = getFirestore(
      initializeApp({ projectId, apiKey, appId, authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN }),
    );
    if (import.meta.env.DEV && import.meta.env.VITE_FIREBASE_EMULATOR === 'true')
      connectFirestoreEmulator(db, '127.0.0.1', 8181);
  }
  return onSnapshot(
    doc(db, 'signals', 'revision'),
    (snapshot) => update(snapshot.data()?.revision),
    error,
  );
}
export async function api(url, body) {
  const response = await fetch('/api/' + url, {
    cache: 'no-store',
    ...(body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : {}),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data)
    throw Object.assign(
      new Error(data?.error || 'Servicio no disponible. Revisa la configuración en Vercel.'),
      { status: response.status },
    );
  return data;
}
export async function loadShop(url, previous) {
  if (previous?.actor?.role !== 'Dueño' && previous) return api(url);
  const since = previous?.revision ?? -1;
  const data = await api(url === 'shop' ? url + '?since=' + since : url);
  if (data.actor?.role !== 'Dueño') return data;
  await Promise.all(
    ['audit', 'expenses', 'sales'].map(async (key) => {
      const map = new Map((previous?.[key] || []).map((entry) => [entry.id, entry]));
      let cursor = data.more[key];
      while (cursor) {
        const page = await api('shop?history=' + key + '&since=' + since + '&cursor=' + cursor);
        data[key].push(...page.rows);
        cursor = page.more;
      }
      for (const row of data[key]) map.set(row.id, row);
      data[key] = Array.from(map.values());
    }),
  );
  data.audit.sort((a, b) => b.revision - a.revision || b.seq - a.seq);
  data.expenses.sort((a, b) => a.timestamp - b.timestamp);
  data.sales.sort((a, b) => b.timestamp - a.timestamp);
  return data;
}
