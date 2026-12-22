# Comunitara

**Tu comunidad, mejor conectada.**

App privada para los residentes de un condominio: estacionamientos de visitas, registro de visitas, encomiendas, avisos de la caseta y la administración, libro de novedades de la caseta, muro de noticias, directorio de la comunidad, solicitudes (mantención y certificado de residencia) y censo de mascotas. Mobile-first, instalable en el celular (PWA) y desplegada en **Vercel** ([vecindapp-fawn.vercel.app](https://vecindapp-fawn.vercel.app)), con los datos en **Supabase**. **En pruebas:** aún no sale a producción. Comunidad de este repo: **Santa Herminia IV**. Cada comunidad tiene su propio repo, base de datos y despliegue (ver "Llevar la app a otra comunidad").

> Nació del template `business-web-starter` (Next.js 16 + Tailwind 4), del que conserva el tema por configuración, los tests y el CI. La arquitectura, las reglas y las convenciones están en [`docs/arquitectura.md`](docs/arquitectura.md).

## Estado

| Módulo                                                                                                                                                                                                                                | Estado |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Base: navegación móvil, modo claro/oscuro, PWA                                                                                                                                                                                        | ✅     |
| Login con código de 6 dígitos al correo, solo para correos habilitados (Supabase Auth); opcionales: huella o Face ID (passkey) y app de códigos                                                                                       | ✅     |
| Estacionamientos de visitas: reservas por vivienda con sus reglas y lo reservado para hoy, permiso por obra (opcional); ocupación para el personal (liberar o cancelar, con aviso)                                                    | ✅     |
| Visitas: ingresos y salidas, plazo de estadía, visitas frecuentes, visitas autorizadas con QR y empresas que hacen trabajos, escaneo de la cédula y la licencia de conducir (en el celular), historial; cada vivienda ve las suyas    | ✅     |
| Encomiendas y cartas certificadas: la caseta las registra y entrega, con aviso por WhatsApp y recordatorios; solo el destinatario las ve, y puede anunciar una, autorizar a alguien o pedir que no la reciban                         | ✅     |
| Avisos: la conserjería y la administración publican cortes, trabajos, perdidos y comunicados (con fotos o PDF), para todos o algunas viviendas; avisos rápidos con un toque                                                           | ✅     |
| Libro de novedades: la caseta anota lo de cada turno (novedades y reclamos con fotos), sin borrar ni corregir fuera de su turno; la administración responde los reclamos                                                              | ✅     |
| Comunidad: contactos, cuenta del condominio, documentos e información útil, editables desde Administración                                                                                                                            | ✅     |
| Muro: publicaciones con fotos y texto con formato (negrita, viñetas, citas, enlaces y emojis), etiquetas, me gusta, comentarios moderados y aviso del próximo evento                                                                  | ✅     |
| Solicitudes: mantención (fotos, estados, plazos, confirmación de quien reportó) y certificado de residencia, por correo o en PDF al instante (folio, firma, logos y QR para verificarlo; se vuelve a descargar mientras está vigente) | ✅     |
| Censo de mascotas: ficha con fotos por vivienda, censo para el personal y aviso de mascota perdida                                                                                                                                    | ✅     |
| Notificaciones: la campana de la app, los correos (apagables) y los avisos al celular con la app cerrada (los enciende el super administrador)                                                                                        | ✅     |
| Conserje de turno: cada conserje o guardia se identifica en la cuenta compartida de la caseta con la huella de su celular (con un QR) o su PIN (opcional)                                                                             | ✅     |
| Administración: módulos y secciones encendibles, vecinos y patentes, equipo y último ingreso, conserjes, plazos de conservación, auditoría y espacio en la nube                                                                       | ✅     |
| Indicadores: 12 meses por área (estacionamientos, solicitudes, visitas y encomiendas, libro y avisos, uso de la app), con "Lo que cambió", gráficos con su valor al tocarlos, resumen para la asamblea y CSV; cada perfil ve lo suyo  | ✅     |

## Formatos al escribir

Los campos se corrigen mientras se escriben, con una sola regla por dato en `src/lib/`:

| Dato     | Ejemplo                                                                                                                                                       | Regla                         |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| RUT      | `123456785` → `12.345.678-5`                                                                                                                                  | `rutInput()` (`rut.ts`)       |
| Teléfono | Chileno `912345678` → `9 1234 5678` (se guarda sin +56); extranjero con `+` y su código                                                                       | `phoneInput()` (`contact.ts`) |
| Patente  | Chilena `bbcc12` → `BBCC-12` (autos AAAA-00 y AA-0000, motos AAA-00 y AA-000); extranjera (Argentina, Brasil, Perú, Bolivia…) en mayúsculas y sin separadores | `plateInput()` (`plate.ts`)   |

## Reglas de estacionamientos

Se configuran por condominio en `src/sites/<id>/config.ts` → `parking`:

| Regla                                               | Santa Herminia IV                         |
| --------------------------------------------------- | ----------------------------------------- |
| Estacionamientos                                    | 13 (1 y 2 para personas con discapacidad) |
| Duración máxima por reserva                         | 8 h                                       |
| Reservas vigentes por **vivienda** (no por persona) | 3                                         |
| Anticipación máxima                                 | 1 día                                     |
| Bloques                                             | 1 h                                       |

Los estacionamientos para personas con discapacidad los puede reservar cualquiera si acepta mover su vehículo cuando llegue alguien que lo necesite.

Antes de reservar, el vecino ve las normas de `parking.notices` (solo para visitas, multa y, si el condominio la usa, la tarjeta de visita: se apaga en Administración). Por privacidad, un vecino nunca ve quién reservó: solo los horarios ocupados. La ocupación completa la ve el personal en `/estacionamientos/ocupacion`.

## Desarrollo local

Requiere **Node.js 24** (`nvm use`).

```bash
npm install
npm run dev        # http://localhost:3000, en modo demo
npm run lint
npm test           # unitarios (Vitest)
npm run test:e2e   # E2E (Playwright, móvil y escritorio) contra el build, en modo demo
npm run build
npm run format     # Prettier (el CI lo revisa)
```

### Con Supabase local

Requiere Docker y la [CLI de Supabase](https://supabase.com/docs/guides/local-development).

```bash
supabase start                    # base, Auth y API en Docker, con supabase/seed.sql (datos ficticios)
supabase status                   # URL y publishable key para .env.local
DEMO_MODE=false npm run dev       # la app contra la base local: entra con un correo del seed (ej: vecino1@demo.invalid)
```

El código de ingreso llega a Mailpit (http://127.0.0.1:54324). `npm run db:seed` regenera el seed desde los `demo.ts` y `npm run db:types` los tipos desde la base.

```bash
supabase test db                  # tests de la base (pgTAP)
npm run test:e2e:supabase         # flujos críticos (@critico) contra la base local (la reinicia)
supabase db push --remote         # aplica las migraciones nuevas al proyecto remoto (nunca el seed)
```

### Datos reales de la comunidad

El repo **nunca guarda datos reales** (se clona para cada comunidad): los contactos del comité, la administración y la cuenta del condominio **no se versionan**. Se guardan en `private/<SITE_ID>/directory.json` (ignorado por git, con la forma de `CommunityDirectory` en `src/types/content.ts`). Sin ese archivo, el modo demo muestra un directorio ficticio. En producción se leen de Supabase y se editan desde la app (`/administracion/directorio`); la carga inicial: `SITE_ID=<id> npm run db:directory` convierte ese archivo en `private/<SITE_ID>/directory.sql`, que se pega en el SQL Editor del proyecto.

Lo mismo con los residentes: la planilla de la administración se convierte a `private/<SITE_ID>/residents.json` y `SITE_ID=<id> npm run db:residents` genera la carga inicial (viviendas, estacionamientos, personas y patentes).

### Modo demo

Para desarrollar sin base de datos, la app entra sin login y guarda las reservas **en memoria** (se pierden al reiniciar). En el header, el panel **Demo** cambia la vivienda y el perfil con que navegas, para probar los límites por vivienda y los permisos.

| Perfil               | Quién es                                     | Qué puede hacer hoy                                                                                                                                                                                                                                                                              |
| -------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Vecino               | Residente                                    | Reservar y cancelar las reservas de su vivienda (sin ver las de otras), ver sus visitas y sus encomiendas, registrar sus mascotas, reportar mantenciones, pedir o descargar el certificado de residencia (y volver a descargar los vigentes de su vivienda) y comentar o dar me gusta en el muro |
| Comité               | Super usuario de la comunidad                | Lo del vecino + encender o apagar módulos en **Administración**, publicar en el muro y moderarlo, y gestionar las mantenciones                                                                                                                                                                   |
| Encargado de eventos | Vecino que organiza las actividades          | Lo del vecino + publicar en el muro, sus etiquetas y el próximo evento                                                                                                                                                                                                                           |
| Conserjería          | Personal de conserjería (sin vivienda)       | **Ocupación de estacionamientos** (liberar o cancelar reservas), **Visitas** (registrar ingresos y salidas), **Encomiendas** (registrar y entregar), publicar **Avisos**, anotar en el **Libro de novedades** y ver el censo de mascotas                                                         |
| Administración       | Administración del condominio (sin vivienda) | Lo de conserjería + módulos, vecinos, directorio, conserjes, plazos de conservación, mantenciones, visitas frecuentes, responder los reclamos del libro, los datos del certificado en PDF y los certificados emitidos (en Solicitudes)                                                           |
| Super administrador  | Quien mantiene la app (con o sin vivienda)   | Todo, además del equipo, la auditoría, el ingreso seguro y los avisos al celular                                                                                                                                                                                                                 |

- En `npm run dev` y en los tests está activo, salvo con `DEMO_MODE=false`.
- En un build de producción solo con `DEMO_MODE=true` (E2E, vistas previas y la demo publicada). Sin él, la app usa Supabase y pide ingresar.
- **Nunca** activarlo en el sitio real de los vecinos.

## Llevar la app a otra comunidad

Un repo es una comunidad: para otra se clona todo (repo, base de Supabase y proyecto de Vercel).

1. Crear el repo nuevo desde este e importar la protección de `main` (`.github/rulesets/main.json`).
2. Copiar `src/sites/santa-herminia-iv/` a `src/sites/<id>/`, ajustar nombre y tipo (`kind`: Condominio, Edificio…), URL, logos, colores, estacionamientos, reglas, módulos y la redacción del certificado; registrarla en `src/sites/index.ts`, borrar la carpeta anterior y cambiar el id en la matriz `site` del CI.
3. Base: un proyecto nuevo de Supabase con las migraciones, o una copia vaciada con `supabase/scripts/limpiar-todo.sql`; luego crear la comunidad, la carga inicial (`npm run db:residents`) y el directorio (`npm run db:directory`).
4. Vercel: un proyecto nuevo con `SITE_ID=<id>` y las variables de Supabase, SMTP, el cron y, si se usarán, los avisos al celular (ver "Avisos al celular").

El detalle de cada paso está en [`docs/arquitectura.md`](docs/arquitectura.md) ("Llevar la app a otra comunidad"). `src/sites/sites.test.ts` valida la configuración (contraste de colores WCAG AA, zona horaria, reglas, etc.).

## Limpieza de la base

Dos scripts en `supabase/scripts/`, para ejecutar a mano en el SQL Editor (cada uno pide confirmación cambiando `'no'` por `'si'`):

- `limpiar-movimientos.sql`: borra reservas, visitas, muro, solicitudes, encomiendas, avisos, libro de novedades, certificados de residencia emitidos, notificaciones, turnos y auditoría; conserva viviendas, personas, patentes, estacionamientos, directorio, conserjes y sus huellas, mascotas, avisos rápidos, frases del libro y los datos, la firma y el logo del certificado.
- `limpiar-todo.sql`: deja la base vacía, solo con el esquema, para cargar otra comunidad.

Las fotos se borran vaciando los buckets `wall`, `maintenance`, `parcels`, `announcements` y `logbook` (y `pets`, si se borra todo) en el panel de Supabase. Al agregar una tabla, súmala a los scripts (un test lo exige).

## Avisos al celular

Con la app cerrada y el celular bloqueado avisan de encomiendas, mascotas perdidas y la llegada de una visita frecuente. No dicen el detalle (la pantalla bloqueada la puede leer otra persona); todo lo demás sigue solo en la campana. Parten apagados y **solo el super administrador** los enciende. Después, cada persona los activa en su dispositivo, en Mi Perfil o en la invitación del inicio. En iPhone hay que agregar antes la app a la pantalla de inicio (iOS 16.4 o superior).

Cómo viaja un aviso: la base crea la notificación → llama a `/api/push` en la app → la app lo envía al servicio de Google, Apple, Mozilla o Microsoft → el celular lo muestra (`public/sw.js`).

Configuración, una vez por comunidad:

1. Generar las claves con `npx web-push generate-vapid-keys` y un secreto con `openssl rand -hex 32`.
2. En Vercel: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `PUSH_SECRET` (el secreto) y `SUPABASE_SECRET_KEY`, si aún no está. Volver a desplegar.
3. En el SQL Editor de Supabase, con el dominio real y el mismo secreto:

   ```sql
   select vault.create_secret('https://<dominio>/api/push', 'push_url');
   select vault.create_secret('<PUSH_SECRET>', 'push_secret');
   ```

4. Encender "Avisos al celular" en Administración → Configuración → Avisos.

Si cambia el dominio, se actualiza `push_url` (`vault.update_secret`) y cada persona vuelve a activarlos en el nuevo. Si cambian las claves VAPID, también hay que activarlos de nuevo. En modo demo no se envían.

## Despliegue (Vercel)

- Producción se publica desde `main`; cada PR genera una vista previa. Vercel no corre tests: los corre el CI de GitHub Actions.
- Variables de entorno (documentadas en `.env.example`): `SITE_ID` (por defecto `santa-herminia-iv`), `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, las `SMTP_*` y `EMAIL_FROM_ADDRESS` para los correos de la app, `SUPABASE_SECRET_KEY` (borrar las fotos vencidas, avisos al celular y huella de los conserjes) y `CRON_SECRET` para el cron de fotos, y `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` y `PUSH_SECRET` para los avisos al celular. Producción va **sin** `DEMO_MODE`. Cambiar una variable requiere volver a desplegar, porque se lee al compilar.
- Al mergear un PR con migraciones, aplicarlas enseguida al remoto (`supabase db push --remote`): Vercel publica el código nuevo apenas se mergea.
- Las passkeys (de los vecinos y la huella de cada conserje) valen solo en su dominio: al cambiarlo (ej: al `.cl`), cada persona las registra de nuevo (ver "Cambio de dominio" en `docs/arquitectura.md`).
- La URL pública del condominio (`url` en su `config.ts`) debe coincidir con el dominio del proyecto en Vercel: se usa en la metadata y el canonical.
