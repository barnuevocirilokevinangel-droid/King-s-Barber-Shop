import { useState } from 'react';
import { Printer, Receipt, ShieldCheck } from 'lucide-react';
import { Modal } from './UI';
import { Tap } from './Motion';
import { money, sum, dateTime, day } from './services/store';
export function Checkout({ order, issue, close }) {
  return (
    <Modal title="Confirmar cobro" close={close}>
      <div className="stack">
        <p>
          {order.name || 'Cliente Varios'} · {order.method}
        </p>
        {order.items.map((i, k) => (
          <div className="row spread" key={k}>
            {i.name}
            <b>{money(i.price)}</b>
          </div>
        ))}
        <Tap className="btn" onClick={issue}>
          <Receipt size={18} />
          Cobrar y ver ticket · {money(sum(order.items))}
        </Tap>
      </div>
    </Modal>
  );
}
export function Ticket({ sale: t, close, owner, save }) {
  const [reason, set] = useState('');
  return (
    <Modal title="Ticket de venta" close={close}>
      <article className="ticket">
        <img src="/logo.png" alt="" />
        <b>King’s Barber Shop</b>
        <div>{t.branch.name}</div>
        <div>{t.branch.address}</div>
        <hr />
        <b>
          {t.voided ? 'ANULADO · ' : ''}
          {t.code}
        </b>
        <div>{dateTime(t.timestamp)}</div>
        <div>Cliente · {t.name}</div>
        <div>Atención · {t.barber}</div>
        <hr />
        {t.items.map((x, j) => (
          <div className="line" key={j}>
            {x.name}
            <b>{money(x.price)}</b>
          </div>
        ))}
        <hr />
        <div className="line">
          TOTAL<b>{money(sum(t.items))}</b>
        </div>
        <div>{t.method}</div>
        <div>Caja · {t.cajero}</div>
        <hr />
        Ticket interno sin valor tributario
      </article>
      <Tap className="btn" onClick={() => window.print()}>
        <Printer size={18} /> Imprimir / Guardar PDF
      </Tap>
      {t.fechaHoraCreacion && (
        <small>
          Reserva creada por {t.creadoPor} · {t.fechaHoraCreacion}
        </small>
      )}
      {t.voided ? (
        <small>
          Anulada por {t.voidedBy} · {dateTime(t.voidedAt)} · {t.reason}
        </small>
      ) : (
        owner &&
        !t.paid && (
          <details>
            <summary>Anular venta</summary>
            <form
              className="stack"
              onSubmit={async (e) => {
                e.preventDefault();
                if (await save({ action: 'void', id: t.id, reason })) set('');
              }}
            >
              <label>
                Motivo obligatorio
                <input required maxLength={200} value={reason} onChange={(e) => set(e.target.value)} />
              </label>
              <Tap className="outline" disabled={!reason.trim()}>
                Confirmar anulación
              </Tap>
            </form>
          </details>
        )
      )}
    </Modal>
  );
}
export function Tickets({ data, shop, show, owner }) {
  const [date, set] = useState(day);
  const list = data.sales.filter((t) => (shop === -1 || t.shop === shop) && (!date || t.sold === date));
  return (
    <section className="panel stack">
      <div className="row spread">
        <h2>Tickets internos</h2>
        {owner && (
          <label>
            Fecha · Vacía para ver todas
            <input type="date" value={date} onChange={(e) => set(e.target.value)} />
          </label>
        )}
      </div>
      {!list.length && <p>Sin ventas para esta selección.</p>}
      {list.map((t) => (
        <Tap className="history" key={t.id} onClick={() => show(t)}>
          <span>
            {t.code} · {t.name}
            <small>
              {dateTime(t.timestamp)} · {t.branch.name} · {t.barber} · {t.method}
            </small>
          </span>
          <b className={t.voided ? '' : 'gold'}>{t.voided ? 'Anulado' : money(sum(t.items))}</b>
        </Tap>
      ))}
    </section>
  );
}
export function Audit({ data, shop }) {
  const [limit, more] = useState(50);
  const [type, filter] = useState('');
  const [user, by] = useState('');
  const [term, search] = useState('');
  const list = data.audit.filter(
    (a) =>
      (shop === -1 || shop === a.shop) &&
      (type === '' || a.type === type) &&
      (user === '' || a.creadoPor === user) &&
      a.detail.toLowerCase().includes(term.trim().toLowerCase()),
  );
  return (
    <section className="panel stack">
      <h2 className="row">
        <ShieldCheck size={20} />
        {type === 'Stock' ? 'Historial de stock' : 'Historial de actividad'}
      </h2>
      <div className="grid3">
        <label>
          Tipo
          <select value={type} onChange={(e) => filter(e.target.value)}>
            <option value="">Todos los movimientos</option>
            {[...new Set(data.audit.map((x) => x.type))].sort().map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label>
          Usuario
          <select value={user} onChange={(e) => by(e.target.value)}>
            <option value="">Todos los usuarios</option>
            {[...new Set(data.audit.map((x) => x.creadoPor))].sort().map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label>
          Buscar
          <input
            type="search"
            value={term}
            onChange={(e) => search(e.target.value)}
            placeholder="Ticket, producto o cliente"
          />
        </label>
      </div>
      {!list.length && <p>Sin movimientos.</p>}
      {list.slice(0, limit).map((a) => (
        <article className="entry" key={a.id}>
          <div className="row spread">
            <b className="gold">{a.type}</b>
            <small>{dateTime(a.timestamp)}</small>
          </div>
          <p>{a.detail}</p>
          <small>
            {a.creadoPor} · {a.branch}
          </small>
          {a.group && (
            <details>
              <summary>Ver cambio</summary>
              {[a.before, a.after].map((v, k) => (
                <p key={k}>
                  {k ? 'Después' : 'Antes'} ·{' '}
                  {v
                    ? Object.entries(v)
                        .filter(([key]) => key !== 'id')
                        .map(([key, val]) => key + ' = ' + val)
                        .join(' · ')
                    : '—'}
                </p>
              ))}
            </details>
          )}
        </article>
      ))}
      {limit < list.length && (
        <Tap className="outline" onClick={() => more(limit + 50)}>
          Ver más movimientos
        </Tap>
      )}
    </section>
  );
}
