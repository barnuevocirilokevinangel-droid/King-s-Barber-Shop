import { test } from 'node:test';
import assert from 'node:assert/strict';
import { start } from './local.js';
import { cashReport } from '../src/services/operations.js';
import { day } from '../src/services/store.js';
import { database } from '../server/access.js';

test('Reservas simultáneas, restricciones, caja, auditoría y sesiones', async (t) => {
  const server = await start();
  t.after(async () => {
    await server.close();
    await database().terminate();
  });
  const url = 'http://127.0.0.1:5194/api/';
  async function request(path, body, cookie = '', status = 200, key = '') {
    const r = await fetch(url + path, {
      headers: { cookie, 'x-api-key': key, 'Content-Type': 'application/json' },
      method: body ? 'POST' : 'GET',
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await r.json();
    assert.equal(r.status, status, JSON.stringify(data).slice(0, 220));
    return { ...data, cookie: r.headers.get('set-cookie')?.split(';')[0] };
  }
  const login = async (user) =>
    (await request('auth', { user, password: process.env[user.toUpperCase() + '_PASSWORD'] })).cookie;
  const owner = await login('owner'),
    manager = await login('manager');
  const read = () => request('shop', null, owner);
  const write = async (cookie, body, code) =>
    request('shop', { revision: (await read()).revision, ...body }, cookie, code);
  const init = await read();
  assert.deepEqual(init.services.map((s) => [s.name, s.price]), [['Corte clásico', 25], ['Degradado', 30]]);
  assert.equal(init.shops[0].reference, 'Frente al BCP');
  assert.equal(init.actor.role, 'Dueño');
  const restricted = await request('shop', null, manager);
  assert.equal(restricted.actor.role, 'Encargado');
  assert.ok(restricted.barbers.every(b => !('rate' in b)));
  const raw = 'http://127.0.0.1:8181/v1/projects/demo-kings-local/databases/(default)/documents/';
  assert.equal((await fetch(raw + 'signals/revision')).status, 200);
  assert.equal((await fetch(raw + 'config/store')).status, 403);
  assert.equal(
    (
      await fetch(raw + 'audit/attempt', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: '{"fields":{}}',
      })
    ).status,
    403,
  );
  assert.equal(init.sales.length, 0);
  assert.equal(init.queue.length, 0);
  await request('shop?history=audit&cursor=any', null, manager, 403);
  assert.equal(init.barbers.length, 8);
  assert.equal(init.barbers[0].name, 'Cristóbal');
  const b = init.barbers[0];
  assert.equal(init.shops.length, 1);
  assert.ok(init.barbers.every((b) => b.shop === 0));
  await write(owner, { action: 'configure', id: 0, group: 'shops', remove: true }, 400);
  await write(
    owner,
    { action: 'configure', id: 1, group: 'shops', item: { ...init.shops[0], id: 1 } },
    400,
  );
  await write(owner, { action: 'configure', id: 0, group: 'shops', item: init.shops[0] });
  const other = init.barbers[4];
  await write(manager, {
    action: 'sale',
    order: { id: crypto.randomUUID(), shop: 0, items: ['classic'], barber: other.id, method: 'Yape' },
    total: 25,
  });
  assert.equal((await read()).sales[0].code, 'T001-0001');
  await write(owner, { action: 'settle', id: other.id, due: 0, method: 'Yape' }, 400);
  await write(owner, {
    action: 'configure',
    group: 'barbers',
    item: { ...other, rate: 40 },
    id: other.id,
  });
  await write(owner, { action: 'settle', id: other.id, due: 10, method: 'Yape' });
  assert.ok((await read()).sales[0].paid);
  const item = { ...b, rate: 50 };
  await write(owner, { action: 'configure', group: 'barbers', item, id: b.id });
  const key = process.env.BOT_API_SECRET;
  const fecha = day(1);
  const path = 'bot/disponibilidad?fecha=' + fecha;
  await request(path, null, '', 401);
  const slots = await request(path, null, '', 200, key);
  assert.equal(slots.barberos.length, 8);
  assert.equal(slots.sedes.length, 1);
  assert.equal(slots.disponibles.length, 8);
  assert.equal(slots.sede.address, 'Av. Pacífico');
  await request(path + '&sede=0', null, '', 200, key);
  await request(path + '&sede=1', null, '', 400, key);
  const hora = slots.disponibles[0].horas[0];
  const book = {
    nombre: 'Prueba local',
    telefono: '900000000',
    barbero: b.id,
    servicio: 'classic',
    fecha,
    hora,
  };
  await request('bot/reservar', { ...book, sede: 1 }, '', 400, key);
  const submit = () =>
    fetch(url + 'bot/reservar', {
      method: 'POST',
      headers: { 'x-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify(book),
    });
  const results = await Promise.all([submit(), submit()]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const q = (await read()).queue.find((x) => x.date === fecha && x.time === hora);
  assert.equal(q.creadoPor, 'WhatsApp Bot');
  assert.equal(q.sede, 'Nuevo Chimbote - Av. Pacífico');
  assert.equal(q.shop, 0);
  const pub = await request('shop?public=1');
  const web = { name: book.nombre, phone: book.telefono, barber: b.id, items: ['classic'], date: fecha, time: hora, total: 25 };
  await request('shop?public=1', web, '', 409);
  for (const patch of [{name:'  '}, {phone:''}, {barber:''}, {items:[]}, {date:''}])
    await request('shop?public=1', { ...web, ...patch }, '', 400);
  await request('shop?public=1', { ...web, time: '' }, '', 409);
  await request('shop?public=1', { ...web, time: slots.disponibles[0].horas[1], total: 15 }, '', 409);
  assert.ok(!JSON.stringify(pub).includes(book.telefono));
  assert.ok(!('rate' in pub.barbers[0]));
  await request('shop', null, '', 401);
  for (const action of ['void', 'cancel', 'configure', 'story', 'settle', 'advance'])
    await write(manager, { action, id: q.id }, 403);
  await write(owner, { action: 'cancel', id: q.id, reason: '  ' }, 400);
  await write(owner, { action: 'cancel', id: q.id, reason: 'Control' });
  const id = crypto.randomUUID();
  await write(owner, {
    action: 'configure',
    group: 'products',
    id,
    item: { id, name: id, stock: 2, price: 5, minimum: 1 },
  });
  await write(manager, { action: 'stock', id, shop: 0, quantity: -1 }, 400);
  await write(manager, { action: 'stock', id, shop: 0, quantity: 3 });
  const sale = {
    action: 'sale',
    order: {
      id: crypto.randomUUID(),
      shop: 0,
      items: ['classic', id],
      barber: b.id,
      method: 'Efectivo',
    },
    total: 30,
  };
  await write(manager, { ...sale, total: 1 }, 409);
  await write(manager, sale);
  await write(manager, sale, 409);
  const sold = await read();
  assert.equal(sold.products.find((x) => x.id === id).stock, 4);
  assert.match(sold.sales[0].code, /^T001-\d{4}$/);
  await write(owner, { action: 'void', id: sale.order.id, reason: 'Control' });
  assert.equal((await read()).products.find((x) => x.id === id).stock, 5);
  await write(manager, { ...sale, order: { ...sale.order, id: crypto.randomUUID() } });
  const changed = await request('shop?since=' + sold.revision, null, owner);
  assert.equal(changed.sales.length, 2);
  assert.equal(changed.sales.find((s) => s.id === sale.order.id).voided, true);
  const pay = { action: 'settle', id: b.id, due: 12.5, method: 'Efectivo' };
  await write(owner, pay);
  await write(owner, pay, 409);
  const data = await read();
  const cash = cashReport(data, 0).cash;
  assert.equal(cash, 17.5);
  await write(manager, { action: 'expense', shop: 0, concept: 'Control', amount: 100.01, method: 'Efectivo' }, 403);
  for (const method of ['Plin', 'Tarjeta']) {
    await write(manager, {
      action: 'sale', order: { id: crypto.randomUUID(), shop: 0, items: [init.services[1].id], barber: b.id, method }, total: 30,
    });
  }
  await write(manager, { action: 'expense', shop: 0, concept: 'Control', amount: 1.75, method: 'Plin' });
  const report = cashReport(await read(), 0);
  assert.deepEqual(report.rows.map(r => [r.method,r.income,r.out,r.net]), [
    ['Efectivo',30,12.5,17.5],['Yape',25,10,15],['Plin',30,1.75,28.25],['Tarjeta',30,0,30],
  ]);
  assert.equal(report.income,115);
  assert.deepEqual(cashReport(await request('shop', null, manager),0).rows,report.rows);
  await write(manager, { action: 'close', shop: 0, counted: cash, expected: 0 },409);
  await write(manager, { action: 'close', shop: 0, counted: cash + 1, expected: cash });
  assert.equal((await read()).audit[0].delta, 1);
  assert.deepEqual((await read()).audit[0].rows, report.rows);
  assert.deepEqual((await request('shop', null, manager)).audit, []);
  const batch = database().batch();
  for (let n = 0; n < 82; n++)
    batch.create(database().collection('audit').doc(), {
      revision: 0,
      type: 'Control local',
      seq: n,
      detail: 'Prueba de paginación',
      shop: -1,
      creadoPor: 'Test',
      timestamp: Date.now(),
    });
  await batch.commit();
  const page = await read();
  assert.equal(page.audit.length, 80);
  const next = await request('shop?history=audit&cursor=' + page.more.audit, null, owner);
  assert.ok(next.rows.length >= 2);
  assert.ok(!next.rows.some((v) => page.audit.some((x) => v.id === x.id)));
  await request('auth', { action: 'logout' }, owner);
  await request('shop', null, owner, 401);
});
