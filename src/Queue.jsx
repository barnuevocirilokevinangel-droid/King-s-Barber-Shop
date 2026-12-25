import { Tap } from './Motion';
import { useState } from 'react';
import { Plus, Armchair, Check } from 'lucide-react';
import { day, dateText, money, sum, payments, slotsFor, unavailable } from './services/store';
import { Modal, Phone } from './UI';
import { History } from './Register';

function WalkIn({ shop, close, add, data }) {
  const { shops, services, barbers } = data;
  const [name, edit] = useState('');
  const [phone, setPhone] = useState('');
  const [barber, pickBarber] = useState(barbers[0]?.id || '');
  const [date, pickDate] = useState(day);
  const [time, pickTime] = useState('');
  const taken = (h) => unavailable(data, barber, date, h, shop);
  return (
    <Modal title="Nuevo cliente" close={close}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          add({
            action: 'book',
            shop,
            name: name.trim(),
            phone,
            time: form.get('time') || null,
            date: form.get('time') ? form.get('date') : day(),
            barber: form.get('barber'),
            items: [form.get('service')],
          });
        }}
      >
        <label>
          Nombre
          <input
            required
            maxLength={60}
            name="name"
            value={name}
            onChange={(e) => edit(e.target.value)}
            placeholder="Nombre del cliente"
          />
        </label>
        <label>
          WhatsApp (+51) · Opcional
          <Phone value={phone} change={setPhone} />
        </label>
        <label>
          Servicio
          <select required name="service">
            {services.map((s) => (
              <option key={s.name} value={s.id}>
                {s.name} · {money(s.price)}
              </option>
            ))}
          </select>
        </label>
        <div className="pair">
          <label>
            Barbero
            <select required name="barber" value={barber} onChange={(e) => pickBarber(e.target.value)}>
              {barbers.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Horario
            <select name="time" value={time} onChange={(e) => pickTime(e.target.value)}>
              <option value="">Presencial</option>
              {slotsFor(shops[0]).map((h) => (
                <option key={h} disabled={taken(h)}>{h}</option>
              ))}
            </select>
          </label>
        </div>
        <label>
          Fecha de reserva · Presencial siempre es hoy
          <input name="date" type="date" min={day()} value={date} onChange={(e) => pickDate(e.target.value)} required />
        </label>
        <Tap className="btn" disabled={!name.trim() || !barber || !!(time && taken(time))}>
          Añadir a la cola
        </Tap>
      </form>
    </Modal>
  );
}

export default function Queue({ queue, data, save, shop, charge, sales, show }) {
  const { barbers } = data;
  const [adding, setAdding] = useState(false);
  const [history, setHistory] = useState(false);
  const busy = (b) => queue.some((t) => t.barber === b && t.started);
  const [methods, setMethods] = useState({});
  const update = (q, step, fields = {}) => save({ action: 'queue', id: q.id, step, ...fields });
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
            {q.source}
            {q.phone && ' · ' + q.phone}
          </small>
          <small>
            Creado por {q.creadoPor} · {q.fechaHoraCreacion}
          </small>
          <div className="row">
            {!q.confirmed && (
              <Tap className="textlink" onClick={() => update(q, 'confirm')}>
                Confirmar reserva
              </Tap>
            )}
            {data.actor.role === 'Dueño' && (
              <Tap
                className="textlink"
                onClick={() => {
                  const reason = prompt('Motivo obligatorio para cancelar la reserva de ' + q.name);
                  if (reason?.trim()) save({ action: 'cancel', id: q.id, reason });
                }}
              >
                Cancelar
              </Tap>
            )}
          </div>
          {q.items
              .filter((item) => !item.minutes && (!q.started ||
                !data.products.find((p) => p.id === item.id)?.stock))
              .map((item) => (
                <Tap
                  className="textlink"
                  key={item.id}
                  onClick={() => update(q, 'removeProduct', { product: item.id })}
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
              value={methods[q.id] || payments[0]}
              onChange={(e) => setMethods({ ...methods, [q.id]: e.target.value })}
            >
              {payments.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
            <Tap className="btn" onClick={() => charge({ ...q, method: methods[q.id] || payments[0] })}>
              <Check size={16} /> Finalizar y cobrar
            </Tap>
          </>
        ) : (
          <>
            <select
              aria-label="Asignar barbero"
              value={q.barber}
              onChange={(e) => update(q, 'assign', { barber: e.target.value })}
            >
              {!q.barber && <option value="">Por asignar</option>}
              {barbers.map((b) => (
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
              disabled={future || occupied || !q.barber}
              onClick={() => update(q, 'chair')}
            >
              <Armchair size={17} />
              {future ? 'Programada' : occupied ? 'Silla ocupada' : 'Pasar a silla'}
            </Tap>
          </>
        )}
      </article>
    );
  }
  return (
    <>
      {(!barbers.length || !data.services.length) && (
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
          add={async (q) => {
            if (!(await save(q))) return;
            setAdding(false);
            setHistory(false);
          }}
        />
      )}
    </>
  );
}
