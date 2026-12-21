import { commission, day, hour, payments, sum, total, uid } from './store.js';

const cents = (n) => Math.round(n * 100);

export function expense(shop, concept, amount, method, extra = {}) {
  return {
    id: uid(),
    date: day(),
    time: hour(),
    shop,
    concept,
    amount: cents(amount) / 100,
    method,
    ...extra,
  };
}
export function cashReport(data, shop, date = day()) {
  const here = (t) => shop === -1 || t.shop === shop;
  const sales = data.sales.filter((t) => here(t) && !t.voided && t.sold === date);
  const expenses = data.expenses.filter((t) => here(t) && t.date === date);
  const rows = payments.map((method) => {
    const income = total(sales.filter((t) => t.method === method));
    const out = expenses.filter((t) => t.method === method).reduce((s, e) => s + cents(e.amount), 0);
    return { method, income, out: out / 100, net: (cents(income) - out) / 100 };
  });
  const spent = expenses.reduce((s, e) => s + cents(e.amount), 0);
  return { rows, sales, expenses, spent: spent / 100, income: total(sales), cash: rows[0].net };
}

export function balance(data, barberId) {
  const pending = data.sales.filter(
    (s) => s.barberId === barberId && !s.voided && !s.paid && s.items.some((i) => i.minutes),
  );
  const advances = data.expenses.filter((x) => x.advance === barberId && x.remaining > 0);
  const credit = advances.reduce((s, x) => s + cents(x.remaining), 0);
  const gross = cents(commission(pending));
  return {
    pending,
    advances,
    gross: gross / 100,
    credit: credit / 100,
    used: Math.min(credit, gross) / 100,
    due: Math.max(0, gross - credit) / 100,
  };
}

export function settle(data, barber, method) {
  const { pending, used, due } = balance(data, barber.id);
  if (!pending.length) return data;
  const ids = new Set(pending.map((t) => t.id));
  let left = cents(used);
  const expenses = data.expenses.map((x) => {
    if (x.advance !== barber.id || !left) return x;
    const applied = Math.min(left, cents(x.remaining));
    left -= applied;
    return { ...x, remaining: (cents(x.remaining) - applied) / 100 };
  });
  const paid = Date.now();
  if (due)
    expenses.push(
      expense(barber.shop, 'Liquidación · ' + barber.name, due, method, { settlement: barber.id }),
    );
  return { ...data, expenses, sales: data.sales.map((s) => (ids.has(s.id) ? { ...s, paid } : s)) };
}

export function clients(data, shop) {
  const records = new Map();
  for (const t of [...data.sales, ...data.queue]) {
    if (t.voided || (shop !== -1 && shop !== t.shop)) continue;
    const name = t.name?.trim();
    if (!t.phone && (!name || name === 'Cliente Varios')) continue;
    const id = t.phone || t.doc || t.id;
    if (!records.has(id))
      records.set(id, {
        id,
        phone: t.phone,
        name: '',
        visits: 0,
        amount: 0,
        branches: new Map(),
        last: '',
        bookings: 0,
      });
    const person = records.get(id);
    if (!person.name && name !== 'Cliente Varios') person.name = name;
    const branch = t.branch?.name || data.shops.find((s) => s.id === t.shop)?.name;
    if (t.sold) {
      person.visits++;
      person.amount += cents(sum(t.items));
      const info = person.branches.get(t.shop) || { name: branch, count: 0 };
      info.count++;
      person.branches.set(t.shop, info);
      const service = t.items.find((x) => x.minutes);
      if (!person.last && service) person.last = service.name;
    } else {
      person.bookings++;
      person.nextBranch = branch;
    }
  }
  return [...records.values()].map((p) => ({
    ...p,
    amount: p.amount / 100,
    branch: [...p.branches.values()].sort((a, b) => b.count - a.count)[0]?.name || p.nextBranch,
  }));
}
