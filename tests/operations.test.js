import test from 'node:test';
import assert from 'node:assert/strict';
import { initial, recordSale, stockChange, day, uid, slotsFor } from '../src/services/store.js';
import { cashReport, expense, balance, clients, settle } from '../src/services/operations.js';

function start() {
  const data = initial();
  const barber = { id: uid(), rate: 50, shop: 0, name: uid() };
  data.barbers.push(barber);
  data.products.push({ id: uid(), name: uid(), stock: 2, minimum: 1, price: 12.5 });
  return { data, barber };
}
function sale(data, items, patch = {}) {
  const order = {
    id: uid(),
    name: uid(),
    shop: 0,
    barber: data.barbers[0].id,
    method: 'Efectivo',
    items,
    ...patch,
  };
  return recordSale(data, order);
}

test('Arranque sin ventas y horario diario sin citas después del cierre', () => {
  const d = initial();
  for (const s of d.shops) {
    const slots = slotsFor(s);
    assert.equal(slots[0], '09:00');
    assert.equal(slots.at(-1), '21:00');
  }
  assert.equal(cashReport(d, -1).cash, 0);
  assert.deepEqual(clients(d), []);
});
test('El stock solo cambia al cobrar y no puede quedar en negativo', () => {
  const { data } = start();
  const item = data.products[0];
  const next = sale(data, [item, item]);
  assert.equal(data.products[0].stock, 2);
  assert.equal(next.products[0].stock, 0);
  assert.throws(() => sale(next, [item]), /Stock insuficiente/);
  assert.equal(stockChange(next.products, next.sales[0].items, 1)[0].stock, 2);
});
test('Un vale superior a la comisión se arrastra una vez y se liquida el saldo correcto', () => {
  const { data, barber } = start();
  const service = data.services[0];
  data.expenses.push(expense(0, 'Vale', 15, 'Efectivo', { advance: barber.id, remaining: 15 }));
  const first = settle(sale(data, [service]), barber, 'Efectivo');
  assert.equal(balance(first, barber.id).credit, 2.5);
  assert.equal(cashReport(first, 0).cash, 10);
  const second = sale(first, [service], { method: 'Yape' });
  assert.equal(balance(second, barber.id).due, 10);
  const last = settle(second, barber, 'Plin');
  assert.equal(cashReport(last, 0).cash, 10);
  assert.equal(cashReport(last, 0).spent, 25);
  assert.equal(balance(last, barber.id).credit, 0);
  assert.equal(settle(last, barber, 'Efectivo'), last);
});
test('El historial por teléfono separa citas, ventas y anulaciones', () => {
  const { data } = start();
  const phone = uid();
  const visit = sale(data, [data.services[0]], { phone });
  const next = sale(visit, [data.products[0]], { shop: 0, phone, method: 'Tarjeta' });
  next.queue.push({ id: uid(), name: uid(), shop: 0, phone, date: day(1) });
  assert.equal(clients(next)[0].visits, 2);
  assert.equal(clients(next)[0].bookings, 1);
  assert.equal(clients(next)[0].amount, 37.5);
  assert.equal(cashReport(next, 0).cash, 25);
  next.sales[0].voided = true;
  assert.equal(clients(next)[0].amount, 25);
  assert.equal(cashReport(next, -1).income, 25);
});
test('La comisión redondea medio céntimo por ticket y no incluye los productos', () => {
  const { data, barber } = start();
  const ticket = sale(data, [{ ...data.services[0], price: 0.29 }, data.products[0]]);
  assert.equal(balance(ticket, barber.id).due, 0.15);
});
