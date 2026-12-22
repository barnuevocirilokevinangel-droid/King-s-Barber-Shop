import { check, endpoint, session, limit } from '../server/access.js';
import { snapshot, older } from '../server/repository.js';
import { command } from '../server/commands.js';
export default endpoint(['GET', 'POST'], async (req) => {
  const read = req.method === 'GET';
  if (req.query.public === '1') {
    if (read) return snapshot('public');
    await limit(req, 'online', 15);
    return command({ user: 'Web Pública' }, { ...req.body, action: 'book' });
  }
  const actor = await session(req);
  check(actor, 'Ingresa al panel para continuar.', 401);
  if (read) {
    if (actor.role !== 'Dueño') {
      check(!req.query.history, 'Acceso denegado.', 403);
      return { actor, ...(await snapshot('manager')) };
    }
    const since = Number(req.query.since ?? -1);
    check(Number.isSafeInteger(since) && since >= -1, 'Revisión inválida.');
    if (req.query.history) return older(req.query.history, req.query.cursor, since);
    return { actor, ...(await snapshot('owner', since)) };
  }
  check(req.body?.action, 'Solicitud inválida.');
  return command(actor, req.body);
});
