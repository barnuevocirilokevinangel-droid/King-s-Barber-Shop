import { Tap } from './Motion';
import { useState } from 'react';
import { Plus, Armchair, Check } from 'lucide-react';
import { day, dateText, money, sum, payments, uid } from './services/store';
import { Modal, SaleShop, Phone } from './UI';
import { History } from './Register';

function WalkIn({ shop, close, add, data }) {
  const { shops, services, barbers } = data;
  const [branch, select] = useState(shop === -1 ? shops[0].id : shop);
  const [name, edit] = useState('');
  const [phone, setPhone] = useState('');
  return (
    <Modal title="Nuevo cliente" close={close}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          add({
            id: uid(),
            shop: branch,
            name: name.trim(),
            phone,
            source: form.get('source'),
            date: day(),
            barber: form.get('barber'),
            items: [services[form.get('service')]],
          });
        }}
      >
        <label>
          Nombre
          <input
            required
            maxLength={60}
            value={name}
            onChange={(e) => edit(e.target.value)}
            placeholder="Nombre del cliente"
          />
        </label>
        <label>
          WhatsApp (+51) · Opcional
          <Phone value={phone} change={setPhone} />
        </label>
        <SaleShop filter={shop} value={branch} change={select} />
        <label>
          Servicio
          <select required name="service">
            {services.map((s, i) => (
              <option key={s.name} value={i}>
                {s.name} · {money(s.price)}
              </option>
            ))}
          </select>
        </label>
        <div className="pair">
          <label>
            Barbero
            <select required name="barber" key={branch}>
              {barbers
                .filter((b) => b.shop === branch)
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Origen
            <select name="source">
              <option>Presencial</option>
              <option>Web</option>
            </select>
          </label>
        </div>
        <Tap className="btn" disabled={!name.trim()}>
          Añadir a la cola
        </Tap>
      </form>
    </Modal>
  );
}

export default function Queue({ queue, data, save, shop, charge, sales, show }) {
  const { shops, barbers } = data;
  const [adding, setAdding] = useState(false);
  const [history, setHistory] = useState(false);
  const busy = (b) => queue.some((t) => t.barber === b && t.started);
  function update(q, patch) {
    save({ ...data, queue: data.queue.map((x) => (x.id === q.id ? { ...x, ...patch } : x)) });
  }
  const today = queue.filter((q) => q.date <= day());
  const upcoming = queue
    .filter((q) => q.date > day())
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  function row(q) {
    const future = q.date > day();
    const occupied = busy(q.barber);
    return (
      <article key={q.id} className="client">
        <div>
          <b>{q.name}</b>
          <small>
            {q.source} · {shops.find((s) => s.id === q.shop)?.name}
            {q.phone && ' · ' + q.phone}
          </small>
          {q.items
            .filter((item) => !item.minutes)
            .map((item) => (
              <Tap
                className="textlink"
                key={item.id}
                onClick={() => update(q, { items: q.items.filter((i) => i.id !== item.id) })}
              >
                Quitar {item.name}
              </Tap>
            ))}
          <small>
            {q.items.map((x) => x.name).join(' + ')} · {money(sum(q.items))}
          </small>
        </div>
        <div>
          <strong className={q.started ? 'green' : 'gold'}>
            {future ? dateText(q.date) : q.started ? 'En silla' : 'En espera'}
          </strong>
          <small>
            {q.started
              ? Math.floor((Date.now() - q.started) / 60000) +
                ' min · ' +
                barbers.find((b) => b.id === q.barber)?.name
              : q.time || 'Sin cita'}
          </small>
        </div>
        {q.started ? (
          <>
            <select
              aria-label="Método de pago"
              value={q.method || payments[0]}
              onChange={(e) => update(q, { method: e.target.value })}
            >
              {payments.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
            <Tap className="btn" onClick={() => charge({ ...q, method: q.method || payments[0] })}>
              <Check size={16} /> Finalizar y cobrar
            </Tap>
          </>
        ) : (
          <>
            <select
              aria-label="Asignar barbero"
              value={q.barber}
              onChange={(e) => update(q, { barber: e.target.value })}
            >
              {!q.barber && <option value="">Por asignar</option>}
              {barbers
                .filter((b) => b.shop === q.shop)
                .map((b) => (
                  <option
                    key={b.id}
                    value={b.id}
                    disabled={
                      !!q.time &&
                      [...data.queue, ...data.sales].some(
                        (x) =>
                          x.id !== q.id &&
                          x.date === q.date &&
                          x.time === q.time &&
                          (x.barberId ?? x.barber) === b.id &&
                          !x.voided,
                      )
                    }
                  >
                    {b.name}
                  </option>
                ))}
            </select>
            <Tap
              className="outline"
              disabled={!future && (occupied || !q.barber)}
              onClick={() => update(q, future ? { date: day(), time: null } : { started: Date.now() })}
            >
              <Armchair size={17} />
              {future ? 'Pasar a hoy' : occupied ? 'Silla ocupada' : 'Pasar a silla'}
            </Tap>
          </>
        )}
      </article>
    );
  }
  return (
    <>
      {(!barbers.some((b) => shop === -1 || b.shop === shop) || !data.services.length) && (
        <p>Registra un barbero y un servicio en Configuración para comenzar a atender.</p>
      )}
      <section className="panel stack">
        <div className="row spread">
          <h2>Cola y turnos</h2>
          <Tap className="btn" onClick={() => setAdding(true)}>
            <Plus size={18} /> Añadir cliente
          </Tap>
        </div>
        <div className="options">
          <Tap aria-pressed={!history} onClick={() => setHistory(false)}>
            Activos · {today.length}
          </Tap>
          <Tap aria-pressed={history} onClick={() => setHistory(true)}>
            Finalizados · {sales.filter((s) => s.started).length}
          </Tap>
        </div>
        {history ? (
          <History sales={sales.filter((s) => s.started)} show={show} />
        ) : (
          <div>
            {today.filter((q) => !q.started).map(row)}
            {today.filter((q) => q.started).map(row)}
            {!today.length && <p>Sin clientes en cola.</p>}
          </div>
        )}
      </section>
      {!!upcoming.length && (
        <section className="panel stack">
          <h2>Próximas citas</h2>
          {upcoming.map(row)}
        </section>
      )}
      {adding && (
        <WalkIn
          {...{ shop, data }}
          close={() => setAdding(false)}
          add={(q) => {
            if (!save({ ...data, queue: [...data.queue, q] })) return;
            setAdding(false);
            setHistory(false);
          }}
        />
      )}
    </>
  );
}
