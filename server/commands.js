import { z } from 'zod';
import { check } from './access.js';
import { mutate } from './repository.js';
import {
  locationInfo,
  locationLabel,
  uid,
  day,
  slotsFor,
  unavailable,
  stockChange,
  recordSale,
  payments,
  sum,
  money,
  cuts,
  dateTime,
  cashStatus,
} from '../src/services/store.js';
import { balance, cashReport, expense, settle } from '../src/services/operations.js';

const id = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/);
const text = (n) =>
  z
    .string()
    .trim()
    .min(1)
    .max(n)
    .regex(/^[^\r\n]+$/);
const phone = z.string().regex(/^9\d{8}$/);
const amount = z.number().min(0).max(1000000).multipleOf(0.01);
const count = z.int().min(0).max(999999);
const method = z.enum(payments);
const name = text(60);
const base = {
  shop: z.literal(locationInfo.id).default(locationInfo.id),
  name: name.or(z.literal('')).default(''),
  phone: phone.or(z.literal('')).default(''),
  barber: id.or(z.literal('')).default(''),
  items: z.array(id).min(1).max(50),
};
const booking = z.object({ ...base, name, barber: id, date: z.iso.date(), time: z.string().nullable() });
const articles = { id, name, price: amount.positive(), detail: z.string().trim().max(120).default('') };
const schemas = {
  barbers: z.object({
    id,
    name,
    rate: z.number().min(0).max(100).multipleOf(0.01),
    shop: z.literal(locationInfo.id).default(locationInfo.id),
    active: z.boolean().default(true),
  }),
  services: z.object({ ...articles, minutes: z.int().min(1).max(60) }),
  products: z.object({ ...articles, stock: count, minimum: count }),
  shops: z.object({
    id: z.literal(locationInfo.id),
    name: z.literal(locationInfo.name),
    address: z.literal(locationInfo.address),
    phone,
    reference: z.string().trim().max(80).default(''),
    open: z.int().min(0).max(22),
    close: z.int().min(1).max(23),
  }),
};
const find = (list, id) => {
  const item = list.find((x) => x.id === id);
  check(item, 'El registro ya no está disponible.', 409);
  return item;
};
const team = (d, b, s) => {
  const person = find(d.barbers, b);
  check(person.shop === s && person.active !== false, 'Barbero no disponible en esta sede.');
  return person;
};
const catalog = (d, ids) => ids.map((i) => find([...d.services, ...d.products], i));
function movement(log, shop, p, after, reason) {
  const change = after - p.stock;
  if (change)
    log(
      'Stock',
      shop,
      p.name +
        ' · ' +
        p.stock +
        ' → ' +
        after +
        ' (' +
        (change > 0 ? '+' : '') +
        change +
        ') · ' +
        reason,
      { product: p.id, previous: p.stock, change, stock: after },
    );
}
function configure(d, i, { log }) {
  const key = z.enum(Object.keys(schemas)).parse(i.group);
  const target = key === 'shops' ? count.parse(i.id) : id.parse(i.id);
  const old = d[key].find((x) => x.id === target);
  const item = i.remove ? null : schemas[key].parse(i.item);
  check(item ? item.id === target : !!old, 'Registro incorrecto.');
  const next = d[key].filter((x) => x.id !== target);
  if (item) {
    check(!next.some((x) => x.name.toLowerCase() === item.name.toLowerCase()), 'Nombre duplicado.');
    if (old) next.splice(d[key].indexOf(old), 0, item);
    else next.push(item);
  }
  const shop = locationInfo.id;
  if (key === 'shops') {
    check(old && item, 'Solo se permite editar el local de Av. Pacífico.');
    check(item.open < item.close, 'Horario inválido.');
  }
  if (key === 'barbers') {
    if (item) find(d.shops, item.shop);
    const b = balance(d, target);
    if (!item || !item.active || item.shop !== old?.shop)
      check(
        !d.queue.some((q) => q.barber === target) && !b.pending.length && !b.credit,
        'Resuelve los turnos, comisiones y adelantos pendientes.',
      );
  }
  if (!item && ['products', 'services'].includes(key)) {
    check(
      !d.queue.some((t) => t.items.some((x) => x.id === target)),
      'Este elemento está en una reserva.',
    );
    if (key === 'products')
      check(
        !d.sales.some((t) => !t.voided && t.items.some((x) => x.id === target)),
        'El producto tiene ventas vigentes.',
      );
  }
  if (key === 'products')
    movement(log, shop, old || { ...item, stock: 0 }, item?.stock || 0, 'Ajuste de catálogo');
  log(
    'Configuración',
    shop,
    (item ? (old ? 'Actualización' : 'Alta') : 'Baja') + ' · ' + (item || old).name,
    { group: key, before: old || null, after: item },
  );
  const changes = {};
  // The first agreed rate covers pending cuts without a rate. Never reprice a cut with an agreed rate.
  if (key === 'barbers' && item && old && old.rate == null) {
    changes.sales = d.sales.map((t) =>
      t.barberId === target && t.rate == null && !t.voided && !t.paid ? { ...t, rate: item.rate } : t,
    );
  }
  return { ...changes, [key]: next };
}

