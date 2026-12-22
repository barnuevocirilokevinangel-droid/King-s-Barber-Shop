import { botShop } from '../../server/botLocation.js';
import { endpoint, verifyBot } from '../../server/access.js';
import { command } from '../../server/commands.js';
export default endpoint(['POST'], async (req) => {
  verifyBot(req);
  const { sede, barbero, servicio, nombre, telefono, fecha, hora } = req.body || {};
  return command(
    { user: 'WhatsApp Bot' },
    {
      action: 'book',
      shop: botShop(sede),
      barber: barbero,
      items: [servicio],
      name: nombre,
      phone: typeof telefono === 'string' ? telefono.replace(/^\+?51/, '') : telefono,
      date: fecha,
      time: hora,
    },
  );
});
