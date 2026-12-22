import { z } from 'zod';
import { endpoint, verifyBot, check } from '../../server/access.js';
import { snapshot } from '../../server/repository.js';
import { day, slotsFor, unavailable } from '../../src/services/store.js';
export default endpoint(['GET'], async (req) => {
  verifyBot(req);
  const fecha = z.iso.date().parse(req.query.fecha);
  check(fecha >= day(), 'Fecha pasada.');
  const d = await snapshot('public');
  const sede = d.shops.find(
    (x) =>
      String(x.id) === req.query.sede || x.name.toLowerCase() === String(req.query.sede).toLowerCase(),
  );
  check(sede, 'Sede inválida.');
  const ocupados = d.queue
    .filter((q) => q.date === fecha && q.shop === sede.id)
    .map((q) => ({ barbero: q.barber, hora: q.time }));
  const disponibles = d.barbers
    .filter((b) => b.shop === sede.id)
    .map((b) => ({
      barbero: b.id,
      horas: slotsFor(sede).filter((h) => !unavailable(d, b.id, fecha, h, sede.id)),
    }));
  return {
    fecha,
    sede,
    sedes: d.shops,
    servicios: d.services,
    barberos: d.barbers,
    ocupados,
    disponibles,
  };
});
