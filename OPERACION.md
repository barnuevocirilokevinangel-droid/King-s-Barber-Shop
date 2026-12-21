# King’s Barber Shop

## Arranque

Usa Node.js 24, ejecuta `npm ci` y después `npm run build`. Vite genera `dist` y Vercel compila además la función `api/billing.ts`. Despliega el repositorio completo desde su raíz. La ruta pública es `/` y el panel está en `/admin`.

## Preparación de la caja

1. Configura `ADMIN_PASSWORD` en el entorno de Vercel con una clave larga, aleatoria y exclusiva de al menos 12 caracteres. Vuelve a desplegar. Nunca uses el prefijo `VITE_` para secretos.
2. Sin esa variable el acceso es local. El primer visitante de cada navegador crea su propia clave. Este modo no autentica de forma centralizada ni protege el almacenamiento ante quien controle el dispositivo.
3. En Configuración completa las direcciones, el WhatsApp de cada sede, los servicios, tarifas, productos, barberos y comisiones. El catálogo inicial incluye el corte clásico a S/ 15 con un bloque de 30 minutos editable. Las citas se ofrecen en bloques de una hora. La reserva web se guarda en el navegador del cliente y abre WhatsApp para confirmar. Si no hay número, se elige el contacto manualmente.
4. En Facturación electrónica registra los datos del emisor y las series de cada sede. Configura la ruta de [Nubefact](https://www.nubefact.com/integracion) o el endpoint y personaId de [APISUNAT](https://docs.apisunat.com/api-rest/personas). Con acceso de servidor, el token se guarda cifrado en una cookie segura de ese navegador durante 30 días. Una rotación de la clave de servidor requiere volver a introducirlo.
5. Antes de usar credenciales de producción valida ambos tipos de comprobante contra el entorno de pruebas del proveedor, incluyendo el XML, el QR, la constancia de recepción y las bajas. Las notas internas no se envían. Una respuesta pendiente no acredita aceptación. Si el envío queda incierto, revisa el portal del proveedor antes de repetir la operación. La anulación local requiere motivo y se limita a operaciones sin enviar ni liquidar. Las bajas fiscales se tramitan con el proveedor.

## Gestión diaria

- En **Configuración → Sedes** ajusta el horario diario de cada local y su celular de WhatsApp. El horario inicial es de 9 a. m. a 10 p. m. Mientras falte el número, la tarjeta enlaza a las reservas. El texto de **Historia** se edita en Configuración.
- En **Productos** registra el conteo inicial y el mínimo de cada producto. El inventario es compartido entre las sedes de este navegador. Un pedido descuenta unidades al cobrarlo. Una anulación local devuelve esas unidades. Los productos anteriores sin conteo empiezan en cero hasta completar el inventario.
- En **Liquidaciones**, registra el vale con su medio de pago. Se contabiliza al entregarlo. La liquidación cubre las comisiones pendientes, incluidas las de días anteriores. Descuenta primero los vales más antiguos y registra como egreso solo el pago restante. Un vale superior a la comisión conserva su saldo para el siguiente turno.
- En **Caja → Ver cierre**, elige la sede, registra los otros egresos, ingresa el efectivo contado y usa Imprimir / Guardar reporte para obtener el cierre del día en hora peruana. El reporte muestra el estado al imprimir y no bloquea nuevas ventas.
- **Clientes** agrupa registros por teléfono o, en su defecto, por documento. Si no hay ninguno se conservan entradas separadas para evitar mezclar homónimos. Las citas pendientes no cuentan como visitas cobradas.

## Límites antes de operar con datos reales

Los datos y los correlativos son locales al origen y al perfil del navegador. Borrar datos del sitio elimina su historial. No operes la misma serie en dos equipos ni reutilices una serie previa sin migrar su último número. Conecta un repositorio central con autenticación, permisos, copias de seguridad, numeración transaccional por emisor y serie e idempotencia de envío antes de operar en varias cajas. El punto de persistencia es `src/services/store.js`. El servidor valida las solicitudes fiscales en `api/billing.ts` y los adaptadores viven en `src/services/sunatService.ts`.

## Verificación local

Verifica los cálculos con `node --test tests/operations.test.js`. Ejecuta `npm run preview -- --host 127.0.0.1 --port 5194` y en otra terminal `python tests/smoke.py` con Playwright y Chrome instalados. Usa `python tests/motion.py` para comprobar la navegación sin reducción de movimiento. Se crean perfiles temporales, se bloquean solicitudes a terceros y se guardan las capturas y tickets en `node_modules/.kings-check`.
