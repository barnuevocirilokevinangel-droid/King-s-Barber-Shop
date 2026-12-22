import { Tap } from './Motion';
import { Closing } from './Management';
import { useState } from 'react';
import { Plus, Minus, ChevronRight } from 'lucide-react';
import { payments, money, sum, uid } from './services/store';
import { SaleShop, Phone } from './UI';
export function History({ sales, show }) {
  return (
    <div>
      {!sales.length && <p>Sin registros hoy.</p>}
      {sales.map((t) => (
        <Tap key={t.id} className="history" onClick={() => show(t)}>
          <span>
            {t.name}
            <small>
              {t.at} · {t.barber} · {t.method}
            </small>
          </span>
          <b>{money(sum(t.items))}</b>
          <ChevronRight size={18} />
        </Tap>
      ))}
    </div>
  );
}

export default function Register({ shop, data, save, charge, sales, show }) {
  const { shops, barbers, services, products } = data;
  const [branch, select] = useState(shop === -1 ? shops[0].id : shop);
  const [product, pickProduct] = useState('');
  const [notice, tell] = useState('');
  const [cart, edit] = useState([]);
  const items = cart.map((id) => [...services, ...products].find((p) => p.id === id)).filter(Boolean);
  const quantity = (x) => items.filter((i) => i.id === x.id).length;
  const low = products.filter((p) => p.stock <= p.minimum);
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
          {!!low.length && (
            <small role="status" className="gold stock-note">
              Reponer · {low.map((x) => x.name + ' (' + x.stock + ')').join(', ')}
            </small>
          )}
          {[services, products].map((group) => (
            <div key={group === services ? 'services' : 'products'} className="stack">
              <h2>{group === services ? 'Servicios' : 'Productos'}</h2>
              {!group.length && <small>Añade elementos en Configuración.</small>}
              {group.map((x) => (
                <Tap
                  className="choice"
                  key={x.name}
                  disabled={!x.minutes && quantity(x) >= x.stock}
                  onClick={() => edit([...cart, x.id])}
                >
                  <span>
                    <span>{x.name}</span>
                    {!x.minutes && (
                      <small>
                        Stock: {x.stock} · Mínimo: {x.minimum}
                      </small>
                    )}
                  </span>
                  <b>{money(x.price)}</b>
                  <Plus size={17} />
                </Tap>
              ))}
            </div>
          ))}
        </section>
        <form className="panel stack" onSubmit={pay}>
          <div className="row spread">
            <h2>Caja rápida</h2>
            <a href="#cierre" className="gold">
              Ver cierre ↓
            </a>
          </div>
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
                <Tap
                  type="button"
                  className="icon"
                  aria-label={'Quitar ' + x.name}
                  onClick={() => edit(cart.filter((_, i) => i !== cart.indexOf(x.id)))}
                >
                  <Minus size={18} />
                </Tap>
              </div>
            );
          })}
          <div className="options">
            {payments.map((m) => (
              <Tap key={m} type="button" aria-pressed={method === m} onClick={() => setMethod(m)}>
                {m}
              </Tap>
            ))}
          </div>
          <Tap className="btn" disabled={!items.length}>
            Cobrar · {money(sum(items))}
          </Tap>
        </form>
      </div>
      {products.length > 0 && (
        <form
          className="panel stack"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const input = new FormData(form);
            const result = await save({
              action: 'stock',
              id: input.get('product'),
              quantity: +input.get('quantity'),
              shop: branch,
            });
            if (result) {
              tell('Ingreso registrado · ' + input.get('quantity') + ' unidades');
              form.reset();
            }
          }}
        >
          <h2>Ingresar stock</h2>
          <SaleShop filter={shop} value={branch} change={select} />
          <div className="pair">
            <div className="stack">
              Producto
              <input type="hidden" name="product" value={product || products[0].id} />
              {products.map((p, i) => (
                <Tap
                  type="button"
                  key={p.id}
                  className="choice"
                  aria-pressed={product ? product === p.id : i === 0}
                  onClick={() => {
                    pickProduct(p.id);
                    tell('');
                  }}
                >
                  <span>{p.name}</span>
                  <b>{p.stock} u.</b>
                </Tap>
              ))}
            </div>
            <label>
              Unidades a sumar
              <input
                name="quantity"
                required
                type="number"
                min="1"
                max="999999"
                onChange={() => tell('')}
              />
            </label>
          </div>
          <Tap className="outline">Registrar ingreso</Tap>
          {notice && <small role="status">{notice}</small>}
        </form>
      )}
      <div id="cierre">
        <Closing {...{ data, save, shop, sales }} />
      </div>
      <section className="panel stack">
        <h2>Ventas de hoy</h2>
        <History {...{ sales, show }} />
      </section>
    </>
  );
}
