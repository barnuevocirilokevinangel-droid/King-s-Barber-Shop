export function stockChange(products, items, direction) {
  const quantities = new Map();
  for (const item of items.filter((x) => !x.minutes)) {
    quantities.set(item.id, (quantities.get(item.id) || 0) + 1);
  }
  for (const id of quantities.keys()) {
    if (!products.some((p) => p.id === id))
      throw Error('El producto ya no está en el catálogo. Revisa el pedido.');
  }
  return products.map((p) => {
    const count = quantities.get(p.id);
    if (!count) return p;
    const stock = p.stock + count * direction;
    if (stock < 0)
      throw Error('Stock insuficiente para ' + p.name + '. Quedan ' + p.stock + ' unidades.');
    return { ...p, stock };
  });
}

export const defaultStory =
  'King’s Barber Shop nació en Chimbote en 2018 con una idea sencilla: que cada persona pudiera sentarse en la silla, contar cómo lleva el pelo y salir con un corte que le funcione todos los días.\n\nAntes de empezar, escuchamos. Cuidamos la línea de la nuca, la transición del degradado y el acabado a tijera. Cerramos cada servicio con un masaje y una mascarilla, tanto en Nuevo Chimbote como en el centro.';
export const schedule = (shop) => {
  const format = (h) => (h % 12 || 12) + (h < 12 ? '\u00a0a.\u00a0m.' : '\u00a0p.\u00a0m.');
  return 'Todos los días · ' + format(shop.open) + ' a ' + format(shop.close);
};
export const key = 'kings:shop:v2';
export const uid = () => crypto.randomUUID();
export const payments = ['Efectivo', 'Yape', 'Plin', 'Tarjeta'];
export const money = (n) => 'S/ ' + n.toFixed(2).replace(/\.00$/, '');
export const sum = (items) => items.reduce((s, i) => s + Math.round(i.price * 100), 0) / 100;
export const total = (sales) => sales.reduce((s, t) => s + Math.round(sum(t.items) * 100), 0) / 100;
export const cuts = (sales) => sales.reduce((s, t) => s + t.items.filter((i) => i.minutes).length, 0);
export const commission = (sales) =>
  sales.reduce((s, t) => s + Math.round(sum(t.items.filter((i) => i.minutes)) * t.rate), 0) / 100;
const peru = (offset = 0) => new Date(Date.now() + (24 * offset - 5) * 3600000).toISOString();
export const day = (offset) => peru(offset).slice(0, 10);
export const hour = () => peru().slice(11, 16);
export const dateText = (date) =>
  new Date(date + 'T12:00:00').toLocaleDateString('es-PE', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
export const slotsFor = (shop) =>
  Array.from(
    { length: shop.close - shop.open },
    (_, i) => String(shop.open + i).padStart(2, '0') + ':00',
  );
export const unavailable = (data, barber, date, time, shop) =>
  date < day() ||
  (date === day() && time <= hour()) ||
  [...data.queue, ...data.sales].some(
    (t) =>
      t.shop === shop &&
      !t.voided &&
      (t.barberId ?? t.barber) === barber &&
      t.date === date &&
      t.time === time,
  );
export const whatsapp = (number, msg) =>
  'https://wa.me/' + (number ? '51' + number : '') + '?text=' + encodeURIComponent(msg);
export const types = { B: 'Boleta de venta', F: 'Factura', NV: 'Nota de venta interna' };
export function series(id) {
  return {
    B: 'B' + String(id + 1).padStart(3, '0'),
    F: 'F' + String(id + 1).padStart(3, '0'),
    NV: 'NV' + String(id + 1).padStart(2, '0'),
  };
}
export function initial() {
  return {
    revision: 0,
    nextShop: 2,
    shops: [
      {
        id: 0,
        name: 'Nuevo Chimbote',
        address: 'Av. Pacífico',
        reference: 'Frente al BCP',
        phone: '',
        open: 9,
        close: 22,
        series: series(0),
      },
      {
        id: 1,
        name: 'Chimbote Centro',
        address: 'Jr. Manuel Villavicencio',
        reference: 'Al lado de Plaza Santander',
        phone: '',
        open: 9,
        close: 22,
        series: series(1),
      },
    ],
    services: [
      {
        id: 'classic',
        name: 'Corte clásico',
        price: 15,
        minutes: 30,
        detail: 'Masaje y mascarilla incluidos',
      },
    ],
    products: [],
    barbers: [],
    queue: [],
    sales: [],
    expenses: [],
    story: defaultStory,
    issuer: { ruc: '', name: '', address: '', provider: 'Nubefact', endpoint: '', personaId: '' },
  };
}
export function loadData() {
  const raw = localStorage.getItem(key);
  if (!raw) return initial();
  const data = JSON.parse(raw);
  if (
    !Array.isArray(data.shops) ||
    !data.shops.length ||
    !['barbers', 'services', 'products', 'queue', 'sales'].every((k) => Array.isArray(data[k]))
  )
    throw Error('Datos locales ilegibles');
  return {
    ...data,
    story: data.story || defaultStory,
    expenses: data.expenses || [],
    shops: data.shops.map((s) => ({ open: 9, close: 22, ...s })),
    products: data.products.map((p) => ({ stock: 0, minimum: 0, ...p })),
  };
}
export function persist(next) {
  const current = loadData();
  if (next.revision !== current.revision)
    throw Error('Otra pestaña actualizó los datos. Revisa la operación e inténtalo de nuevo.');
  const updated = { ...next, revision: current.revision + 1 };
  localStorage.setItem(key, JSON.stringify(updated));
  return updated;
}
export function recordSale(data, order, customer) {
  const branch = data.shops.find((s) => s.id === order.shop);
  const employee = data.barbers.find((b) => b.id === order.barber && b.shop === order.shop);
  if (!branch || (!employee && order.items.some((x) => x.minutes)))
    throw Error('Asigna un barbero de la sede.');
  if (
    data.sales.some((s) => s.id === order.id) ||
    (order.started && !data.queue.some((q) => q.id === order.id))
  )
    throw Error('Esta atención ya se cobró.');
  const series = branch.series[customer.type];
  const number = data.sales.reduce((n, t) => (t.series === series ? Math.max(n, t.number) : n), 0) + 1;
  if (number > 99999999) throw Error('Serie agotada. Configura una nueva.');
  const sale = {
    ...order,
    stockApplied: true,
    name: order.name || customer.customer,
    ...customer,
    series,
    number,
    code: series + '-' + String(number).padStart(8, '0'),
    branch,
    issuer: data.issuer,
    barberId: employee?.id || '',
    barber: employee?.name || 'Mostrador',
    rate: employee?.rate || 0,
    sold: day(),
    at: hour(),
    status: customer.type === 'NV' ? 'Interno' : 'Pendiente de conexión SUNAT',
  };
  return {
    ...data,
    products: stockChange(data.products, order.items, -1),
    queue: data.queue.filter((q) => q.id !== order.id),
    sales: [sale, ...data.sales],
  };
}
