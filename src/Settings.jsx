import { Tap } from './Motion';
import { useState } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { money, uid } from './services/store';
import { Modal } from './UI';

const labels = {
  barbers: 'Barberos',
  services: 'Servicios',
  products: 'Productos',
  shops: 'Local',
  story: 'Historia',
};
const singular = { barbers: 'barbero', services: 'servicio', products: 'producto', shops: 'local' };

function Story({ data, save }) {
  const [story, set] = useState(data.story);
  const [saved, note] = useState(false);
  return (
    <form
      className="panel stack"
      onSubmit={async (e) => {
        e.preventDefault();
        if (story.trim() && (await save({ action: 'story', story: story.trim() }))) note(true);
      }}
    >
      <h2>Nuestra historia</h2>
      <label>
        Texto de la web pública
        <textarea
          rows={10}
          maxLength={1600}
          value={story}
          onChange={(e) => {
            set(e.target.value);
            note(false);
          }}
        />
      </label>
      <Tap disabled={!story.trim()} className="btn">
        {saved ? 'Historia guardada' : 'Guardar historia'}
      </Tap>
    </form>
  );
}
export default function Settings({ data, save }) {
  const [group, select] = useState('barbers');
  /** @typedef {{id?: string | number, name?: string, address?: string, phone?: string, reference?: string,
   * rate?: number, open?: number, close?: number, price?: number, stock?: number, minimum?: number,
   * minutes?: number, detail?: string}} Entry */
  const [entry, edit] = useState(/** @type {Entry | null} */ (null));
  const [error, warn] = useState('');
  const [deleting, ask] = useState(false);
  const shop = data.shops[0].id;
  const isBranch = group === 'shops',
    staff = group === 'barbers',
    service = group === 'services';
  const list = data[group];
  function open(item, remove = false) {
    edit(item);
    ask(remove);
    warn('');
  }
  async function submit(e) {
    e.preventDefault();
    if (!entry) return;
    const id = entry.id ?? uid();
    if (entry.id != null) {
      const current = list.find((x) => x.id === id);
      if (!current || Object.keys(entry).some((key) => current[key] !== entry[key]))
        return warn('El registro cambió. Vuelve a abrirlo antes de guardar.');
    }
    const values = Object.fromEntries([...new FormData(e.currentTarget)].map(([k, v]) => [k, String(v).trim()]));
    if (!deleting && (!values.name || (isBranch && !values.address)))
      return warn('Completa los campos obligatorios.');
    if (!deleting && list.some((x) => x.id !== id && x.name.toLowerCase() === values.name.toLowerCase()))
      return warn('El nombre ya está registrado.');
    if (
      staff &&
      deleting &&
      (data.expenses.some((e) => e.advance === id && e.remaining > 0) ||
        data.queue.some((q) => q.barber === id) ||
        data.sales.some(
          (t) => t.barberId === id && !t.paid && !t.voided && t.items.some((i) => i.minutes),
        ))
    )
      return warn('Hay turnos, adelantos o comisiones pendientes. Ciérralos antes de eliminar.');
    if (group === 'products' && deleting && data.queue.some((q) => q.items.some((i) => i.id === id)))
      return warn('Hay una cita con este producto. Resuélvela primero.');
    if (
      group === 'products' &&
      deleting &&
      data.sales.some((t) => !t.voided && t.items.some((i) => i.id === id))
    )
      return warn(
        'El producto tiene ventas vigentes. Pon el stock a cero para retirarlo del catálogo público.',
      );
    /** @type {Entry} */
    const item = { id, ...values };
    if (staff) Object.assign(item, { shop, rate: +values.rate, active: true });
    else if (isBranch) {
      item.open = +values.open;
      item.close = +values.close;
      if (!deleting && item.open >= item.close)
        return warn('El cierre debe ser posterior a la apertura.');
    } else {
      item.price = +values.price;
      if (service) item.minutes = +values.minutes;
      else {
        item.stock = +values.stock;
        item.minimum = +values.minimum;
      }
    }
    if (await save({ action: 'configure', group, item: deleting ? null : item, id, remove: deleting }))
      edit(null);
  }
  return (
    <div className="stack">
      <div className="options">
        {Object.entries(labels).map(([k, v]) => (
          <Tap key={k} aria-pressed={group === k} onClick={() => select(k)}>
            {v}
          </Tap>
        ))}
      </div>
      {group === 'story' ? (
        <Story {...{ data, save }} />
      ) : (
        <section className="panel stack">
          <div className="row spread">
            <h2>{labels[group]}</h2>
            {!isBranch && (
              <Tap className="btn" onClick={() => open({})}>
                <Plus size={18} />
                Añadir {singular[group]}
              </Tap>
            )}
          </div>
          {!list.length && <p>Sin registros.</p>}
          {list.map((x) => (
            <div className="row spread entry" key={x.id}>
              <div>
                <strong>{x.name}</strong>
                {group === 'products' && (
                  <small className={x.stock <= x.minimum ? 'gold' : ''}>
                    Stock actual: {x.stock} · Mínimo: {x.minimum}
                    {x.stock <= x.minimum ? ' · Reponer' : ''}
                  </small>
                )}
                <small>
                  {staff
                    ? x.rate == null
                      ? 'Comisión por definir'
                      : x.rate + '%'
                    : isBranch
                      ? x.address
                      : money(x.price) + (service ? ' · ' + x.minutes + ' min' : '')}
                </small>
              </div>
              <div className="row">
                <Tap className="icon" aria-label={'Editar ' + x.name} onClick={() => open(x)}>
                  <Pencil size={17} />
                </Tap>
                {!isBranch && (
                  <Tap className="icon" aria-label={'Eliminar ' + x.name} onClick={() => open(x, true)}>
                    <Trash2 size={17} />
                  </Tap>
                )}
              </div>
            </div>
          ))}
        </section>
      )}
      {entry && (
        <Modal
          title={(deleting ? 'Eliminar ' : entry.id != null ? 'Editar ' : 'Añadir ') + singular[group]}
          close={() => edit(null)}
        >
          <form className="stack" onSubmit={submit}>
            {deleting ? (
              <p>¿Eliminar {entry.name}? El historial se conservará.</p>
            ) : (
              <>
                <label>
                  Nombre
                  <input
                    name="name"
                    readOnly={isBranch}
                    required
                    maxLength={60}
                    defaultValue={entry.name}
                  />
                </label>
                {staff ? (
                  <>
                    <label>
                      Comisión (%)
                      {entry.id && entry.rate == null && (
                        <small>
                          La primera comisión se aplicará también a los cortes pendientes sin porcentaje.
                        </small>
                      )}
                      <input
                        name="rate"
                        type="number"
                        required
                        min="0"
                        max="100"
                        step=".01"
                        defaultValue={entry.rate}
                      />
                    </label>
                  </>
                ) : isBranch ? (
                  <>
                    <label>
                      Dirección
                      <input
                        name="address"
                        readOnly
                        required
                        maxLength={150}
                        defaultValue={entry.address}
                      />
                    </label>
                    <label>
                      Referencia
                      <input name="reference" maxLength={80} defaultValue={entry.reference} />
                    </label>
                    <label>
                      WhatsApp (+51)
                      <input
                        name="phone"
                        type="tel"
                        pattern="9[0-9]{8}"
                        required
                        defaultValue={entry.phone ?? '995239291'}
                      />
                    </label>
                    <div className="pair">
                      {[
                        ['open', 'Apertura', 9],
                        ['close', 'Cierre', 22],
                      ].map(([key, label, fallback]) => (
                        <label key={key}>
                          {label} diaria
                          <select name={String(key)} defaultValue={entry[key] ?? fallback}>
                            {Array.from({ length: 24 }, (_, i) => (
                              <option key={i} value={i}>
                                {String(i).padStart(2, '0')}:00
                              </option>
                            ))}
                          </select>
                        </label>
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    <label>
                      Precio S/
                      <input
                        type="number"
                        step=".01"
                        min=".01"
                        max="1000000"
                        required
                        name="price"
                        defaultValue={entry.price}
                      />
                    </label>
                    {!service && (
                      <div className="pair">
                        <label>
                          Stock actual
                          <input
                            name="stock"
                            type="number"
                            step="1"
                            min="0"
                            max="999999"
                            required
                            defaultValue={entry.stock ?? 0}
                          />
                        </label>
                        <label>
                          Stock mínimo
                          <input
                            name="minimum"
                            type="number"
                            step="1"
                            min="0"
                            max="999999"
                            required
                            defaultValue={entry.minimum ?? 0}
                          />
                        </label>
                      </div>
                    )}
                    {service && (
                      <label>
                        Duración en minutos
                        <input
                          type="number"
                          min="1"
                          max="60"
                          required
                          name="minutes"
                          defaultValue={entry.minutes}
                        />
                      </label>
                    )}
                    <label>
                      Descripción
                      <input name="detail" maxLength={120} defaultValue={entry.detail} />
                    </label>
                  </>
                )}
              </>
            )}
            {error && <small role="alert">{error}</small>}
            <Tap className="btn">{deleting ? 'Confirmar eliminación' : 'Guardar'}</Tap>
          </form>
        </Modal>
      )}
    </div>
  );
}
