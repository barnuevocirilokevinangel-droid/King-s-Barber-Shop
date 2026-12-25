import { Tap, Transition } from './Motion';
import { Advance, Settlement, Customers } from './Management';
import { balance } from './services/operations';
import { useState } from 'react';
import {
  ShieldCheck,
  LayoutDashboard,
  Wallet,
  Users,
  Scissors,
  Banknote,
  Receipt,
  Settings as SettingsIcon,
  LogOut,
  ArrowUpRight,
  Store,
  FileText,
} from 'lucide-react';
import { day, dayOfPayment, dateText, money, sum, total, cuts, commission } from './services/store';
import Queue from './Queue';
import Register from './Register';
import { Checkout, Ticket, Tickets, Audit } from './Tickets';
import Settings from './Settings';

function Payroll({ data, save, sales, shop }) {
  const [target, setTarget] = useState(null);
  return (
    <div className="stack">
      <p>Comisión sobre servicios. Los productos se suman al neto del dueño, antes de otros gastos.</p>
      <div className="grid3">
        {!data.barbers.length && <p>Añade barberos en Configuración.</p>}
        {data.barbers.map(({ name: barber, id, rate }) => {
          const list = sales.filter((x) => x.barberId === id);
          const settledToday = data.sales.filter((t) =>
            t.barberId === id && t.paid && !t.voided && dayOfPayment(t.paid) === day());
          const { due, gross, credit, pending } = balance(data, id);
          const prior = pending.some((t) => t.sold !== day());
          return (
            <article className="panel stack" key={id}>
              <h3>{barber}</h3>
              {[
                ['Cortes', cuts(list)],
                ['Vendido', money(total(list))],
                ...(rate == null
                  ? [['Comisión', 'Por definir']]
                  : [
                      ['Comisión · ' + rate + '%', money(commission(list))],
                      ['Neto dueño', money(total(list) - commission(list))],
                      ['Liquidado hoy', money(commission(settledToday))],
                      ...(prior ? [['Pendiente con días previos', money(gross)]] : []),
                      ['Adelantos pendientes', money(credit)],
                      ...(credit > gross ? [['Vale a favor de caja', money(credit - gross)]] : []),
                      ['Por pagar', money(due)],
                    ]),
              ].map(([label, value]) => (
                <div className="row spread" key={label}>
                  <span>{label}</span>
                  <b>{value}</b>
                </div>
              ))}
              <Tap
                className="outline"
                disabled={!pending.length || rate == null}
                onClick={() => setTarget(id)}
              >
                {rate == null
                  ? 'Define la comisión'
                  : pending.length
                    ? 'Liquidar turno'
                    : 'Sin saldo pendiente'}
              </Tap>
              <Advance save={save} barber={{ id, name: barber, shop }} />
            </article>
          );
        })}
      </div>
      {target && <Settlement data={data} save={save} id={target} close={() => setTarget(null)} />}
    </div>
  );
}

/** @type {Array<[string, typeof LayoutDashboard]>} */
const tabs = [
  ['Resumen', LayoutDashboard],
  ['Caja', Store],
  ['Liquidaciones', Wallet],
  ['Tickets / Ventas', FileText],
  ['Clientes', Users],
  ['Configuración', SettingsIcon],
  ['Auditoría', ShieldCheck],
];

