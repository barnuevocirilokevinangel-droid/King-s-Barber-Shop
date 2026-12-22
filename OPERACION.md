# King’s Barber Shop

La web se publica en `/` y la gestión en `/admin`. El servidor de Vercel es el único que opera sobre los datos del negocio. Las ventas generan tickets internos de 80 mm.

## Puesta en marcha

1. Usa un proyecto Firebase exclusivo de King’s, registra una aplicación web y crea Cloud Firestore en modo nativo con base `(default)`. Usa una cuenta de servicio dedicada con acceso de lectura y escritura de datos (rol `roles/datastore.user`). No descargues su clave al repositorio.
2. Ejecuta `firebase login` y `firebase deploy --only firestore:rules --project ID_DE_KINGS` desde la raíz. Confirma el proyecto antes de publicar las reglas, que cierran el acceso directo a toda la base salvo la lectura del documento de avisos.
3. En Vercel, en Settings → Environment Variables del proyecto conectado al dominio de producción, carga las variables de la tabla. Usa credenciales independientes para otros entornos. No apuntes las vistas previas a la base real.
4. Despliega de nuevo desde main. Comprueba la web, el login de cada perfil, la lectura de horarios del bot y la sincronización entre dos dispositivos. Si faltan variables públicas, la web mantiene la reserva directa por WhatsApp, sin crear citas en la base, y el panel indica qué configurar.
5. En Configuración revisa las sedes, sus teléfonos, precios, horarios y equipo antes de abrir agenda. La primera inicialización conserva cualquier equipo existente y, si está vacío, crea ocho barberos activos. La asignación inicial es provisional. Cristóbal, Rey, Jean y Caleb en Nuevo Chimbote. Anthony, Luis, Alexis y Cristhian en Chimbote Centro. Registra la comisión real de cada uno antes de liquidar. Se permite cobrar mientras falta el porcentaje. El primer porcentaje configurado se aplica a todos sus cortes pendientes sin comisión definida. Los cambios posteriores solo afectan cobros nuevos. No se inventan porcentajes ni movimientos. Cada sede usa el número 995 239 291 hasta que el Dueño lo edite.
6. El almacenamiento anterior de cada navegador no se importa automáticamente. Conserva una copia de cualquier registro anterior que deba migrarse tras revisión.

## Variables de Vercel

| Variable | Valor |
| --- | --- |
| `VITE_FIREBASE_PROJECT_ID` | ID del proyecto de Firebase de King’s. También identifica la base en el servidor. |
| `VITE_FIREBASE_APP_ID` | appId de la app web. |
| `VITE_FIREBASE_API_KEY` | apiKey pública de la app web. |
| `VITE_FIREBASE_AUTH_DOMAIN` | authDomain del mismo proyecto. |
| `FIREBASE_CLIENT_EMAIL` | client_email de la cuenta de servicio del proyecto. |
| `FIREBASE_PRIVATE_KEY` | private_key completa de esa cuenta con las líneas de inicio y fin. Acepta saltos reales o `\n`. |
| `OWNER_USER`, `OWNER_PASSWORD` | Usuario y contraseña del Dueño. |
| `MANAGER_USER`, `MANAGER_PASSWORD` | Usuario y contraseña del único Encargado. |
| `BOT_API_SECRET` | Secreto aleatorio exclusivo del bot, de 32 bytes o más. |
| `MANAGER_EXPENSE_LIMIT` | Opcional. Límite por egreso del Encargado en soles, S/ 100 si se omite. |

Usa nombres de usuario diferentes y contraseñas únicas generadas por un gestor. Guarda los secretos solo en el servidor. Nunca les añadas el prefijo `VITE_`. La sesión dura 12 horas, sobrevive a recargas y se revoca al salir o cambiar las credenciales. Los documentos vencidos de `sessions` y `limits` no son válidos. Programa su limpieza según el plan contratado.

## Flujo diario

