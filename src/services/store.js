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
  'King’s Barber Shop nació en Nuevo Chimbote en 2018 con una idea sencilla: que cada persona pudiera sentarse en la silla, contar cómo lleva el pelo y salir con un corte que le funcione todos los días.\n\nAntes de empezar, escuchamos. Cuidamos la línea de la nuca, la transición del degradado y el acabado a tijera. Cerramos cada servicio con un masaje y una mascarilla en nuestro local de Av. Pacífico.';
export const schedule = (shop) => {
  const format = (h) => (h % 12 || 12) + (h < 12 ? '\u00a0a.\u00a0m.' : '\u00a0p.\u00a0m.');
  return 'Todos los días · ' + format(shop.open) + ' a ' + format(shop.close);
};
export const uid = () => crypto.randomUUID();
export const payments = ['Efectivo', 'Yape', 'Plin', 'Tarjeta'];
export const money = (n) => 'S/ ' + n.toFixed(2).replace(/\.00$/, '');
export const sum = (items) => items.reduce((s, i) => s + Math.round(i.price * 100), 0) / 100;
export const total = (sales) => sales.reduce((s, t) => s + Math.round(sum(t.items) * 100), 0) / 100;
export const cuts = (sales) => sales.reduce((s, t) => s + t.items.filter((i) => i.minutes).length, 0);
// Redondear por ticket en céntimos y centésimas de porcentaje.
export const commission = (sales) =>
  sales.reduce((s, t) => {
    const cents = Math.round(sum(t.items.filter((i) => i.minutes)) * 100);
    return s + Math.round((cents * Math.round((t.rate ?? 0) * 100)) / 10000);
  }, 0) / 100;
const peru = (offset = 0, ms = Date.now()) => new Date(ms + (24 * offset - 5) * 3600000).toISOString();
export const dayOfPayment = (ms) => peru(0, ms).slice(0, 10);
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

export const locationInfo = { id: 0, name: 'Nuevo Chimbote', address: 'Av. Pacífico' };
export const locationLabel = locationInfo.name + ' - ' + locationInfo.address;
export function seedTeam() {
  return ['Cristóbal', 'Rey', 'Jean', 'Caleb', 'Anthony', 'Luis', 'Alexis', 'Cristhian'].map(
    (name, i) => ({ id: 'barber-' + (i + 1), name, shop: locationInfo.id, rate: null, active: true }),
  );
}
export function initial() {
  return {
    revision: 0,
    shops: [
      {
        ...locationInfo,
        reference: 'Frente al BCP',
        phone: '995239291',
        open: 9,
        close: 22,
      },
    ],
    services: [
      {
        id: 'classic',
        name: 'Corte clásico',
        price: 25,
        minutes: 15,
        detail: 'Corte clásico personalizado.',
      },
      {
        id: '51e5d987-d243-4798-8c38-42bb3dbea970',
        name: 'Degradado',
        price: 30,
        minutes: 15,
        detail: 'Degradado personalizado.',
      },
    ],
    products: [],
    barbers: [],
    queue: [],
    sales: [],
    expenses: [],
    audit: [],
    story: defaultStory,
  };
}
export function recordSale(data, order, number = 1) {
  const branch = data.shops.find((s) => s.id === order.shop);
  const employee = data.barbers.find((b) => b.id === order.barber && b.shop === order.shop);
  if (!branch || (!employee && order.items.some((x) => x.minutes)))
    throw Error('Asigna un barbero de la sede.');
  const sale = {
    ...order,
    name: order.name || 'Cliente Varios',
    branch,
    code: 'T001-' + String(number).padStart(4, '0'),
    barberId: employee?.id || '',
    barber: employee?.name || 'Mostrador',
    rate: employee ? employee.rate : 0,
    sold: day(),
    at: hour(),
    paid: false,
    voided: false,
  };
  return {
    ...data,
    products: stockChange(data.products, order.items, -1),
    queue: data.queue.filter((q) => q.id !== order.id),
    sales: [sale, ...data.sales],
  };
}
export const dateTime = (ms) =>
  peru(0, ms)
    .slice(0, 16)
    .replace(/(\d+)-(\d+)-(\d+)T/, '$3/$2/$1 ');
export const cashStatus = (difference) =>
  difference === 0
    ? 'Cuadra'
    : (difference > 0 ? 'Sobrante (+' : 'Faltante (−') + money(Math.abs(difference)) + ')';