export function apply(d, i, ctx) {
  const { log, stamp, actor } = ctx;
  const owner = actor.role === 'Dueño';
  const external = !actor.role;
  if (external) check(i.action === 'book', 'Acceso denegado.', 403);
  if (!owner)
    check(
      ['book', 'queue', 'sale', 'stock', 'expense', 'close'].includes(i.action),
      'Operación reservada al dueño.',
      403,
    );
  switch (i.action) {
    case 'story': {
      const story = z.string().trim().min(1).max(1600).parse(i.story);
      log('Configuración', locationInfo.id, 'Actualización de historia', {
        before: d.story,
        after: story,
      });
      return { story };
    }
    case 'configure':
      return configure(d, i, ctx);
    case 'book': {
      const input = booking.parse(i);
      const { shop, barber, date, time } = input;
      const branch = find(d.shops, shop);
      const person = team(d, barber, shop);
      const items = catalog(d, input.items);
      if (i.total !== undefined)
        check(i.total === sum(items), 'El precio cambió. Revisa el total antes de reservar.', 409);
      check(
        items.filter((x) => x.minutes).length === 1 &&
          new Set(input.items).size === items.length &&
          items.every((x) => x.minutes || x.stock > 0),
        'Elige un servicio y productos disponibles.',
      );
      if (external) phone.parse(input.phone);
      if (!external && !time) check(date === day(), 'El ingreso presencial debe ser hoy.');
      else
        check(
          time && slotsFor(branch).includes(time) && !unavailable(d, barber, date, time, shop),
          'Horario ocupado o fuera de atención.',
          409,
        );
      const q = {
        ...input,
        sede: locationLabel,
        id: uid(),
        items,
        source: external ? actor.user : time ? 'Reserva' : 'Presencial',
        confirmed: !external,
        ...stamp,
        fechaHoraCreacion: dateTime(stamp.timestamp),
      };
      log(
        'Reserva creada',
        shop,
        [q.name, person.name, items[0].name, date, time || 'Presencial'].join(' · '),
        { reservation: q.id, booking: q },
      );
      return {
        queue: [...d.queue, q],
        response: { id: q.id, creadoPor: q.creadoPor, fechaHoraCreacion: q.fechaHoraCreacion },
      };
    }
    case 'cancel':
    case 'queue': {
      const q = find(d.queue, i.id);
      if (i.action === 'cancel') {
        const reason = text(200).parse(i.reason);
        log('Reserva cancelada', q.shop, q.name + ' · ' + reason, { reservation: q.id, reason });
        return { queue: d.queue.filter((x) => x !== q) };
      }
      check(!q.started || i.step === 'removeProduct', 'La atención ya comenzó.');
      const updated = { ...q };
      let title;
      if (i.step === 'chair') {
        check(
          q.date <= day() && !d.queue.some((x) => x.barber === q.barber && x.started),
          'Silla ocupada o reserva futura.',
        );
        updated.started = stamp.timestamp;
        updated.confirmed = true;
        title = 'En silla';
      } else if (i.step === 'assign') {
        const person = team(d, i.barber, q.shop);
        check(
          !q.time ||
            !unavailable(
              { ...d, queue: d.queue.filter((x) => x !== q) },
              person.id,
              q.date,
              q.time,
              q.shop,
            ) ||
            q.date < day(),
          'El barbero no está disponible.',
          409,
        );
        updated.barber = person.id;
        title = 'Asignación';
      } else if (i.step === 'confirm') {
        check(!q.confirmed, 'Ya confirmada.');
        updated.confirmed = true;
        title = 'Reserva confirmada';
      } else if (i.step === 'removeProduct') {
        check(
          q.items.some((x) => !x.minutes && x.id === i.product) &&
            (!q.started || !d.products.find((p) => p.id === i.product)?.stock),
          'Producto inválido.',
        );
        updated.items = q.items.filter((x) => x.id !== i.product);
        title = 'Producto retirado de reserva';
      } else check(false, 'Cambio inválido.');
      log(title, q.shop, q.name + (i.step === 'assign' ? ' · ' + find(d.barbers, i.barber).name : ''), {
        reservation: q.id,
      });
      return { queue: d.queue.map((x) => (x === q ? updated : x)) };
    }
    case 'sale': {
      const order = z.object({ ...base, id, method, started: z.number().optional() }).parse(i.order);
      check(!d.sales.some((t) => t.id === order.id), 'La atención ya se cobró.', 409);
      const q = d.queue.find((x) => x.id === order.id);
      if (order.started !== undefined || q)
        check(q?.started && q.started === order.started, 'No se puede cobrar esta atención.', 409);
      if (q)
        check(q.barber === order.barber && q.items.length === order.items.length &&
          q.items.every((x, index) => x.id === order.items[index]),
          'La atención cambió. Revisa los servicios y productos.', 409);
      const details = q ? { ...q, method: order.method } : { ...order, items: catalog(d, order.items) };
      if (details.items.some((x) => x.minutes) || details.barber) team(d, details.barber, details.shop);
      const shop = details.shop;
      const number = (d.counters[shop] || 0) + 1;
      let result;
      try {
        result = recordSale(
          d,
          { ...details, timestamp: stamp.timestamp, cajero: stamp.creadoPor },
          number,
        );
      } catch (e) {
        check(false, e instanceof Error ? e.message : 'No se pudo registrar la venta.', 409);
      }
      const t = result.sales[0];
      check(sum(t.items) === i.total, 'El importe cambió. Revisa el pedido antes de cobrar.', 409);
      result.products.forEach((p, j) => movement(log, shop, d.products[j], p.stock, t.code));
      log('Venta', shop, [t.code, t.barber, t.method, money(sum(t.items))].join(' · '), { sale: t.id });
      return { ...result, counters: { ...d.counters, [shop]: number }, response: { id: t.id } };
    }
    case 'void': {
      const t = find(d.sales, i.id);
      const reason = text(200).parse(i.reason);
      check(!t.voided && !t.paid, 'La venta ya se anuló o liquidó.');
      const products = stockChange(d.products, t.items, 1);
      products.forEach((p, j) => movement(log, t.shop, d.products[j], p.stock, 'Anulación ' + t.code));
      log('Anulación', t.shop, t.code + ' · ' + reason, { sale: t.id, reason });
      return {
        products,
        sales: d.sales.map((x) =>
          x === t
            ? { ...t, voided: true, reason, voidedBy: stamp.creadoPor, voidedAt: stamp.timestamp }
            : x,
        ),
      };
    }
    case 'stock': {
      const p = find(d.products, i.id);
      find(d.shops, i.shop);
      const stock = p.stock + count.positive().parse(i.quantity);
      count.parse(stock);
      movement(log, i.shop, p, stock, 'Ingreso');
      return { products: d.products.map((x) => (x === p ? { ...p, stock } : x)) };
    }
    case 'expense':
    case 'advance': {
      const advance = i.action === 'advance' ? team(d, i.barber, i.shop) : null;
      find(d.shops, i.shop);
      const value = amount.positive().parse(i.amount);
      const cap = Number(process.env.MANAGER_EXPENSE_LIMIT || 100);
      check(owner || value <= cap, 'El egreso supera el límite del encargado.', 403);
      const e = expense(
        i.shop,
        advance ? 'Adelanto · ' + advance.name : text(100).parse(i.concept),
        value,
        method.parse(i.method),
        { ...stamp, ...(advance ? { advance: advance.id, remaining: value } : {}) },
      );
      log('Egreso', e.shop, [e.concept, money(value), e.method].join(' · '), { expense: e.id });
      return { expenses: [...d.expenses, e] };
    }
    case 'settle': {
      const b = find(d.barbers, i.id);
      const { pending, used, due } = balance(d, b.id);
      check(
        pending.every((t) => t.rate != null),
        'Configura la comisión antes de liquidar.',
      );
      check(pending.length && due === i.due, 'No hay pagos pendientes o el importe cambió.', 409);
      const m = method.parse(i.method);
      const next = settle(d, b, m);
      if (due) {
        const e = next.expenses.at(-1);
        Object.assign(e, stamp);
        log('Egreso', b.shop, [e.concept, money(due), m].join(' · '), { expense: e.id });
      }
      const tickets = pending.map((x) => x.code);
      log(
        'Liquidación',
        b.shop,
        [b.name, money(due), m, cuts(pending) + ' cortes', tickets.join(', ')].join(' · '),
        { tickets, barber: b.id, due, used, method: m, cuts: cuts(pending) },
      );
      return next;
    }
    case 'close': {
      find(d.shops, i.shop);
      const physical = amount.parse(i.counted);
      const { cash, income, spent, rows } = cashReport(d, i.shop);
      check(cash === i.expected, 'La caja cambió. Revisa y cuenta de nuevo.', 409);
      const delta = (Math.round(physical * 100) - Math.round(cash * 100)) / 100;
      log(
        'Cierre de caja',
        i.shop,
        [cashStatus(delta), 'Esperado ' + money(cash), 'Contado ' + money(physical)].join(' · '),
        { cash, physical, delta, income, spent, rows },
      );
      return {};
    }
    default:
      check(false, 'Operación no reconocida.');
  }
}
export const command = (actor, input) => mutate(actor, input, apply);
