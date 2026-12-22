import { Tap } from './Motion';
import { Transition } from './Motion';
import { useState } from 'react';
import { ArrowRight, ArrowLeft, MapPin, Scissors, Check, X, MessageCircle } from 'lucide-react';
import { day, dateText, slotsFor, money, sum, unavailable, whatsapp } from './services/store';
import { Phone } from './UI';

export default function Booking({
  data,
  save,
  shop,
  choose,
  step,
  go,
  selected,
  setService,
  extras,
  toggle,
  clear,
}) {
  const { shops, services } = data;
  const branch = shops.find((s) => s.id === shop);
  const team = data.barbers.filter((b) => b.shop === shop);

  const slots = slotsFor(branch);
  const service = services.find((s) => s.id === selected) || services[0];
  const [index, setIndex] = useState(0);
  const [date, setDate] = useState(() =>
    slots.every((t) => unavailable(data, team[0]?.id, day(), t, shop)) ? day(1) : day(),
  );
  const [time, setTime] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [done, setDone] = useState(null);
  const employee = team[index] || team[0];
  const barber = employee?.id;
  const items = [service, ...extras];
  const ready = slots.includes(time) && !unavailable(data, barber, date, time, shop);
  async function confirm(e) {
    e.preventDefault();
    if (!ready || !name.trim()) return;
    const booking = {
      action: 'book',
      shop,
      barber,
      items: items.map((x) => x.id),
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
      'Sede: ' + branch.name,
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
        {['Sede', 'Servicio', 'Horario'].map((title, i) => (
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
        {step === 0 && (
          <>
            <h3>Elige tu sede</h3>
            {selected && service && (
              <small className="gold">
                {service.name} · {money(service.price)} · {service.minutes} min
              </small>
            )}
            {shops.map((s) => (
              <Tap
                key={s.name}
                className="choice"
                onClick={() => {
                  setTime('');
                  setIndex(0);
                  setDate(
                    slotsFor(s).every((t) =>
                      unavailable(
                        data,
                        data.barbers.find((b) => b.shop === s.id)?.id ?? '',
                        day(),
                        t,
                        s.id,
                      ),
                    )
                      ? day(1)
                      : day(),
                  );
                  choose(s.id);
                }}
              >
                <MapPin />
                <span>
                  {s.name}
                  <small>{s.address}</small>
                </span>
                <ArrowRight />
              </Tap>
            ))}
          </>
        )}
        {step > 0 && (!employee || !service) && (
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
        {step === 1 && service && (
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
            <h3>Tu barbero</h3>
            <div className="options">
              {team.map((b, i) => (
                <Tap
                  key={b.id}
                  aria-pressed={index === i}
                  onClick={() => {
                    setIndex(i);
                    setTime('');
                  }}
                >
                  {b.name}
                </Tap>
              ))}
            </div>
            <Tap className="btn" disabled={!employee} onClick={() => go(2)}>
              Elegir horario <ArrowRight />
            </Tap>
          </>
        )}
        {step === 2 && employee && service && (
          <form className="stack" onSubmit={confirm}>
            <h3>¿Cuándo vienes?</h3>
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
            <Tap className="btn" disabled={!ready || !name.trim()}>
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
