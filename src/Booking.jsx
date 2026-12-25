import { Tap, Transition } from './Motion';
import { useState } from 'react';
import { ArrowRight, ArrowLeft, Scissors, Check, X, MessageCircle } from 'lucide-react';
import {
  day,
  locationLabel,
  dateText,
  slotsFor,
  money,
  sum,
  unavailable,
  whatsapp,
} from './services/store';
import { Phone } from './UI';

export default function Booking({ data, save, step, go, selected, setService, extras, toggle, clear }) {
  const { shops, services } = data;
  const [branch] = shops;
  const shop = branch.id;
  const team = data.barbers.filter((b) => b.shop === shop);

  const slots = slotsFor(branch);
  const service = services.find((s) => s.id === selected) || (step === 0 ? services[0] : null);
  const [employeeId, setEmployee] = useState(null);
  const [date, setDate] = useState(() =>
    slots.every((t) => unavailable(data, team[0]?.id, day(), t, shop)) ? day(1) : day(),
  );
  const [time, setTime] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [done, setDone] = useState(/** @type {{message:string, link:string, offline?:boolean} | null} */ (null));
  const employee = team.find((b) => b.id === employeeId) || (step < 2 ? team[0] : null);
  const barber = employee?.id;
  const items = [service, ...extras];
  const ready = service && barber && slots.includes(time) && !unavailable(data, barber, date, time, shop)
    && name.trim() && /^9\d{8}$/.test(phone);
  async function confirm(e) {
    e.preventDefault();
    if (!ready || unavailable(data, barber, date, time, shop)) return;
    const booking = {
      action: 'book',
      shop,
      barber,
      items: items.map((x) => x.id),
      total: sum(items),
      date,
      time,
      name: name.trim(),
      phone,
    };
    const popup = window.open('about:blank', '_blank');
    if (popup) popup.opener = null;
    const response = data.offline ? {} : await save(booking);
    if (!response) {
      popup?.close();
      return;
    }
    const message = [
      'Hola, King’s. Quiero confirmar mi reserva.',
      'Sede: ' + locationLabel,
      ...(branch.reference ? ['Referencia: ' + branch.reference] : []),
      'Servicio: ' + items.map((x) => x.name).join(' + '),
      'Barbero: ' + employee.name,
      'Fecha: ' + date,
      'Hora: ' + time,
      'Cliente: ' + booking.name,
      'WhatsApp: +51' + phone,
      'Total: ' + money(sum(items)),
      ...(response.id ? ['Reserva: ' + response.id] : []),
    ].join('\n');
    const link = whatsapp(branch.phone, message);
    setDone({ message, link, offline: data.offline });
    clear();
    go(3);
    if (popup) popup.location.replace(link);
  }
  if (step === 3 && done)
    return (
      <div className="panel stack">
        <Check className="gold" size={38} />
        <h3>
          {done.offline
            ? 'Envía tu solicitud por WhatsApp'
            : 'Reserva registrada · Pendiente de confirmación'}
        </h3>
        <p style={{ whiteSpace: 'pre-line' }}>{done.message}</p>
        <a className="btn" href={done.link} target="_blank" rel="noreferrer">
          <MessageCircle /> Abrir WhatsApp
        </a>
        <Tap
          className="outline"
          onClick={() => {
            setName('');
            setPhone('');
            setTime('');
            go(0);
          }}
        >
          Nueva reserva
        </Tap>
      </div>
    );
  return (
    <div className="panel stack">
      {data.offline && (
        <small className="gold">
          Elige tu horario preferido y envía la solicitud por WhatsApp. El local confirmará la
          disponibilidad.
        </small>
      )}
      <div className="steps">
        {['Servicio', 'Barbero', 'Fecha y horario'].map((title, i) => (
          <Tap
            key={title}
            disabled={i > step}
            aria-current={step === i ? 'step' : undefined}
            onClick={() => go(i)}
          >
            <span>{i < step ? <Check size={15} /> : i + 1}</span>
            {title}
          </Tap>
        ))}
      </div>
      <Transition page={step}>
        {(!employee || !service) && (
          <>
            <p>Consulta los horarios de {branch.name} directamente con la sede.</p>
            {branch.phone && (
              <a
                className="btn"
                href={whatsapp(branch.phone, 'Hola, quiero reservar en ' + branch.name)}
              >
                Consultar por WhatsApp
              </a>
            )}
          </>
        )}
        {step === 0 && service && employee && (
          <>
            <h3>Elige tu servicio</h3>
            {services.map((s) => (
              <Tap
                key={s.name}
                className="choice"
                aria-pressed={s === service}
                onClick={() => setService(s.id)}
              >
                <Scissors />
                <span>
                  {s.name}
                  <small>
                    {s.detail && s.detail + ' · '}
                    {s.minutes} min
                  </small>
                </span>
                <b>{money(s.price)}</b>
              </Tap>
            ))}
            <Tap className="btn" onClick={() => {
              setService(service.id);
              go(1);
            }}>
              Elegir barbero <ArrowRight size={17} />
            </Tap>
          </>
        )}
        {step === 1 && service && employee && (
          <>
            <h3>Elige tu barbero</h3>
            <small className="gold">
              {service.name} · {money(service.price)} · {service.minutes} min
            </small>
            <div className="options team-options">
              {team.map((b) => (
                <Tap
                  key={b.id}
                  aria-pressed={barber === b.id}
                  onClick={() => {
                    setEmployee(b.id);
                    setDate(
                      slots.every((t) => unavailable(data, b.id, day(), t, shop)) ? day(1) : day(),
                    );
                    setTime('');
                  }}
                >
                  {b.name}
                </Tap>
              ))}
            </div>
            <Tap className="btn" disabled={!employee} onClick={() => {
              setEmployee(barber);
              go(2);
            }}>
              Elegir horario <ArrowRight />
            </Tap>
          </>
        )}
        {step === 2 && employee && service && (
          <form className="stack" onSubmit={confirm}>
            <h3>Fecha y horario</h3>
            <small>
              {branch.name} · {service.name} · Barbero: {employee.name}
            </small>
            <div className="options">
              {[0, 1, 2].map((i) => (
                <Tap
                  type="button"
                  key={i}
                  aria-pressed={date === day(i)}
                  onClick={() => {
                    setDate(day(i));
                    setTime('');
                  }}
                >
                  {['Hoy', 'Mañana', dateText(day(2))][i]}
                </Tap>
              ))}
            </div>
            <div className="slots">
              {slots.map((t) => (
                <Tap
                  type="button"
                  key={t}
                  aria-pressed={time === t}
                  disabled={unavailable(data, barber, date, t, shop)}
                  onClick={() => setTime(t)}
                >
                  {t}
                </Tap>
              ))}
            </div>
            {slots.every((t) => unavailable(data, barber, date, t, shop)) && (
              <small>Sin horarios libres. Elige otra fecha o barbero.</small>
            )}
            <div className="pair">
              <label>
                Tu nombre
                <input
                  required
                  maxLength={60}
                  value={name}
                  placeholder="Nombre y apellido"
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <label>
                WhatsApp (+51)
                <Phone required value={phone} change={setPhone} />
              </label>
            </div>
            <div className="row spread">
              <strong>Total de la reserva</strong>
              <b className="gold">{money(sum(items))}</b>
            </div>
            <Tap className="btn" disabled={!ready}>
              <MessageCircle /> {data.offline ? 'Solicitar por WhatsApp' : 'Confirmar y abrir WhatsApp'}
            </Tap>
          </form>
        )}
      </Transition>
      {extras.map((x) => (
        <Tap key={x.name} className="row spread" onClick={() => toggle(x)}>
          + {x.name} · {money(x.price)} <X size={16} />
        </Tap>
      ))}
      {step > 0 && (
        <Tap className="textlink" onClick={() => go(step - 1)}>
          <ArrowLeft size={16} /> Volver
        </Tap>
      )}
    </div>
  );
}
