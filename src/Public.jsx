import { Tap } from './Motion';
import { useState, useEffect } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  MapPin,
  CalendarDays,
  Check,
  Plus,
  Menu,
  X,
  LockKeyhole,
  Crown,
  Scissors,
  ShieldCheck,
  Sparkles,
  Clock3,
  MapPinned,
  MessageCircle,
  ArrowUpRight,
} from 'lucide-react';
import { money, sum, schedule, whatsapp } from './services/store';
import { Reveal, Card, sequence, appear } from './Motion';
import Booking from './Booking';

const links = ['Inicio', 'Servicios', 'Historia', 'Sedes', 'Reservas'];

function maps(s) {
  return (
    'https://www.google.com/maps/search/?api=1&query=' +
    encodeURIComponent("King's Barber Shop, " + s.address + ', ' + s.name + ', Áncash, Perú')
  );
}
function Navbar() {
  const [menu, setMenu] = useState(false);
  const [active, setActive] = useState('Inicio');
  const [scrolled, setScrolled] = useState(false);
  const reduce = useReducedMotion();
  useEffect(() => {
    const sections = links.map((label) => document.getElementById(label.toLowerCase()));
    let frame = 0;
    const track = () => {
      frame = 0;
      setScrolled(window.scrollY > 16);
      const index = sections.findLastIndex(
        (el) => el && el.getBoundingClientRect().top < innerHeight * 0.35,
      );
      setActive(links[Math.max(0, index)]);
    };
    track();
    const scheduleUpdate = () => {
      if (!frame) frame = requestAnimationFrame(track);
    };
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', scheduleUpdate);
    };
  }, []);
  return (
    <header className={scrolled ? 'glass' : ''}>
      <div className="wrap row spread">
        <a href="#inicio" onClick={() => setMenu(false)}>
          <img className="logo" src="/logo.png" alt="King’s Barber Shop" />
        </a>
        <nav className={menu ? 'open' : ''} onClick={() => setMenu(false)}>
          {links.map((label) => (
            <a
              aria-current={label === active ? 'location' : undefined}
              key={label}
              href={'#' + label.toLowerCase()}
            >
              {label}
            </a>
          ))}
        </nav>
        <motion.a
          whileTap={reduce ? undefined : { scale: 0.98 }}
          href="#reservas"
          className="btn"
          onClick={() => setMenu(false)}
        >
          <CalendarDays size={18} /> Reservar cita
        </motion.a>
        <Tap className="icon menu" aria-label="Menú" aria-expanded={menu} onClick={() => setMenu(!menu)}>
          {menu ? <X /> : <Menu />}
        </Tap>
      </div>
    </header>
  );
}
export default function Public({ data, save }) {
  const { shops, services, story } = data;
  const products = data.products.filter((p) => p.stock > 0);
  const reduce = useReducedMotion();
  const tap = reduce ? undefined : { scale: 0.98 };
  const [step, setStep] = useState(0);
  const [serviceId, setService] = useState(null);
  const [selected, setShop] = useState(null);
  const shop = shops.find((s) => s.id === selected)?.id ?? shops[0].id;
  const [ids, setExtras] = useState([]);
  const extras = products.filter((x) => ids.includes(x.id));
  const toggle = (x) => setExtras(ids.includes(x.id) ? ids.filter((id) => id !== x.id) : [...ids, x.id]);
  function go(n) {
    setStep(n);
    requestAnimationFrame(() =>
      document.getElementById('reservas').scrollIntoView({ behavior: reduce ? 'instant' : 'smooth' }),
    );
  }
  function choose(i) {
    setShop(i);
    go(1);
  }
  const pillars = [
    [Scissors, 'Barberos especialistas'],
    [Sparkles, 'Masaje y mascarilla incluidos'],
    [ShieldCheck, 'Higiene y esterilización'],
    [MapPinned, shops.length + (shops.length === 1 ? ' sede' : ' sedes') + ' en Chimbote'],
  ];
  return (
    <div className="public" id="inicio">
      <Navbar />
      <main>
        <section className="hero">
          <img className="hero-photo" src="/hero-barber.jpg" fetchPriority="high" alt="" />
          <div className="wrap stage">
            <motion.div
              className="copy"
              variants={sequence}
              initial={reduce ? false : 'hidden'}
              animate="visible"
            >
              <motion.div variants={appear} className="eyebrow">
                Barbería premium · Chimbote
              </motion.div>
              <motion.h1 variants={appear}>
                El estilo
                <br />
                <em>que manda.</em>
              </motion.h1>
              <motion.p variants={appear}>
                {services.length > 0 && (
                  <>
                    Cortes desde <strong>{money(Math.min(...services.map((x) => x.price)))}</strong>{' '}
                    <span>·</span>{' '}
                  </>
                )}{' '}
                Masaje y mascarilla incluidos
              </motion.p>
              <motion.a variants={appear} whileTap={tap} href="#reservas" className="btn heroBtn">
                Separar mi silla <ArrowRight size={21} />
              </motion.a>
              <motion.a variants={appear} className="rating" href="#sedes">
                <MapPin size={17} /> {shops.map((s) => s.name).join(' · ')}
              </motion.a>
            </motion.div>
          </div>
        </section>

        <Reveal className="pillars" aria-label="Nuestra experiencia">
          <motion.div className="wrap" variants={sequence}>
            {pillars.map(([Icon, label]) => (
              <motion.div key={label} variants={appear}>
                <Icon size={28} strokeWidth={1.4} />
                <span>{label}</span>
              </motion.div>
            ))}
          </motion.div>
        </Reveal>
        <Reveal className="wrap block" id="servicios">
          <div className="eyebrow">Carta de barbería</div>
          <h2>
            Nuestros <em>servicios</em>
          </h2>
          <motion.div className="service-grid" variants={sequence}>
            {services.map((s) => (
              <Card key={s.id} className="panel service">
                <span className="service-mark">
                  <Scissors size={27} strokeWidth={1.5} />
                </span>
                <div>
                  <h3>{s.name}</h3>
                  <small>{s.detail}</small>
                </div>
                <div className="cost">
                  <strong>{money(s.price)}</strong>
                  <small>
                    <Clock3 size={15} /> {s.minutes} min
                  </small>
                </div>
                <Tap
                  className="outline"
                  onClick={() => {
                    setService(s.id);
                    go(0);
                  }}
                >
                  Reservar este servicio <ArrowRight size={17} />
                </Tap>
              </Card>
            ))}
            {!services.length && <p>Consulta los servicios disponibles en tu sede.</p>}
          </motion.div>
        </Reveal>
        <Reveal id="historia" className="wrap block story">
          <div>
            <div className="eyebrow">Chimbote · Desde 2018</div>
            <h2>
              Nuestra <em>historia</em>
            </h2>
            <p>{story}</p>
          </div>
          <figure>
            <img src="/silla.png" loading="lazy" alt="Detalle del corte y acabado en barbería" />
            <figcaption>
              <Crown size={19} /> King’s Barber Shop
            </figcaption>
          </figure>
        </Reveal>
        <Reveal id="sedes" className="wrap block">
          <div className="eyebrow">Dónde encontrarnos</div>
          <h2>
            Nuestras <em>sedes</em>
          </h2>
          <motion.div className="locations" variants={sequence}>
            {shops.map((s) => (
              <Card key={s.id}>
                <div className="row">
                  <MapPin className="gold" size={26} />
                  <h3>{s.name}</h3>
                </div>
                <div>
                  {s.address}
                  <small>{s.reference}</small>
                </div>
                <div className="row opening">
                  <Clock3 size={17} />
                  {schedule(s)}
                </div>
                <div className="location-links">
                  <motion.a
                    whileTap={tap}
                    className="outline"
                    target="_blank"
                    rel="noreferrer"
                    href={maps(s)}
                  >
                    Google Maps <ArrowUpRight size={16} />
                  </motion.a>
                  {s.phone ? (
                    <motion.a
                      whileTap={tap}
                      className="btn"
                      target="_blank"
                      rel="noreferrer"
                      href={whatsapp(s.phone, 'Hola, quiero reservar en ' + s.name)}
                    >
                      <MessageCircle size={17} />
                      WhatsApp
                    </motion.a>
                  ) : (
                    <Tap className="btn" onClick={() => choose(s.id)}>
                      Reservar aquí
                    </Tap>
                  )}
                </div>
              </Card>
            ))}
          </motion.div>
        </Reveal>
        <Reveal className="wrap block booking" id="reservas">
          <div>
            <div className="eyebrow">Reserva online</div>
            <h2>
              Separa tu <em>silla</em>
            </h2>
            <p>
              Elige dónde, con quién y a qué hora.{' '}
              {data.offline
                ? 'Solicita tu cita por WhatsApp.'
                : 'Registra tu cita y comparte los detalles por WhatsApp.'}
            </p>
            <small>Confirma la disponibilidad con tu sede por WhatsApp.</small>
          </div>
          <Booking
            {...{ data, save, shop, choose, step, go, selected: serviceId, setService, extras, toggle }}
            clear={() => setExtras([])}
          />
        </Reveal>

        {products.length > 0 && (
          <Reveal className="wrap block" id="tienda">
            <div className="eyebrow">Productos King’s</div>
            <h2>
              Cuida tu <em>estilo</em>
            </h2>
            <motion.div className="grid3" variants={sequence}>
              {products.map((x) => (
                <Card key={x.id}>
                  <div className="row spread">
                    <h3>{x.name}</h3>
                    <b className="gold">{money(x.price)}</b>
                  </div>
                  <small>{x.detail}</small>
                  <Tap
                    className="outline"
                    aria-pressed={extras.includes(x)}
                    onClick={() => {
                      toggle(x);
                      if (step === 3) setStep(0);
                    }}
                  >
                    {extras.includes(x) ? (
                      <>
                        <Check />
                        Añadido · Quitar
                      </>
                    ) : (
                      <>
                        <Plus />
                        Añadir a mi cita
                      </>
                    )}
                  </Tap>
                </Card>
              ))}
            </motion.div>
            {!!extras.length && (
              <a href="#reservas" className="btn checkout">
                Ir a mi reserva · +{money(sum(extras))}
                <ArrowRight />
              </a>
            )}
          </Reveal>
        )}
      </main>
      <footer>
        <div className="wrap foot">
          <div>
            <img className="logo" src="/logo.png" alt="King’s Barber Shop" />
            <p>Barbería en Chimbote. Cortes a medida, atención personal y cuidado en cada detalle.</p>
          </div>
          <div>
            <strong>Explora</strong>
            {links.map((label) => (
              <a key={label} href={'#' + label.toLowerCase()}>
                {label}
              </a>
            ))}
          </div>
          {shops.map((s) => (
            <div key={s.id}>
              <strong>{s.name}</strong>
              <a href={maps(s)} target="_blank" rel="noreferrer">
                {s.address}
                <br />
                {s.reference}
              </a>
              <span>{schedule(s)}</span>
              {s.phone && (
                <a
                  target="_blank"
                  rel="noreferrer"
                  href={whatsapp(s.phone, 'Hola, quiero reservar en ' + s.name)}
                >
                  WhatsApp · +51 {s.phone}
                </a>
              )}
            </div>
          ))}
        </div>
        <div className="wrap row spread copyright">
          <span>© King’s Barber Shop · Chimbote</span>
          <a className="textlink" href="/admin">
            <LockKeyhole size={15} /> Gestión
          </a>
        </div>
      </footer>
    </div>
  );
}
