import { MotionConfig } from 'framer-motion';
import { useEffect, useState } from 'react';
import { key, loadData, persist } from './services/store';
import Public from './Public';
import AdminDashboard from './AdminDashboard';
import { Catalog } from './UI';

function read() {
  try {
    return loadData();
  } catch {
    return null;
  }
}
export default function App() {
  const [data, set] = useState(read);
  const [error, warn] = useState('');
  const [, tick] = useState(0);
  function save(next) {
    try {
      const updated = persist(next);
      set(updated);
      warn('');
      return updated;
    } catch (e) {
      set(read());
      warn(
        e.name === 'Error'
          ? e.message
          : 'No se guardó la operación. Verifica el espacio y los permisos del navegador.',
      );
      return null;
    }
  }
  useEffect(() => {
    const sync = (e) => {
      if (e.key === key) set(read());
    };
    window.addEventListener('storage', sync);
    const timer = setInterval(() => tick((n) => n + 1), 15000);
    return () => {
      window.removeEventListener('storage', sync);
      clearInterval(timer);
    };
  }, []);
  if (!data)
    return (
      <main className="panel">
        No se puede leer el almacenamiento. Revisa los permisos y conserva los datos de este navegador.
      </main>
    );
  const View = /^\/admin\/?$/.test(location.pathname) ? AdminDashboard : Public;
  return (
    <Catalog.Provider value={data}>
      {error && (
        <button className="alert" role="alert" onClick={() => warn('')}>
          {error} ×
        </button>
      )}
      <MotionConfig reducedMotion="user">
        <View data={data} save={save} />
      </MotionConfig>
    </Catalog.Provider>
  );
}
