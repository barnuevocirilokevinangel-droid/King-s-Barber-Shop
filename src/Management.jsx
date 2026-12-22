import { Tap } from './Motion';
import { useState } from 'react';
import { MessageCircle, Printer, Plus, Search, Wallet } from 'lucide-react';
import { day, hour, cashStatus, money, payments, whatsapp } from './services/store';
import { balance, cashReport, clients } from './services/operations';
import { Modal, SaleShop } from './UI';

export function Payment({ label = 'Medio de pago' }) {
  return (
    <label>
      {label}
      <select name="method">
        {payments.map((method) => (
          <option key={method}>{method}</option>
        ))}
      </select>
    </label>
  );
}

function Outflow({ data, save, shop, barber, close }) {
  const [branch, select] = useState(shop === -1 ? data.shops[0].id : shop);
  const [reason, set] = useState('');
  async function submit(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const amount = Number(form.get('amount'));
    if (
      await save({
        action: barber ? 'advance' : 'expense',
        shop: branch,
        concept: reason.trim(),
        amount,
        method: form.get('method'),
        barber: barber?.id,
      })
    )
      close();
  }
  return (
    <Modal title={barber ? 'Adelanto a ' + barber.name : 'Registrar egreso'} close={close}>
      <form className="stack" onSubmit={submit}>
        <SaleShop filter={shop} value={branch} change={select} />
        {!barber && (
          <label>
            Concepto
            <input
              name="concept"
              value={reason}
              required
              maxLength={100}
              onChange={(e) => set(e.target.value)}
            />
          </label>
        )}
        <label>
          Monto en soles
          <input
            type="number"
            min=".01"
            max="1000000"
            step=".01"
            inputMode="decimal"
            name="amount"
            required
          />
        </label>
        <Payment />
        {barber && (
          <small>
            Quedará registrado como egreso. El saldo se descontará de sus próximas liquidaciones.
          </small>
        )}
        <Tap className="btn" disabled={!barber && !reason.trim()}>
          Guardar {barber ? 'adelanto' : 'egreso'}
        </Tap>
      </form>
    </Modal>
  );
}

export function Advance({ data, save, barber }) {
  const [adding, set] = useState(false);
  return (
    <>
      <Tap className="textlink" onClick={() => set(true)}>
        <Plus size={16} />
        Adelanto / Vale
      </Tap>
      {adding && <Outflow {...{ data, save, barber }} shop={barber.shop} close={() => set(false)} />}
    </>
  );
}
export function Settlement({ data, save, id, close }) {
  const barber = data.barbers.find((b) => b.id === id);
  const { gross, used, due } = balance(data, id);
  if (!barber) return null;
  return (
    <Modal title={'Liquidar a ' + barber.name} close={close}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          if (
            await save({
              action: 'settle',
              id,
              method: new FormData(e.currentTarget).get('method') || 'Efectivo',
              due,
            })
          )
            close();
        }}
      >
        <div className="row spread">
          Comisiones pendientes<b>{money(gross)}</b>
        </div>
        <div className="row spread">
          Adelantos aplicados<b>− {money(used)}</b>
        </div>
        {due > 0 && (
          <>
            <Payment />
            <small>Se registrará solo el pago neto como egreso de esta sede.</small>
          </>
        )}
        <Tap className="btn">Confirmar pago · {money(due)}</Tap>
      </form>
    </Modal>
  );
}

