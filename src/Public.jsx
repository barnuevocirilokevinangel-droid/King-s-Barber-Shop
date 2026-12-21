import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowUpRight,
  ArrowRight,
  MapPin,
  CalendarDays,
  Check,
  Plus,
  Menu,
  X,
  LockKeyhole,
  Crown,
} from 'lucide-react';
import { money, sum } from './services/store';
import Booking from './Booking';
export default function Public({ data, save }) {
  const [menu, setMenu] = useState(false);
  const [step, setStep] = useState(0);
  const { shops, services, products } = data;
  const [selected, setShop] = useState(null);
  const shop = shops.find((x) => x.id === selected)?.id ?? shops[0].id;
  const [ids, setExtras] = useState([]);
  const extras = products.filter((x) => ids.includes(x.id));
  const toggle = (x) => setExtras(ids.includes(x.id) ? ids.filter((id) => id !== x.id) : [...ids, x.id]);
  function go(n) {
    setStep(n);
    requestAnimationFrame(() => document.querySelector('#reserva').scrollIntoView());
  }
  function choose(i) {
    setShop(i);
    go(1);
  }
  return (
    <div className="public" id="inicio">
      <header>
        <div className="wrap row spread">
          <a href="#inicio">
            <img className="logo" src="/logo.png" alt="King’s Barber Shop" />
          </a>
          <nav className={menu ? 'open' : ''} onClick={() => setMenu(false)}>
            <a href="#inicio">Inicio</a>
            <a href="#sedes">Sedes</a>
            <a href="#reserva">Reservas</a>
            {products.length > 0 && <a href="#tienda">Productos</a>}{' '}
          </nav>
          <a href="#reserva" className="btn" onClick={() => setMenu(false)}>
            <CalendarDays size={18} /> Reservar cita
          </a>
          <button
            className="icon menu"
            aria-label="Menú"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      <main>
        <section className="hero">
          <img className="hero-photo" src="/hero-barber.jpg" fetchPriority="high" alt="" />
          <div className="wrap stage">
            <motion.div
              className="copy"
              initial={{ y: 15 }}
              animate={{ y: 0 }}
              transition={{ duration: 0.65 }}
            >
              <div className="eyebrow">Barbería premium · Chimbote</div>
              <h1>
                El estilo
                <br />
                <em>que manda.</em>
              </h1>
              <p>
                {services.length > 0 && (
                  <>
                    Cortes desde <strong>{money(Math.min(...services.map((x) => x.price)))}</strong>{' '}
                    <span>·</span>{' '}
                  </>
                )}{' '}
                Masaje y mascarilla incluidos
              </p>
              <a href="#reserva" className="btn heroBtn">
                Separar mi silla <ArrowRight size={21} />
              </a>
              <a className="rating" href="#sedes">
                <MapPin size={17} /> {shops.map((s) => s.name).join(' · ')}
              </a>
            </motion.div>
          </div>
        </section>
        <section id="sedes">
          <div className="wrap branches">
            {shops.map((s) => (
              <button key={s.name} onClick={() => choose(s.id)}>
                <span className="pin">
                  <MapPin />
                </span>
                <span>
                  {s.name}
                  <small>
                    {s.address}
                    {s.reference ? ' · ' + s.reference : ''}
                  </small>
                </span>
                <ArrowUpRight />
              </button>
            ))}
          </div>
        </section>
        <section className="wrap block booking" id="reserva">
          <div>
            <div className="eyebrow">Reserva online</div>
            <h2>
              Separa tu <em>silla</em>
            </h2>
            <p>
              Elige dónde, con quién y a qué hora. Registra tu cita y comparte los detalles por WhatsApp.
            </p>
            <small>Confirma la disponibilidad con tu sede por WhatsApp.</small>
          </div>
          <Booking
            {...{ data, save, shop, choose, step, go, extras, toggle }}
            clear={() => setExtras([])}
          />
        </section>
        {products.length > 0 && (
          <section className="wrap block" id="tienda">
            <div className="eyebrow">Productos King’s</div>
            <h2>
              Cuida tu <em>estilo</em>
            </h2>
            <div className="grid3">
              {products.map((x, i) => (
                <article key={x.name} className="panel stack">
                  <div className="product">
                    <Crown size={64} className="gold" />
                  </div>
                  <div className="row spread">
                    <h3>{x.name}</h3>
                    <b className="gold">{money(x.price)}</b>
                  </div>
                  <small>{x.detail}</small>
                  <button
                    className="outline"
                    aria-pressed={extras.includes(x)}
                    onClick={() => {
                      toggle(x);
                      if (step === 3) setStep(0);
                    }}
                  >
                    {extras.includes(x) ? (
                      <>
                        <Check /> Añadido · Quitar
                      </>
                    ) : (
                      <>
                        <Plus /> Añadir a mi cita
                      </>
                    )}
                  </button>
                </article>
              ))}
            </div>
            {extras.length > 0 && (
              <a href="#reserva" className="btn checkout">
                Ir a mi reserva · +{money(sum(extras))}
                <ArrowRight />
              </a>
            )}
          </section>
        )}
      </main>
      <footer>
        <div className="wrap row spread">
          <span>© King’s Barber Shop · Chimbote</span>
          <a className="textlink" href="/admin">
            <LockKeyhole size={15} /> Gestión
          </a>
        </div>
      </footer>
    </div>
  );
}
