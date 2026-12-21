import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Printer, MessageCircle, Plus } from 'lucide-react';
import { Modal } from './UI';
import { day, money, sum, types, whatsapp } from './services/store';
import { taxes, configured } from './services/tax';
import { api } from './services/access';

export function Checkout({ order, close, issue }) {
  const [type, select] = useState('NV');
  const [dni, set] = useState(false);
  const invoice = type === 'F';
  const required = type === 'B' && sum(order.items) > 700;
  const identified = type === 'B' && (required || dni);
  const { base, igv, total } = taxes(order.items);
  return (
    <Modal title="Emitir comprobante" close={close}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          const values = Object.fromEntries(
            [...new FormData(e.currentTarget)].map(([k, v]) => [k, v.trim()]),
          );
          issue({
            type,
            customer: values.customer || 'Cliente Varios',
            doc: values.doc || '',
            address: values.address || '',
          });
        }}
      >
        <label>
          Tipo de comprobante
          <select value={type} onChange={(e) => select(e.target.value)}>
            {Object.entries(types).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        {type === 'B' && (
          <label>
            Identificación
            <select
              disabled={required}
              value={identified ? 'DNI' : 'Varios'}
              onChange={(e) => set(e.target.value === 'DNI')}
            >
              <option value="Varios">Cliente Varios</option>
              <option>DNI</option>
            </select>
          </label>
        )}
        {required && <small>Por encima de S/ 700 se requiere identificar al cliente.</small>}
        {(invoice || identified) && (
          <div className="stack" key={type}>
            <label>
              {invoice ? 'RUC' : 'DNI'}
              <input
                required
                name="doc"
                inputMode="numeric"
                pattern={invoice ? '[0-9]{11}' : '[0-9]{8}'}
                maxLength={invoice ? 11 : 8}
              />
            </label>
            <label>
              {invoice ? 'Razón social' : 'Nombre completo'}
              <input
                required
                pattern=".*\S.*"
                maxLength={150}
                name="customer"
                defaultValue={invoice ? '' : order.name}
              />
            </label>
            {invoice && (
              <label>
                Dirección
                <input required pattern=".*\S.*" maxLength={200} name="address" />
              </label>
            )}
          </div>
        )}
        <p>
          {order.items.map((i) => i.name).join(' + ')} · {order.method}
        </p>
        <small>
          Op. gravada {money(base)} · IGV {money(igv)}
        </small>
        <button className="btn">Confirmar cobro · {money(total)}</button>
      </form>
    </Modal>
  );
}

export async function transmit(sale, server, update) {
  if (!server || sale.type === 'NV' || !configured(sale.issuer)) return;
  let result;
  try {
    const state = await api({ action: 'check', issuer: sale.issuer });
    if (!state.connected) return;
    if (!update(sale.id, { status: 'Listo para envío SUNAT', issuer: sale.issuer })) return;
    result = await api({ ...sale, action: 'send' }).catch(() => ({ status: 'Verificar envío' }));
  } catch {
    return;
  }
  update(sale.id, result?.status ? result : { status: 'Verificar envío' });
}

