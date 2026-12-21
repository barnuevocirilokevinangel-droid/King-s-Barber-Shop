import { useState, useEffect } from 'react';
import {
  ArrowLeft,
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
import { day, dateText, money, total, cuts, commission, recordSale, loadData } from './services/store';
import { access, verify, firstUse, api } from './services/access';
import { Shops, Modal } from './UI';
import Queue from './Queue';
import Register from './Register';
import Documents, { Checkout, Ticket, transmit } from './Documents';
import Settings from './Settings';

function Login({ shop, change, login, server }) {
  const [error, warn] = useState('');
  const [creating] = useState(() => server === false && firstUse());
  const [busy, set] = useState(false);
  async function submit(e) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const pin = f.get('pin');
    if (creating && f.get('confirm') !== pin) return warn('Las claves no coinciden.');
    set(true);
    try {
      if (await verify(pin, server, creating)) login(true);
      else warn('Clave incorrecta.');
    } catch (err) {
      warn(err.message);
    } finally {
      set(false);
    }
  }
  return (
    <main className="login">
      <form className="panel stack" onSubmit={submit}>
        <img className="logo" src="/logo.png" alt="King’s Barber Shop" />
        <h1>Panel de gestión</h1>
        {creating && (
          <small>Primer acceso. Crea una clave de al menos 8 caracteres para este navegador.</small>
        )}
        <label>
          Sede
          <Shops all value={shop} change={change} />
        </label>
        <label>
          Clave de acceso
          <input
            type="password"
            name="pin"
            minLength={8}
            maxLength={128}
            autoComplete={creating ? 'new-password' : 'current-password'}
            required
          />
        </label>
        {creating && (
          <label>
            Confirmar clave
            <input type="password" name="confirm" autoComplete="new-password" required />
          </label>
        )}
        {error && <small role="alert">{error}</small>}
        <button className="btn" disabled={busy}>
          {creating ? 'Crear clave e ingresar' : 'Ingresar al panel'}
        </button>
        <a className="textlink" href="/">
          <ArrowLeft size={16} /> Volver a la web
        </a>
      </form>
    </main>
  );
}
function Payroll({ data, save, sales, shop }) {
  const [target, setTarget] = useState(null);
  const pending = sales.filter((s) => s.barberId === target && !s.paid);
  function settle() {
    const ids = new Set(pending.map((t) => t.id));
    save({ ...data, sales: data.sales.map((s) => (ids.has(s.id) ? { ...s, paid: Date.now() } : s)) });
    setTarget(null);
  }
  return (
    <div className="stack">
      <p>Comisión sobre servicios. Los productos se suman al neto del dueño, antes de otros gastos.</p>
      <div className="grid3">
        {!data.barbers.length && <p>Añade barberos en Configuración.</p>}
        {data.shops.map(
          (s, i) =>
            (shop === -1 || shop === s.id) &&
            data.barbers
              .filter((b) => b.shop === s.id)
              .map(({ name: barber, id, rate }) => {
                const list = sales.filter((x) => x.barberId === id);
                const due = commission(list.filter((x) => !x.paid));
                return (
                  <article className="panel stack" key={barber}>
                    <h3>
                      {barber}
                      <small>{s.name}</small>
                    </h3>
                    {[
                      ['Cortes', cuts(list)],
                      ['Facturado', money(total(list))],
                      ['Comisión · ' + rate + '%', money(commission(list))],
                      ['Neto dueño', money(total(list) - commission(list))],
                      ['Liquidado', money(commission(list) - due)],
                      ['Por pagar', money(due)],
                    ].map(([label, value]) => (
                      <div className="row spread" key={label}>
                        <span>{label}</span>
                        <b>{value}</b>
                      </div>
                    ))}
                    <button className="outline" disabled={!due} onClick={() => setTarget(id)}>
                      {due ? 'Liquidar turno' : 'Sin saldo pendiente'}
                    </button>
                  </article>
                );
              }),
        )}
      </div>
      {target && (
        <Modal
          title={'Liquidar a ' + data.barbers.find((b) => b.id === target)?.name}
          close={() => setTarget(null)}
        >
          <p>Se marcará como pagada la comisión pendiente de {cuts(pending)} cortes de hoy.</p>
          <button className="btn" disabled={!commission(pending)} onClick={settle}>
            Confirmar pago · {money(commission(pending))}
          </button>
        </Modal>
      )}
    </div>
  );
}

const tabs = [
  ['Resumen', LayoutDashboard],
  ['Caja', Store],
  ['Liquidaciones', Wallet],
  ['Comprobantes', FileText],
  ['Configuración', SettingsIcon],
];

