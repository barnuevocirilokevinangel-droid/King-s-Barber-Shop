import { Tap } from './Motion';
import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { createContext, useContext } from 'react';
export const Catalog = createContext(null);

export function Shops({ value, change, all = false }) {
  const { shops } = useContext(Catalog);
  return (
    <select aria-label="Sede" value={value} onChange={(e) => change(+e.target.value)}>
      {all && <option value="-1">Todas las sedes</option>}
      {shops.map((s) => (
        <option key={s.name} value={s.id}>
          {s.name}
        </option>
      ))}
    </select>
  );
}

export function SaleShop({ filter, value, change }) {
  const { shops } = useContext(Catalog);
  return filter === -1 ? (
    <label>
      Sede
      <Shops value={value} change={change} />
    </label>
  ) : (
    <strong className="gold">{shops.find((s) => s.id === filter)?.name}</strong>
  );
}

export function Modal({ title, close, children }) {
  const ref = useRef();
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} onCancel={close} aria-label={title}>
      <div className="row spread">
        <h2>{title}</h2>
        <Tap className="icon" aria-label="Cerrar" onClick={close}>
          <X />
        </Tap>
      </div>
      {children}
    </dialog>
  );
}

export function Phone({ value, change, required = false }) {
  return (
    <input
      aria-label="WhatsApp"
      type="tel"
      inputMode="numeric"
      placeholder="9XXXXXXXX"
      pattern="9[0-9]{8}"
      title="Ingresa 9 dígitos comenzando por 9"
      maxLength={9}
      value={value}
      required={required}
      onChange={(e) => change(e.target.value.replace(/\D/g, ''))}
    />
  );
}
