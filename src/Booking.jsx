import { useState } from 'react';
import { ArrowRight, ArrowLeft, MapPin, Scissors, Check, X, MessageCircle } from 'lucide-react';
import { day, dateText, slots, money, sum, unavailable, uid, whatsapp } from './services/store';
import { Phone } from './UI';

export default function Booking({ data, save, shop, choose, step, go, extras, toggle, clear }) {
  const { shops, services } = data;
  const branch = shops.find((s) => s.id === shop);
  const team = data.barbers.filter((b) => b.shop === shop);
  if (!team.length) team.push({ id: '', name: 'Por asignar' });
  const [selected, setService] = useState(null);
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
  const ready = time && !unavailable(data, barber, date, time, shop);
  function confirm(e) {
    e.preventDefault();
    if (!ready || !name.trim()) return;
    const booking = {
      id: uid(),
      source: 'Web',
      shop,
      barber,
      items,
      date,
      time,
      name: name.trim(),
      phone,
    };
    if (!save({ ...data, queue: [...data.queue, booking] })) return;
    const message =
      "¡Hola, King's! Soy " +
      booking.name +
      ' (' +
      phone +
      '). Quisiera confirmar mi cita en ' +
      branch.name +
      ' · ' +
      branch.address +
      ' para el ' +
      dateText(date) +
      ' a las ' +
      time +
      ' · Barbero: ' +
      employee.name +
      '. Pedido: ' +
      items.map((x) => x.name).join(' + ') +
      '. Total: ' +
      money(sum(items)) +
      '.';
    const link = whatsapp(branch.phone, message);
    setDone({ message, link });
    clear();
    go(3);
    window.open(link, '_blank', 'noopener,noreferrer');
  }
  if (step === 3 && done)
    return (
      <div className="panel stack">
        <Check className="gold" size={38} />
        <h3>Solicitud registrada en este dispositivo</h3>
        <p>{done.message}</p>
        <a className="btn" href={done.link} target="_blank" rel="noreferrer">
          <MessageCircle /> Abrir WhatsApp
        </a>
        <button
          className="outline"
          onClick={() => {
            setName('');
            setPhone('');
            setTime('');
            go(0);
          }}
        >
          Nueva reserva
        </button>
      </div>
    );
  return (
    <div className="panel stack">
      <div className="steps">
        {['Sede', 'Servicio', 'Horario'].map((title, i) => (
          <button
            key={title}
            disabled={i > step}
            aria-current={step === i ? 'step' : undefined}
            onClick={() => go(i)}
          >
            <span>{i < step ? <Check size={15} /> : i + 1}</span>
            {title}
          </button>
        ))}
      </div>
      {step === 0 && (
        <>
          <h3>Elige tu sede</h3>
          {shops.map((s) => (
            <button
              key={s.name}
              className="choice"
              onClick={() => {
                setTime('');
                setIndex(0);
                choose(s.id);
              }}
            >
              <MapPin />
              <span>
                {s.name}
                <small>{s.address}</small>
              </span>
              <ArrowRight />
            </button>
          ))}
        </>
      )}
      {step > 0 && (!employee || !service) && (
        <>
          <p>Consulta los horarios de {branch.name} directamente con la sede.</p>
          {branch.phone && (
            <a className="btn" href={whatsapp(branch.phone, 'Hola, quiero reservar en ' + branch.name)}>
              Consultar por WhatsApp
            </a>
          )}
        </>
      )}
      {step === 1 && service && (
        <>
          <h3>Elige tu servicio</h3>
          {services.map((s) => (
            <button
              key={s.name}
              className="choice"
              aria-pressed={s === service}
              onClick={() => setService(s.id)}
            >
              <Scissors />
              <span>
                {s.name}
                <small>
                  {s.detail} · {s.minutes} min
                </small>
              </span>
              <b>{money(s.price)}</b>
            </button>
          ))}
          <h3>Tu barbero</h3>
          <div className="options">
            {team.map((b, i) => (
              <button
                key={b.id}
                aria-pressed={index === i}
                onClick={() => {
                  setIndex(i);
                  setTime('');
                }}
              >
                {b.name}
              </button>
            ))}
          </div>
          <button className="btn" disabled={!employee} onClick={() => go(2)}>
            Elegir horario <ArrowRight />
          </button>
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
              <button
                type="button"
                key={i}
                aria-pressed={date === day(i)}
                onClick={() => {
                  setDate(day(i));
                  setTime('');
                }}
              >
                {['Hoy', 'Mañana', dateText(day(2))][i]}
              </button>
            ))}
          </div>
          <div className="slots">
            {slots.map((t) => (
              <button
                type="button"
                key={t}
                aria-pressed={time === t}
                disabled={unavailable(data, barber, date, t, shop)}
                onClick={() => setTime(t)}
              >
                {t}
              </button>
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
          <button className="btn" disabled={!ready || !name.trim()}>
            <MessageCircle /> Confirmar y abrir WhatsApp
          </button>
        </form>
      )}
      {extras.map((x) => (
        <button key={x.name} className="row spread" onClick={() => toggle(x)}>
          + {x.name} · {money(x.price)} <X size={16} />
        </button>
      ))}
      {step > 0 && (
        <button className="textlink" onClick={() => go(step - 1)}>
          <ArrowLeft size={16} /> Volver
        </button>
      )}
    </div>
  );
}