function Receipt({ sale: s }) {
  const { base, igv, total } = taxes(s.items);
  const docType = s.type === 'B' ? '03' : s.type === 'F' ? '01' : 'NV';
  const qr = [
    s.issuer.ruc,
    docType,
    s.series,
    s.number,
    igv.toFixed(2),
    total.toFixed(2),
    s.sold,
    s.doc ? (s.type === 'F' ? 6 : 1) : 0,
    s.doc,
    s.digest || '',
  ].join('|');
  return (
    <article className="ticket">
      <img src="/logo.png" alt="" />
      <h3>King’s Barber Shop</h3>
      <div>{s.issuer.name}</div>
      <div>RUC {s.issuer.ruc || 'sin configurar'}</div>
      <div>{s.issuer.address}</div>
      <div>
        {s.branch.name} · {s.branch.address}
      </div>
      <hr />
      <b>
        {types[s.type]}
        <br />
        {s.code}
      </b>
      <div>
        {s.sold} · {s.at}
      </div>
      <hr />
      <div className="buyer">
        {s.type === 'NV' ? s.name : s.customer}
        {s.doc && (
          <div>
            {s.type === 'F' ? 'RUC' : 'DNI'} {s.doc}
          </div>
        )}
        <div>{s.address}</div>
      </div>
      <hr />
      {s.items.map((x, i) => (
        <div className="line" key={i}>
          <span>{x.name}</span>
          <b>S/ {x.price.toFixed(2)}</b>
        </div>
      ))}
      <hr />
      {Object.entries({ 'Op. gravada': base, 'IGV (18%)': igv, TOTAL: total }).map(([k, v]) => (
        <div key={k} className="line">
          {k}
          <b>S/ {v.toFixed(2)}</b>
        </div>
      ))}
      <div className="line">
        Pago<b>{s.method}</b>
      </div>
      <QRCodeSVG level="Q" marginSize={4} value={qr} size={140} />
      <div>{s.status}</div>
      {s.voided && <b>{s.reason}</b>}
      {s.status !== 'Aceptado por SUNAT' && <div>Registro local sin validez fiscal</div>}
    </article>
  );
}
export function Ticket({ sale, close, update, server, data }) {
  const [reason, edit] = useState('');
  const [cancel, ask] = useState(false);
  const [busy, set] = useState(false);
  const [msg, tell] = useState('');
  const pending = sale.status === 'Pendiente de conexión SUNAT';
  const canVoid = !sale.paid && !sale.voided && (pending || sale.type === 'NV');
  async function retry() {
    set(true);
    await transmit(
      {
        ...sale,
        issuer: {
          ...data.issuer,
          ...(sale.issuer.ruc
            ? { ruc: sale.issuer.ruc, name: sale.issuer.name, address: sale.issuer.address }
            : {}),
        },
      },
      server,
      update,
    );
    set(false);
    tell('Si sigue pendiente, verifica la conexión en Facturación electrónica.');
  }
  return (
    <Modal title="Comprobante" close={close}>
      <Receipt sale={sale} />
      <button className="btn" onClick={() => window.print()}>
        <Printer size={17} />
        Imprimir / Guardar PDF
      </button>
      {!sale.voided && (
        <a
          className="outline"
          href={whatsapp(
            sale.phone,
            'King’s Barber Shop · ' + sale.code + ' · ' + money(sum(sale.items)) + ' · ' + sale.status,
          )}
          target="_blank"
          rel="noreferrer"
        >
          <MessageCircle size={18} />
          Compartir por WhatsApp
        </a>
      )}
      {pending && server && (
        <button className="outline" disabled={busy} onClick={retry}>
          Enviar al proveedor
        </button>
      )}
      {pending && msg && <small>{msg}</small>}
      {canVoid && !cancel && (
        <button className="textlink" disabled={busy} onClick={() => ask(true)}>
          Anular comprobante
        </button>
      )}
      {sale.paid && <small>Turno liquidado. Requiere conciliación antes de anular.</small>}
      {!canVoid && !sale.voided && !sale.paid && (
        <small>Verifica el estado y tramita cualquier baja en el proveedor.</small>
      )}
      {cancel && canVoid && (
        <div className="stack">
          <p>Esta anulación local descontará la venta y conservará el correlativo.</p>
          <label>
            Motivo
            <input maxLength={100} value={reason} onChange={(e) => edit(e.target.value)} />
          </label>
          <button
            className="outline"
            disabled={reason.trim().length < 3}
            onClick={() =>
              update(sale.id, {
                voided: new Date().toISOString(),
                status: 'Anulado',
                reason: reason.trim(),
              })
            }
          >
            Confirmar anulación
          </button>
        </div>
      )}
    </Modal>
  );
}

export default function Documents({ data, shop, show, create }) {
  const [date, set] = useState('');
  const [type, select] = useState('');
  const list = data.sales.filter(
    (s) => (shop === -1 || shop === s.shop) && (!date || date === s.sold) && (!type || type === s.type),
  );
  return (
    <section className="stack panel">
      <div className="row spread">
        <h2>Historial</h2>
        <button className="btn" onClick={create}>
          <Plus size={18} />
          Nuevo comprobante
        </button>
      </div>
      <div className="pair">
        <label>
          Fecha
          <input type="date" max={day()} value={date} onChange={(e) => set(e.target.value)} />
        </label>
        <label>
          Tipo
          <select value={type} onChange={(e) => select(e.target.value)}>
            <option value="">Todos</option>
            {Object.entries(types).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!list.length ? (
        <p>Sin comprobantes para los filtros seleccionados.</p>
      ) : (
        <table className="documents">
          <thead>
            <tr>
              {['Fecha y sede', 'Comprobante', 'Total', 'Estado', 'Acción'].map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map((s) => (
              <tr key={s.id}>
                <td>
                  {s.sold}
                  <small>{s.branch.name}</small>
                </td>
                <td>
                  {s.code}
                  <small>{types[s.type]}</small>
                </td>
                <td>{money(sum(s.items))}</td>
                <td>{s.status}</td>
                <td>
                  <button className="outline" onClick={() => show(s)}>
                    Ver ticket
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