- **Resumen** permite agregar clientes presenciales o citas con fecha y bloque de una hora. Web y bot generan solicitudes pendientes de confirmación. El personal confirma, asigna silla y cobra. Solo el Dueño puede cancelar con motivo.
- **Caja** registra servicios, productos, egresos e ingresos positivos de inventario. El inventario es compartido y el movimiento se atribuye a la sede. Al cobrar se descuenta el producto. La anulación devuelve el stock. Para cerrar elige una sede en el selector superior, introduce el efectivo contado y registra el cierre. El corte compara la recaudación en efectivo del día con sus egresos, guarda la diferencia e identifica al responsable. Un cierre es una foto del acumulado de la fecha peruana y no bloquea ventas posteriores.
- **Tickets / Ventas** permite imprimir o guardar el ticket. Selecciona papel térmico de 80 mm y desactiva encabezados y pies. El correlativo empieza en T001-0001 o T002-0001 según sede. No se reutiliza. Solo el Dueño puede anular, con motivo y antes de liquidar. No se editan ventas.
- **Liquidaciones** conserva las comisiones vigentes en cada venta, descuenta primero los adelantos antiguos y arrastra el saldo sobrante. Al liquidar se marcan los tickets incluidos y se registra el egreso neto y el responsable.
- **Auditoría** filtra por sede (selector superior), usuario, tipo y texto. Usa el tipo Stock para ver los movimientos, incluidos ajustes generales del catálogo en Todas las sedes. Configuración, Clientes, Liquidaciones y Auditoría solo están disponibles para el Dueño.
- El navegador escucha `signals/revision` con `onSnapshot`. No recibe acceso directo a colecciones privadas. Los comandos validan la sesión, el rol y los importes en el servidor. Los cambios, su correlativo y los eventos se confirman en un solo lote condicionado a la versión leída. Los eventos se crean sin operaciones de edición ni borrado en la app. Un administrador de infraestructura con acceso privilegiado a la base podría modificarlos. Restringe los permisos de consola, conserva copias y revisa las cuotas de Firestore.

## Bot de WhatsApp

El agente guarda el secreto en su servidor. En estos ejemplos de shell, define `BASE` con el origen HTTPS y `BOT_API_SECRET` con el secreto en el entorno. Elige una fecha peruana futura en formato YYYY-MM-DD. La segunda llamada crea una reserva efectiva. Usa un entorno aislado para pruebas.

```bash
curl -fsS -G "$BASE/api/bot/disponibilidad" \
  -H "x-api-key: $BOT_API_SECRET" \
  --data-urlencode "fecha=$FECHA" --data-urlencode "sede=0"
```

La respuesta incluye sedes, servicios, equipo, horarios ocupados y bloques disponibles por barbero. El parámetro sede acepta un ID o nombre. Usa en el POST el ID numérico de la sede y los identificadores de servicio y barbero que devuelve la consulta. Define `HORA`, `NOMBRE` y `TELEFONO` con los datos confirmados. Ejemplo con jq para escapar los valores.

```bash
jq -n --arg fecha "$FECHA" --arg hora "$HORA" --arg nombre "$NOMBRE" --arg telefono "$TELEFONO" \
  '{sede:0, servicio:"classic", barbero:"barber-1", $fecha, $hora, $nombre, $telefono}' | \
curl -fsS -X POST "$BASE/api/bot/reservar" \
  -H "x-api-key: $BOT_API_SECRET" -H 'Content-Type: application/json' --data-binary @-
```

El número acepta nueve dígitos peruanos con prefijo opcional +51. Una reserva válida devuelve id, creadoPor y fechaHoraCreacion en hora de Perú. Una clave incorrecta devuelve 401, datos inválidos 400 y un horario ocupado o no disponible 409. Vuelve a consultar disponibilidad antes de ofrecer alternativas. El envío del mensaje desde la web contiene el ID de la cita ya guardada. No vuelvas a crearla desde el bot.

## Desarrollo y pruebas

Usa Node.js 24, `npm ci` y `npm run build`. Para trabajar con funciones y las variables de un entorno de desarrollo usa `vercel dev`. Vite por sí solo no ejecuta las funciones. Con Firebase CLI, Java 21, Playwright para Python y Chrome instalados, ejecuta desde una base local limpia:

```sh
firebase emulators:exec --project demo-kings-local --only firestore "npm test && npm run test:browser"
```

Las pruebas levantan su servidor en 127.0.0.1:5194, usan el emulador en 127.0.0.1:8181 y generan credenciales efímeras. Las capturas y los tickets de prueba se guardan bajo `node_modules/.kings-check`. No configures variables de emulación en Vercel.