export function Closing({ data, save, shop, sales }) {
  const [adding, open] = useState(false);
  const [counted, count] = useState('');
  const [closed, setClosed] = useState('');
  const { rows, cash, spent, income, expenses } = cashReport(data, shop);
  const branch = data.shops.find((s) => s.id === shop)?.name || 'Todas las sedes';
  return (
    <section className="panel stack closing">
      <div className="row spread">
        <h2>Cierre de caja</h2>
        <Tap className="outline" onClick={() => open(true)}>
          <Plus size={16} />
          Registrar egreso
        </Tap>
      </div>
      <article className="stack report">
        <h3 className="print-heading">King’s Barber Shop · Reporte de cierre diario</h3>
        <small>
          {branch} · {day()} · {hour()} · {sales.length} {sales.length === 1 ? 'venta' : 'ventas'}
        </small>
        <div className="ledger">
          <b>Medio</b>
          <b>Ingresos</b>
          <b>Egresos</b>
          <b>Neto</b>
        </div>
        {rows.map((r) => (
          <div className="ledger" key={r.method}>
            <span>{r.method}</span>
            <span>{money(r.income)}</span>
            <span>{money(r.out)}</span>
            <span>{money(r.net)}</span>
          </div>
        ))}
        <div className="ledger">
          <b>Total</b>
          <b>{money(income)}</b>
          <b>{money(spent)}</b>
          <b>{money(income - spent)}</b>
        </div>
        <div className="row spread">
          <strong className="row">
            <Wallet size={19} />
            Efectivo esperado en caja
          </strong>
          <h3 className="gold">{money(cash)}</h3>
        </div>
        <div className="row spread count-line">
          <label>
            Efectivo contado (S/)
            <input
              inputMode="decimal"
              type="number"
              min="0"
              step=".01"
              placeholder="0.00"
              value={counted}
              onChange={(e) => {
                count(e.target.value);
                setClosed('');
              }}
            />
          </label>
          {counted !== '' && Number(counted) >= 0 && (
            <b>
              Contado {money(Number(counted))} ·{' '}
              {cashStatus((Math.round(Number(counted) * 100) - Math.round(cash * 100)) / 100)}
            </b>
          )}
        </div>
        {!!expenses.length && (
          <>
            <h3>Gastos y egresos</h3>
            {expenses
              .slice()
              .reverse()
              .map((e) => (
                <div key={e.id} className="row spread entry">
                  <div>
                    {e.concept}
                    <small>
                      {e.time} · {data.shops.find((s) => s.id === e.shop)?.name} · {e.method}
                    </small>
                  </div>
                  <b>{money(e.amount)}</b>
                </div>
              ))}
          </>
        )}
      </article>
      <Tap className="btn" onClick={() => window.print()}>
        <Printer size={17} />
        Imprimir / Guardar reporte
      </Tap>
      {shop === -1 ? (
        <small>Selecciona una sede arriba para registrar el cierre.</small>
      ) : (
        <Tap
          className="btn"
          disabled={!counted || +counted < 0 || !!closed}
          onClick={async () => {
            if (await save({ action: 'close', shop, counted: +counted, expected: cash }))
              setClosed('Cierre registrado · ' + hour());
          }}
        >
          {closed || 'Registrar cierre de caja'}
        </Tap>
      )}
      {adding && <Outflow {...{ data, save, shop }} close={() => open(false)} />}
    </section>
  );
}

const normalize = (text) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
export function Customers({ data, shop }) {
  const [term, search] = useState('');
  const list = clients(data, shop).filter((p) =>
    normalize([p.name, p.phone, p.branch].join(' ')).includes(normalize(term)),
  );
  return (
    <section className="panel stack">
      <label className="search-line">
        <Search size={19} />
        <input
          type="search"
          aria-label="Buscar clientes"
          placeholder="Nombre, celular o sede"
          value={term}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      <small>
        {list.length} {list.length === 1 ? 'cliente' : 'clientes'} · Las visitas cuentan al cobrar.
      </small>
      {!list.length && (
        <p>
          {term
            ? 'No encontramos coincidencias.'
            : 'Aquí aparecerán los clientes de reservas, cola y caja.'}
        </p>
      )}
      {list.map((p) => (
        <article className="customer entry" key={p.id}>
          <div>
            <strong>{p.name || p.phone}</strong>
            <small>
              {[p.name && p.phone, p.bookings && p.bookings + ' en agenda'].filter(Boolean).join(' · ')}
            </small>
          </div>
          <div>
            <small>{p.visits ? 'Sede frecuente' : 'Sede de la cita'}</small>
            {p.branch}
          </div>
          <div>
            <small>Último servicio</small>
            {p.last || 'Sin servicios'}
          </div>
          <div>
            <small>
              {p.visits} {p.visits === 1 ? 'visita' : 'visitas'}
            </small>
            <b className="gold">{money(p.amount)}</b>
          </div>
          {p.phone ? (
            <a
              className="outline"
              href={whatsapp(
                p.phone,
                'Hola' +
                  (p.name ? ', ' + p.name : '') +
                  '. Te escribimos de King’s Barber Shop. ¿Te gustaría reservar tu próxima cita?',
              )}
              target="_blank"
              rel="noreferrer"
            >
              <MessageCircle size={17} />
              WhatsApp
            </a>
          ) : (
            <small>Sin WhatsApp</small>
          )}
        </article>
      ))}
    </section>
  );
}
