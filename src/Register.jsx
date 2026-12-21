import { useState } from 'react';
import { Plus, Minus, ChevronRight } from 'lucide-react';
import { payments, money, sum, uid } from './services/store';
import { SaleShop, Phone } from './UI';
export function History({ sales, show }) {
  return (
    <div>
      {!sales.length && <p>Sin registros hoy.</p>}
      {sales.map((t) => (
        <button key={t.id} className="history" onClick={() => show(t)}>
          <span>
            {t.name}
            <small>
              {t.at} · {t.barber} · {t.method}
            </small>
          </span>
          <b>{money(sum(t.items))}</b>
          <ChevronRight size={18} />
        </button>
      ))}
    </div>
  );
}

export default function Register({ shop, data, charge, sales, show }) {
  const { shops, barbers, services, products } = data;
  const [branch, select] = useState(shop === -1 ? shops[0].id : shop);
  const [items, edit] = useState([]);
  const [phone, setPhone] = useState('');
  const [method, setMethod] = useState(payments[0]);
  function pay(e) {
    e.preventDefault();
    if (!items.length) return;
    const form = new FormData(e.currentTarget);
    charge({
      id: uid(),
      name: form.get('name').trim(),
      shop: branch,
      barber: form.get('barber'),
      items,
      method,
      phone,
    });
  }
  return (
    <>
      <div className="register">
        <section className="panel stack">
          {[services, products].map((group) => (
            <div key={group === services ? 'services' : 'products'} className="stack">
              <h2>{group === services ? 'Servicios' : 'Productos'}</h2>
              {!group.length && <small>Añade elementos en Configuración.</small>}
              {group.map((x) => (
                <button className="choice" key={x.name} onClick={() => edit([...items, x])}>
                  <span>{x.name}</span>
                  <b>{money(x.price)}</b>
                  <Plus size={17} />
                </button>
              ))}
            </div>
          ))}
        </section>
        <form className="panel stack" onSubmit={pay}>
          <h2>Caja rápida</h2>
          <SaleShop filter={shop} value={branch} change={select} />
          <label>
            Barbero
            <select name="barber" key={branch} required={items.some((x) => x.minutes)}>
              {!items.some((x) => x.minutes) && <option value="">Mostrador</option>}
              {barbers
                .filter((b) => b.shop === branch)
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
            </select>
          </label>
          {items.some((x) => x.minutes) && !barbers.some((b) => b.shop === branch) && (
            <small>Registra un barbero para esta sede en Configuración.</small>
          )}
          <div className="pair">
            <label>
              Cliente
              <input name="name" placeholder="Opcional" maxLength={60} />
            </label>
            <label>
              WhatsApp (+51)
              <Phone value={phone} change={setPhone} />
            </label>
          </div>
          {!items.length && <small>Selecciona servicios o productos para empezar.</small>}
          {[...new Set(items)].map((x) => {
            const count = items.filter((i) => i === x).length;
            return (
              <div className="row spread" key={x.name}>
                <span>
                  {count} × {x.name}
                </span>
                <b>{money(count * x.price)}</b>
                <button
                  type="button"
                  className="icon"
                  aria-label={'Quitar ' + x.name}
                  onClick={() => edit(items.filter((_, i) => i !== items.indexOf(x)))}
                >
                  <Minus size={18} />
                </button>
              </div>
            );
          })}
          <div className="options">
            {payments.map((m) => (
              <button key={m} type="button" aria-pressed={method === m} onClick={() => setMethod(m)}>
                {m}
              </button>
            ))}
          </div>
          <button className="btn" disabled={!items.length}>
            Cobrar · {money(sum(items))}
          </button>
        </form>
      </div>
      <section className="panel stack">
        <h2>Ventas de hoy</h2>
        <History {...{ sales, show }} />
      </section>
    </>
  );
}
