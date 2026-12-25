import { database, check } from './access.js';
import { day, initial, seedTeam } from '../src/services/store.js';

const list = (s) => s.docs.map((doc) => ({ ...doc.data(), id: doc.id }));
const recent = (a, b) => b.timestamp - a.timestamp;
const refs = (db) => ({ settings: db.doc('config/store'), signal: db.doc('signals/revision') });
async function prepare(db) {
  const { settings, signal } = refs(db);
  await db.runTransaction(async (tx) => {
    if ((await tx.get(settings)).exists) return;
    const { shops, services, story, products } = initial();
    if ((await tx.get(db.collection('barbers').limit(1))).empty) {
      for (const person of seedTeam()) tx.create(db.doc('barbers/' + person.id), person);
    }
    tx.create(settings, { shops, services, story, products, counters: {}, revision: 0 });
    tx.set(signal, { revision: 0 });
  });
}
export async function ready() {
  const db = database();
  if (!(await refs(db).settings.get()).exists) await prepare(db);
  return db;
}

async function read(db, tx, mode, since = -1) {
  const version = await tx.get(refs(db).settings);
  const settings = version.data();
  const fetch = async (key, filter) =>
    list(await tx.get(filter ? db.collection(key).where(...filter) : db.collection(key)));
  const data = { ...settings, queue: [], sales: [], expenses: [], audit: [] };
  /** @type {Array<[string, [string, string, string | number | boolean]?]>} */
  const tasks = [['barbers'], ['queue']];
  if (mode === 'public') tasks.push(['sales', ['date', '==', day()]]);
  else if (mode === 'manager' || mode === 'daily')
    tasks.push(['sales', ['sold', '==', day()]], ['expenses', ['date', '==', day()]]);
  else if (mode === 'settle')
    tasks.push(['sales', ['paid', '==', false]], ['expenses', ['remaining', '>', 0]]);
  else if (mode === 'all') tasks.push(['sales'], ['expenses']);
  else if (mode === 'owner') {
    // Fetch only changes after the last revision. The API pages older records separately.
    const bounds = {};
    await Promise.all(
      ['sales', 'expenses', 'audit'].map(async (key) => {
        const q = db.collection(key).where('revision', '>', since).orderBy('revision', 'desc').limit(80);
        const entries = list(await tx.get(q));
        if (entries.length === 80) bounds[key] = entries.at(-1).id;
        data[key] = entries;
      }),
    );
    data.more = bounds;
  }
  await Promise.all(
    tasks.map(async ([k, f]) => {
      data[k] = await fetch(k, f);
    }),
  );
  data.barbers.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
  data.queue.sort((a, b) => a.timestamp - b.timestamp);
  data.expenses.sort((a, b) => a.timestamp - b.timestamp);
  data.sales.sort(recent);
  data.audit.sort((a, b) => b.revision - a.revision || b.seq - a.seq);
  Object.defineProperty(data, 'version', { value: version.updateTime });
  return data;
}
export async function older(key, cursor, since) {
  check(
    ['sales', 'expenses', 'audit'].includes(key) && /^[0-9a-z_-]{1,80}$/i.test(cursor),
    'Página incorrecta.',
  );
  const collection = database().collection(key);
  const last = await collection.doc(cursor).get();
  check(last.exists, 'Página incorrecta.');
  const rows = list(
    await collection
      .where('revision', '>', since)
      .orderBy('revision', 'desc')
      .startAfter(last)
      .limit(80)
      .get(),
  );
  return { rows, more: rows.length === 80 ? rows.at(-1).id : null };
}
export async function snapshot(mode, since = -1) {
  const db = await ready();
  const data = await db.runTransaction((tx) => read(db, tx, mode, since), { readOnly: true });
  delete data.counters;
  if (mode === 'owner') return data;
  data.barbers = data.barbers
    .filter((b) => b.active !== false)
    .map(({ id, shop, name }) => ({ id, shop, name }));
  if (mode === 'manager') {
    data.sales = data.sales.map(({ rate: _rate, paid: _paid, ...rest }) => rest);
    data.expenses = data.expenses.map(({ id, date, time, shop, concept, amount, method }) => ({
      id,
      date,
      time,
      shop,
      concept,
      amount,
      method,
    }));
    return data;
  }
  const queue = [...data.queue, ...data.sales]
    .filter((q) => q.time && !q.voided && q.date >= day())
    .map((q) => ({ shop: q.shop, date: q.date, time: q.time, barber: q.barberId ?? q.barber }));
  return {
    ...data,
    queue,
    sales: [],
    products: data.products
      .filter((p) => p.stock > 0)
      .map(({ id, name, detail, price }) => ({ id, name, detail, price, stock: 1 })),
  };
}
export async function mutate(actor, input, apply) {
  const db = await ready();
  const { settings, signal } = refs(db);
  const action = input.action;
  const mode = ['void', 'configure'].includes(action)
    ? 'all'
    : action === 'settle'
      ? 'settle'
      : ['sale', 'close', 'book', 'queue'].includes(action)
        ? 'daily'
        : 'base';
  // Atomic optimistic commit: every command advances the same revision. No partial ticket, stock or event writes.
  for (let attempt = 0; attempt < 5; attempt++) {
    const data = await db.runTransaction((tx) => read(db, tx, mode), { readOnly: true });
    const tx = db.batch();
    if (actor.role)
      check(
        input.revision === data.revision,
        'Hubo otro movimiento. Actualiza y revisa antes de continuar.',
        409,
      );
    const revision = data.revision + 1;
    const timestamp = Date.now();
    const creadoPor = actor.role ? actor.user + ' · ' + actor.role : actor.user;
    const stamp = { timestamp, creadoPor };
    let seq = 0;
    function log(type, shop, detail, info = {}) {
      const ref = db.collection('audit').doc();
      tx.create(ref, {
        ...stamp,
        revision,
        seq: seq++,
        type,
        shop,
        branch: data.shops.find((s) => s.id === shop)?.name || 'General',
        detail,
        ...info,
      });
    }
    const result = apply(data, input, { actor, log, stamp });
    check(seq > 0, 'Falta el registro de actividad.');
    for (const k of ['queue', 'barbers', 'sales', 'expenses']) {
      const before = new Map(data[k].map((x) => [x.id, x]));
      const next = result[k] || data[k];
      for (const item of next) {
        const row = k === 'sales' || k === 'expenses' ? { ...item, revision } : item;
        if (!before.has(item.id)) tx.create(db.collection(k).doc(item.id), row);
        else if (before.get(item.id) !== item) tx.set(db.collection(k).doc(item.id), row);
        before.delete(item.id);
      }
      for (const id of before.keys()) {
        check(k === 'queue' || k === 'barbers', 'Registro protegido.');
        tx.delete(db.collection(k).doc(id));
      }
    }
    const { shops, services, products, counters, story } = { ...data, ...result };
    tx.update(
      settings,
      { shops, services, products, counters, story, revision },
      { lastUpdateTime: data.version },
    );
    tx.set(signal, { revision });
    try {
      await tx.commit();
      return { ok: true, revision, ...result.response };
    } catch (e) {
      if (!(e instanceof Error && 'code' in e && [6, 9, 10].includes(Number(e.code)))) throw e;
    }
  }
  check(false, 'Hubo otro movimiento. Actualiza y vuelve a intentar.', 409);
}