export default function AdminDashboard({ data, save, logout }) {
  const owner = data.actor.role === 'Dueño';
  const shop = data.shops[0].id;
  const [tab, open] = useState(0);
  /** @typedef {{id:string, shop:number, items:Array<{id:string, price:number}>, method:string, barber:string}} Order */
  const [order, charge] = useState(/** @type {Order | null} */ (null));
  const [ticket, pick] = useState(null);
  const [version, refresh] = useState(0);
  const sales = data.sales.filter((t) => !t.voided && t.sold === day());
  const queue = data.queue;
  const waiting = queue.filter((q) => !q.started && q.date <= day()).length;
  const stats = [
    ['Ingresos', money(total(sales)), Banknote],
    ['Cortes realizados', cuts(sales), Scissors],
    ['En espera', waiting, Users],
    ['Ticket promedio', money(Math.round(Math.round(total(sales) * 100) / (sales.length || 1)) / 100), Receipt],
  ];
  const show = (s) => pick(s.id);
  const selectedSale = data.sales.find((s) => s.id === ticket);
  async function issue() {
    if (!order) return;
    const result = await save({
      action: 'sale',
      order: { ...order, items: order.items.map((x) => x.id) },
      total: sum(order.items),
    });
    if (result) {
      charge(null);
      pick(result.id);
      refresh((n) => n + 1);
    }
  }
  const alerts = [
    [data.barbers.filter((b) => b.rate == null).length, 'Comisiones por definir', 5],
    [
      data.products
        .filter((p) => p.stock <= p.minimum)
        .map((p) => p.name + ' (' + p.stock + ')')
        .join(', '),
      'Stock bajo',
      5,
    ],
    [queue.filter((q) => !q.confirmed).length, 'Reservas por confirmar', 0],
    [
      data.barbers.filter((b) => balance(data, b.id).pending.length).length,
      'Liquidaciones pendientes',
      2,
    ],
  ].filter(([value]) => !!value);
  return (
    <div className="admin">
      <aside>
        <img className="logo" src="/logo.png" alt="King’s Barber Shop" />
        <nav>
          {tabs.map(
            ([label, Icon], i) =>
              (owner || [0, 1, 3].includes(i)) && (
                <Tap
                  key={label}
                  aria-pressed={tab === i}
                  onClick={() => {
                    open(i);
                    window.scrollTo(0, 0);
                  }}
                >
                  <Icon size={20} />
                  {label}
                </Tap>
              ),
          )}
        </nav>
        <a href="/">
          Web pública <ArrowUpRight size={17} />
        </a>
        <Tap onClick={logout}>
          <LogOut size={17} /> Salir
        </Tap>
      </aside>
      <main className="stack">
        <div className="row spread title">
          <div>
            <div className="eyebrow">
              {data.actor.user} · {data.actor.role} · {dateText(day())}
            </div>
            <h1>{tab ? tabs[tab][0] : 'Resumen del día'}</h1>
          </div>
        </div>
        <Transition page={tab}>
          {tab < 3 && (
            <div className="stats">
              {stats.map(([label, value, Icon]) => (
                <div className="panel" key={label}>
                  <Icon className="gold" size={21} />
                  <small>{label}</small>
                  <b>{value}</b>
                </div>
              ))}
            </div>
          )}
          {owner && tab === 0 && alerts.length > 0 && (
            <section className="panel stack">
              <h2>Por revisar</h2>
              {alerts.map(([value, label, index]) => (
                <Tap
                  key={label}
                  className="row spread"
                  onClick={() =>
                    index ? open(index) : document.querySelector('.client')?.scrollIntoView()
                  }
                >
                  {label}
                  <b className="gold">{value}</b>
                </Tap>
              ))}
            </section>
          )}
          {tab === 0 && <Queue key={shop} {...{ queue, data, save, shop, charge, sales, show }} />}
          {tab === 1 && (
            <Register key={shop + ':' + version} {...{ data, save, shop, charge, sales, show }} />
          )}
          {owner && tab === 2 && <Payroll key={shop} {...{ data, save, sales, shop }} />}
          {tab === 3 && <Tickets {...{ data, show, owner }} />}
          {owner && tab === 4 && <Customers data={data} />}
          {owner && tab === 5 && <Settings {...{ data, save }} />}
          {owner && tab === 6 && <Audit data={data} />}
        </Transition>
      </main>
      {order && <Checkout {...{ order, issue }} close={() => charge(null)} />}
      {selectedSale && <Ticket sale={selectedSale} close={() => pick(null)} {...{ owner, save }} />}
    </div>
  );
}
