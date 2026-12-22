import { Tap } from './Motion';
import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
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
