import { Tap } from './Motion';
import { useState } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { day, money, series, types, uid } from './services/store';
import { api } from './services/access';
import { configured } from './services/tax';
import { Modal, Shops } from './UI';

const labels = {
  barbers: 'Barberos',
  services: 'Servicios',
  products: 'Productos',
  shops: 'Sedes',
  story: 'Historia',
  issuer: 'Facturación electrónica',
};
const singular = { barbers: 'barbero', services: 'servicio', products: 'producto', shops: 'sede' };

function Billing({ data, save, server }) {
  const [issuer, set] = useState(data.issuer);
  const [token, secret] = useState('');
  const [msg, notify] = useState('');
  const [remove, forget] = useState(false);
  function field(name, label, props = {}) {
    return (
      <label>
        {label}
        <input
          value={issuer[name]}
          maxLength={150}
          onChange={(e) => {
            set({ ...issuer, [name]: e.target.value });
            notify('');
          }}
          {...props}
        />
      </label>
    );
  }
  async function submit(e) {
    e.preventDefault();
    const config = Object.fromEntries(Object.entries(issuer).map(([k, v]) => [k, v.trim()]));
    if ((token || config.endpoint || remove) && !configured(config)) {
      notify(
        'Completa los datos fiscales y usa el endpoint oficial del proveedor. APISUNAT requiere personaId.',
      );
      return;
    }
    try {
      if (token || remove) await api({ action: 'token', token: remove ? '' : token, issuer: config });
      if (save({ ...data, issuer: config })) {
        notify('Configuración guardada.');
        secret('');
        forget(false);
      }
    } catch {
      notify('No se pudo guardar el token. Verifica tu sesión y los datos del proveedor.');
    }
  }
  return (
    <form className="panel stack" onSubmit={submit}>
      <h2>Facturación electrónica</h2>
      <div className="pair">
        {field('ruc', 'RUC del emisor', {
          pattern: '[0-9]{11}',
          maxLength: 11,
          inputMode: 'numeric',
          required: true,
        })}
        {field('name', 'Razón social', { required: true })}
      </div>
      {field('address', 'Dirección fiscal', { required: true })}
      <div className="pair">
        <label>
          Proveedor
          <select
            value={issuer.provider}
            onChange={(e) => {
              const provider = e.target.value;
              secret('');
              set({
                ...issuer,
                provider,
                endpoint:
                  provider === 'APISUNAT' ? 'https://back.apisunat.com/personas/v1/sendBill' : '',
                personaId: '',
              });
            }}
          >
            <option>Nubefact</option>
            <option>APISUNAT</option>
          </select>
        </label>
        {field('endpoint', 'Endpoint API', {
          type: 'url',
          placeholder: 'https://api.nubefact.com/api/v1/…',
        })}
      </div>
      {issuer.provider === 'APISUNAT' && field('personaId', 'Identificador de empresa (personaId)')}
      <label>
        Token secreto
        <input
          type="password"
          autoComplete="new-password"
          disabled={!server || remove}
          value={token}
          maxLength={1800}
          onChange={(e) => secret(e.target.value)}
          placeholder="Mantener el token existente"
        />
      </label>
      {server ? (
        <>
          <small>
            El token se cifra en el servidor y queda vinculado a este navegador por 30 días. Las
            emisiones fiscales se enviarán al proveedor configurado.
          </small>
          <label className="row">
            <input
              style={{ width: 18 }}
              type="checkbox"
              checked={remove}
              onChange={(e) => forget(e.target.checked)}
            />
            Desconectar proveedor
          </label>
        </>
      ) : (
        <small>
          Para habilitar el token, configura ADMIN_PASSWORD en Vercel y vuelve a desplegar. Las ventas
          quedarán pendientes mientras tanto.
        </small>
      )}
      <Tap className="btn">Guardar facturación</Tap>
      <output>{msg}</output>
      <h3>Series por sede</h3>
      {data.shops.map((shop) => (
        <Series key={shop.id} {...{ shop, data, save }} />
      ))}
    </form>
  );
}
function Series({ shop, data, save }) {
  const [values, set] = useState(shop.series);
  const [message, tell] = useState('');
  function update() {
    if (
      data.shops.some(
        (s) =>
          s.id !== shop.id && Object.values(s.series).some((v) => Object.values(values).includes(v)),
      ) ||
      data.sales.some((s) => s.shop !== shop.id && Object.values(values).includes(s.series))
    )
      return tell('Una serie pertenece a otra sede.');
    if (
      save({ ...data, shops: data.shops.map((x) => (x.id === shop.id ? { ...x, series: values } : x)) })
    )
      tell('Series guardadas.');
  }
  const valid = Object.entries(values).every(([k, v]) => v.startsWith(k) && /^[A-Z0-9]{4}$/.test(v));
  return (
    <section className="stack">
      <b>{shop.name}</b>
      <div className="grid3">
        {Object.keys(types).map((k) => (
          <label key={k}>
            {types[k]}
            <input
              maxLength={4}
              value={values[k]}
              onChange={(e) => {
                tell('');
                set({ ...values, [k]: e.target.value.toUpperCase() });
              }}
            />
          </label>
        ))}
      </div>
      <Tap type="button" className="outline" disabled={!valid} onClick={update}>
        Guardar series
      </Tap>
      <small>{message}</small>
    </section>
  );
}
function Story({ data, save }) {
  const [story, set] = useState(data.story);
  const [saved, note] = useState(false);
  return (
    <form
      className="panel stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (story.trim() && save({ ...data, story: story.trim() })) note(true);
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
export default function Settings({ data, save, server }) {
  const [group, select] = useState('barbers');
  const [entry, edit] = useState(null);
  const [error, warn] = useState('');
  const [deleting, ask] = useState(false);
  const [shop, choose] = useState(data.shops[0].id);
  const isBranch = group === 'shops',
    staff = group === 'barbers',
    service = group === 'services';
  const list = data[group];
  function open(item, remove = false) {
    edit(item);
    ask(remove);
    warn('');
    choose(item.shop ?? data.shops[0].id);
  }
  function submit(e) {
    e.preventDefault();
    const id = entry.id ?? (isBranch ? data.nextShop : uid());
    const values = Object.fromEntries([...new FormData(e.currentTarget)].map(([k, v]) => [k, v.trim()]));
    if (!deleting && (!values.name || (isBranch && !values.address)))
      return warn('Completa los campos obligatorios.');
    if (
      !deleting &&
      list.some(
        (x) =>
          x.id !== id &&
          x.name.toLowerCase() === values.name.toLowerCase() &&
          (!staff || x.shop === shop),
      )
    )
      return warn('El nombre ya está registrado.');
    if (
      isBranch &&
      deleting &&
      (list.length === 1 ||
        data.barbers.some((b) => b.shop === id) ||
        data.expenses.some((e) => e.date === day() && e.shop === id) ||
        data.sales.some((t) => t.sold === day() && t.shop === id) ||
        data.queue.some((q) => q.shop === id))
    )
      return warn(
        'Conserva una sede como mínimo. No se pueden eliminar sedes con equipo, citas o movimientos de hoy.',
      );
    if (
      staff &&
      (deleting || shop !== entry.shop) &&
      (data.expenses.some((e) => e.advance === id && e.remaining > 0) ||
        data.queue.some((q) => q.barber === id) ||
        data.sales.some(
          (t) => t.barberId === id && !t.paid && !t.voided && t.rate && t.items.some((i) => i.minutes),
        ))
    )
      return warn(
        'Hay turnos, adelantos o comisiones pendientes. Ciérralos antes de cambiar la sede o eliminar.',
      );
    if (group === 'products' && deleting && data.queue.some((q) => q.items.some((i) => i.id === id)))
      return warn('Hay una cita con este producto. Resuélvela primero.');
    if (
      group === 'products' &&
      deleting &&
      data.sales.some((t) => t.stockApplied && !t.voided && t.items.some((i) => i.id === id))
    )
      return warn(
        'El producto tiene ventas vigentes. Pon el stock a cero para retirarlo del catálogo público.',
      );
    const item = { id, ...values };
    if (staff) Object.assign(item, { shop, rate: +values.rate });
    else if (isBranch) {
      item.open = +values.open;
      item.close = +values.close;
      if (!deleting && item.open >= item.close)
        return warn('El cierre debe ser posterior a la apertura.');
      item.series = entry.series || series(id);
      if (
        !entry.series &&
        [...data.shops.map((s) => s.series), ...data.sales.map((s) => [s.series])].some((x) =>
          Object.values(x).some((v) => Object.values(item.series).includes(v)),
        )
      )
        return warn('Serie automática ocupada. Cambia las series existentes.');
    } else {
      item.price = +values.price;
      if (service) item.minutes = +values.minutes;
      else {
        item.stock = +values.stock;
        item.minimum = +values.minimum;
      }
    }
    const updated = deleting
      ? list.filter((x) => x.id !== id)
      : entry.id != null
        ? list.map((x) => (x.id === id ? item : x))
        : [...list, item];
    if (
      save({ ...data, [group]: updated, nextShop: data.nextShop + Number(isBranch && entry.id == null) })
    )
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
      ) : group === 'issuer' ? (
        <Billing {...{ data, save, server }} />
      ) : (
        <section className="panel stack">
          <div className="row spread">
            <h2>{labels[group]}</h2>
            <Tap className="btn" onClick={() => open({})}>
              <Plus size={18} />
              Añadir {singular[group]}
            </Tap>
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
                    ? data.shops.find((s) => s.id === x.shop)?.name + ' · ' + x.rate + '%'
                    : isBranch
                      ? x.address
                      : money(x.price) + (service ? ' · ' + x.minutes + ' min' : '')}
                </small>
              </div>
              <div className="row">
                <Tap className="icon" aria-label={'Editar ' + x.name} onClick={() => open(x)}>
                  <Pencil size={17} />
                </Tap>
                <Tap className="icon" aria-label={'Eliminar ' + x.name} onClick={() => open(x, true)}>
                  <Trash2 size={17} />
                </Tap>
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
                  <input name="name" required maxLength={60} defaultValue={entry.name} />
                </label>
                {staff ? (
                  <>
                    <label>
                      Sede
                      <Shops value={shop} change={choose} />
                    </label>
                    <label>
                      Comisión (%)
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
                      <input name="address" required maxLength={150} defaultValue={entry.address} />
                    </label>
                    <label>
                      Referencia
                      <input name="reference" maxLength={80} defaultValue={entry.reference} />
                    </label>
                    <label>
                      WhatsApp (+51)
                      <input name="phone" type="tel" pattern="9[0-9]{8}" defaultValue={entry.phone} />
                    </label>
                    <div className="pair">
                      {[
                        ['open', 'Apertura', 9],
                        ['close', 'Cierre', 22],
                      ].map(([key, label, fallback]) => (
                        <label key={key}>
                          {label} diaria
                          <select name={key} defaultValue={entry[key] ?? fallback}>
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
