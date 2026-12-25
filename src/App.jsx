import { MotionConfig } from 'framer-motion';
import { useEffect, useState, useRef, lazy, Suspense } from 'react';
import { initial, day, hour, seedTeam } from './services/store';
import { api, listen, configured, loadShop } from './services/live';
import Public from './Public';
import { Tap } from './Motion';
const AdminDashboard = lazy(() => import('./AdminDashboard'));
const admin = /^\/admin\/?$/.test(location.pathname);
const url = admin ? 'shop' : 'shop?public=1';
/** @typedef {{user:string, role:'Dueño'|'Encargado'}} Actor */
/** @typedef {{revision:number, actor?: Actor, offline?:boolean}} Snapshot */
const message = (error) => error instanceof Error ? error.message : 'No se pudo completar la operación.';
const status = (error) => error instanceof Error && 'status' in error ? error.status : null;
function Login({ login }) {
  const [error, warn] = useState('');
  const [busy, set] = useState(false);
  return (
    <main className="login">
      <form
        className="panel stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const values = Object.fromEntries(new FormData(e.currentTarget));
          set(true);
          try {
            login((await api('auth', values)).actor);
          } catch (e) {
            warn(message(e));
          } finally {
            set(false);
          }
        }}
      >
        <img className="logo" src="/logo.png" alt="King’s Barber Shop" />
        <h1>Panel de gestión</h1>
        <label>
          Usuario
          <input name="user" autoComplete="username" required maxLength={100} />
        </label>
        <label>
          Contraseña
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
            maxLength={256}
          />
        </label>
        {error && <small role="alert">{error}</small>}
        <Tap className="btn" disabled={busy}>
          Ingresar al panel
        </Tap>
        <a href="/" className="textlink">
          Volver a la web
        </a>
      </form>
    </main>
  );
}
const fallback = { ...initial(), barbers: seedTeam(), offline: true };
const loading = <main className="login">Conectando con King’s…</main>;
export default function App() {
  const [actor, login] = useState(/** @type {Actor | null | undefined} */ (admin ? undefined : null));
  const [data, set] = useState(/** @type {Snapshot | null} */ (null));
  const [error, warn] = useState('');
  const today = day();
  const [, tick] = useState(hour);
  const busy = useRef(false);
  const refresh = useRef(/** @type {(() => Promise<void>) | null} */ (null));
  const [connection, signal] = useState('');
  useEffect(() => {
    let active = true;
    if (admin && configured)
      api('auth')
        .then((r) => { if (active) login(r.actor); })
        .catch((e) => {
          if (!active) return;
          warn(message(e));
          login(null);
        });
    const timer = setInterval(() => tick(hour()), 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    if (!configured || (admin && !actor)) return;
    let active = true,
      last = -1,
      request = 0,
      disconnected = false;
    /** @type {Snapshot | null} */
    let previous = null;
    function changedSession(current) {
      if (!admin || (current?.user === actor?.user && current?.role === actor?.role)) return false;
      set(null);
      login(current || null);
      return true;
    }
    async function load() {
      const seq = ++request;
      try {
        const next = await loadShop(url, previous);
        if (!active || seq !== request || next.revision < last) return;
        if (changedSession(next.actor)) return;
        previous = next;
        last = next.revision;
        set(next);
        warn('');
      } catch (e) {
        if (!active || seq !== request) return;
        if (status(e) === 401) {
          set(null);
          login(null);
        } else if (admin) {
          warn(message(e));
        } else {
          // Keep the single location and WhatsApp reachable during a service outage.
          set(previous ? { ...previous, offline: true } : fallback);
          if (import.meta.env.DEV) warn(message(e));
        }
      }
    }
    refresh.current = load;
    load();
    const stop = listen(
      (rev) => {
        if (rev > last) load();
      },
      () => {
        disconnected = true;
        signal('Sin sincronización en vivo. Revisa las reglas de Firestore y recarga la página.');
      },
    );
    const focus = () => {
      if (!document.hidden) {
        tick(hour());
        load();
      }
    };
    document.addEventListener('visibilitychange', focus);
    window.addEventListener('online', focus);
    const timer = setInterval(async () => {
      if (document.hidden) return;
      if (disconnected || !previous) return load();
      if (!admin) return;
      try {
        const current = (await api('auth')).actor;
        if (active) {
          changedSession(current);
          signal('');
        }
      } catch {
        if (active) signal('No se pudo verificar la sesión. Recarga la página.');
      }
    }, 60000);
    return () => {
      active = false;
      stop();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', focus);
      window.removeEventListener('online', focus);
    };
  }, [actor, today]);
  async function save(input) {
    if (busy.current || !data || !refresh.current) return;
    busy.current = true;
    warn('');
    try {
      const result = await api(url, { ...input, revision: data.revision });
      await refresh.current();
      return result;
    } catch (e) {
      if (status(e) === 401) {
        set(null);
        login(null);
      }
      if (status(e) === 409) await refresh.current();
      const dialog = document.querySelector('dialog[open]');
      if (dialog) window.alert(message(e));
      else warn(message(e));
    } finally {
      busy.current = false;
    }
  }
  async function logout() {
    try {
      await api('auth', { action: 'logout' });
      set(null);
      login(null);
      warn('');
    } catch (e) {
      warn(message(e));
    }
  }
  const missing =
    'Falta configurar Firebase. Revisa VITE_FIREBASE_PROJECT_ID, VITE_FIREBASE_APP_ID y VITE_FIREBASE_API_KEY.';
  if (!configured && admin)
    return (
      <main className="login">
        <div className="panel stack">
          <img className="logo" src="/logo.png" alt="King’s Barber Shop" />
          <h1>Panel de gestión</h1>
          <p>
            {import.meta.env.DEV
              ? missing
              : 'El acceso al panel está pendiente de la configuración de Firebase en Vercel.'}
          </p>
          <a className="textlink" href="/">
            Volver a la web
          </a>
        </div>
      </main>
    );
  const state = configured ? data : fallback;
  const View = admin ? AdminDashboard : Public;
  return (
    <MotionConfig reducedMotion="user">
      {(error || connection || (!configured && import.meta.env.DEV)) && (
        <button
          className="alert"
          role="alert"
          onClick={() => {
            warn('');
            signal('');
          }}
        >
          {error || connection || missing} ×
        </button>
      )}
      {admin && actor === null ? (
        <Login login={login} />
      ) : !state ? (
        loading
      ) : (
        <Suspense fallback={loading}>
          <View data={state} save={save} logout={logout} />
        </Suspense>
      )}
    </MotionConfig>
  );
}