export default function AdminDashboard({ data, save }) {
  const [auth, login] = useState(false);
  const [server, connect] = useState(null);
  const [selected, select] = useState(-1);
  const shop = data.shops.some((x) => x.id === selected) ? selected : -1;
  const [tab, open] = useState(0);
  const [order, charge] = useState(null);
  const [ticket, pick] = useState(null);
  const [version, refresh] = useState(0);
  const [error, warn] = useState('');
  useEffect(() => {
    access()
      .then((s) => {
        connect(s.enabled);
        login(!!s.logged);
      })
      .catch(() => connect('error'));
  }, []);
  if (server === null) return <main className="login">Comprobando acceso…</main>;
  if (server === 'error')
    return <main className="login">Servicio de acceso no disponible. Recarga la página.</main>;
  if (!auth) return <Login {...{ shop, change: select, login, server }} />;
  const here = (t) => shop === -1 || t.shop === shop;
  const sales = data.sales.filter((t) => !t.voided && here(t) && t.sold === day());
  const queue = data.queue.filter(here);
  const waiting = queue.filter((q) => !q.started && q.date <= day()).length;
  const stats = [
    ['Ingresos', money(total(sales)), Banknote],
    ['Cortes realizados', cuts(sales), Scissors],
    ['En espera', waiting, Users],
    ['Ticket promedio', money(total(sales) / (sales.length || 1)), Receipt],
  ];
  const show = (s) => pick(s.id);
  const selectedSale = data.sales.find((s) => s.id === ticket);
  function update(id, patch) {
    const now = loadData();
    const prev = now.sales.find((s) => s.id === id);
    if (patch.status === 'Listo para envío SUNAT' && prev?.status !== 'Pendiente de conexión SUNAT')
      return;
    if (
      !prev ||
      prev.voided ||
      (patch.voided && (prev.paid || !['Pendiente de conexión SUNAT', 'Interno'].includes(prev.status)))
    )
      return;
    return save({ ...now, sales: now.sales.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
  }
  async function issue(customer) {
    if (navigator.locks) return navigator.locks.request('kings-sale', () => commitOrder(customer));
    return commitOrder(customer);
  }
  async function commitOrder(customer) {
    try {
      const latest = loadData();
      if (latest.revision !== data.revision)
        throw Error('Los datos cambiaron. Revisa el pedido antes de cobrar.');
      const next = recordSale(latest, order, customer);
      if (!save(next)) return;
      const sale = next.sales[0];
      charge(null);
      show(sale);
      refresh((n) => n + 1);
      await transmit(sale, server, update);
    } catch (e) {
      warn(e.message);
      charge(null);
    }
  }
  return (
    <div className="admin">
      {error && (
        <button className="alert" onClick={() => warn('')}>
          {error} ×
        </button>
      )}
      <aside>
        <img className="logo" src="/logo.png" alt="King’s Barber Shop" />
        <nav>
          {tabs.map(([label, Icon], i) => (
            <button
              key={label}
              aria-pressed={tab === i}
              onClick={() => {
                open(i);
                window.scrollTo(0, 0);
              }}
            >
              <Icon size={20} />
              {label}
            </button>
          ))}
        </nav>
        <a href="/">
          Web pública <ArrowUpRight size={17} />
        </a>
        <button
          onClick={() => {
            if (server)
              api({ action: 'logout' }).catch(() => warn('No se pudo cerrar la sesión del servidor.'));
            select(-1);
            open(0);
            login(false);
          }}
        >
          <LogOut size={17} /> Salir
        </button>
      </aside>
      <main className="stack">
        <div className="row spread title">
          <div>
            <div className="eyebrow">Hoy · {dateText(day())}</div>
            <h1>{tab ? tabs[tab][0] : 'Resumen del día'}</h1>
          </div>
          <Shops all value={shop} change={select} />
        </div>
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
        {tab === 0 && <Queue key={shop} {...{ queue, data, save, shop, charge, sales, show }} />}
        {tab === 1 && <Register key={shop + ':' + version} {...{ data, shop, charge, sales, show }} />}
        {tab === 2 && <Payroll key={shop} {...{ data, save, sales, shop }} />}
        {tab === 3 && <Documents {...{ data, shop, show }} create={() => open(1)} />}
        {tab === 4 && <Settings {...{ data, save, server }} />}
      </main>
      {order && <Checkout {...{ order, issue }} close={() => charge(null)} />}
      {selectedSale && (
        <Ticket sale={selectedSale} close={() => pick(null)} {...{ server, update, data }} />
      )}
    </div>
  );
}
