# Comunitara

**Tu comunidad, mejor conectada.**

App privada para los residentes de un condominio: estacionamientos de visitas, registro de visitas, encomiendas, avisos de la caseta y la administración, libro de novedades de la caseta, muro de noticias, directorio de la comunidad, solicitudes (mantención y certificado de residencia), censo de mascotas e indicadores. Mobile-first, instalable en el celular (PWA) y desplegada en **Vercel** ([vecindapp-fawn.vercel.app](https://vecindapp-fawn.vercel.app)), con los datos en **Supabase**. **En pruebas:** aún no sale a producción. Comunidad de este repo: **Santa Herminia IV**. Cada comunidad tiene su propio repo, base de datos y despliegue (ver "Llevar la app a otra comunidad").

> La arquitectura, las reglas y las convenciones están en [`docs/arquitectura.md`](docs/arquitectura.md), un índice con un archivo por tema y por módulo.

## Módulos

- **Base:** navegación móvil, modo claro y oscuro, instalable (PWA) y guía de uso por perfil con preguntas frecuentes, también en PDF.
- **Accesible:** contraste WCAG AA, modo de alto contraste del sistema, uso con teclado y lector de pantalla, y letra grande: sigue el tamaño elegido en el teléfono (por ahora, Chrome y Edge).
- **Ingreso:** código de 6 dígitos al correo, solo para correos habilitados; opcionales, huella o Face ID y app de códigos.
- **Estacionamientos de visitas:** reservas por vivienda con sus reglas; ocupación para el personal, como un semáforo que se actualiza solo con la hora.
- **Visitas:** ingresos y salidas, visitas frecuentes, acceso previo con QR y escaneo de la cédula o la licencia.
- **Encomiendas y cartas certificadas:** la caseta las registra y entrega; solo el destinatario las ve.
- **Avisos:** de la conserjería y la administración, para todos o algunas viviendas.
- **Libro de novedades:** lo de cada turno de la caseta, con reclamos que responde la administración.
- **Comunidad:** contactos, cuenta del condominio, documentos e información útil.
- **Muro:** publicaciones con fotos, etiquetas, me gusta, comentarios y próximo evento.
- **Solicitudes:** mantención y certificado de residencia (por correo o en PDF).
- **Censo de mascotas:** fichas con fotos, mascotas perdidas, avisos solo a la casa, "Vi una mascota suelta" y baja con autorización.
- **Notificaciones:** la campana, los correos y los avisos al celular.
- **Conserje de turno:** cada conserje toca su nombre y se identifica en la cuenta de la caseta con su PIN o su huella; un reemplazo se registra ahí mismo. Opcional, "En la caseta": los vecinos ven el primer nombre y la foto de quien atiende.
- **Indicadores:** 12 meses por área, resumen para la asamblea y CSV.
- **Administración:** módulos, vecinos (mudanzas y casas arrendadas), comité, equipo, conserjes, plazos de conservación, aviso de privacidad, auditoría, espacio en la nube y modo mantención.

## Formatos al escribir

Los campos se corrigen mientras se escriben, con una sola regla por dato en `src/lib/`:

| Dato     | Ejemplo                                                                                                                                                       | Regla                         |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| RUT      | `123456785` → `12.345.678-5`                                                                                                                                  | `rutInput()` (`rut.ts`)       |
| Teléfono | Chileno `912345678` → `9 1234 5678` (se guarda sin +56); extranjero con `+` y su código                                                                       | `phoneInput()` (`contact.ts`) |
| Patente  | Chilena `bbcc12` → `BBCC-12` (autos AAAA-00 y AA-0000, motos AAA-00 y AA-000); extranjera (Argentina, Brasil, Perú, Bolivia…) en mayúsculas y sin separadores | `plateInput()` (`plate.ts`)   |

## Reglas de estacionamientos

Se configuran por condominio en `src/sites/<id>/config.ts` → `parking`:

| Regla                                               | Santa Herminia IV                           |
| --------------------------------------------------- | ------------------------------------------- |
| Estacionamientos                                    | 13 (12 y 13 para personas con discapacidad) |
| Duración máxima por reserva                         | 8 h                                         |
| Reservas vigentes por **vivienda** (no por persona) | 3                                           |
| Anticipación máxima                                 | 1 día                                       |
| Bloques                                             | 1 h                                         |

Los estacionamientos para personas con discapacidad los puede reservar cualquiera si acepta mover su vehículo cuando llegue alguien que lo necesite.

Antes de reservar, el vecino ve las normas de `parking.notices` (solo para visitas, multa y, si el condominio la usa, la tarjeta de visita: se apaga en Administración). Por privacidad, un vecino nunca ve quién reservó: solo los horarios ocupados. La ocupación completa la ve el personal en `/estacionamientos/ocupacion`.

## Desarrollo local

Requiere **Node.js 26** (`nvm use`); también funciona en 24. Lo fija `engines.node` en `package.json` y `npm install` falla con otra versión.

```bash
npm install
npm run dev        # http://localhost:3000, en modo demo
npm run lint
npm test           # unitarios (Vitest)
npm run test:e2e   # E2E (Playwright, móvil y escritorio) contra el build, en modo demo
npm run build
npm run format     # Prettier (el CI lo revisa)
npm run guide:screenshots   # capturas de la guía de uso (/ayuda), en modo demo
```

### Con Supabase local

Requiere Docker y la [CLI de Supabase](https://supabase.com/docs/guides/local-development).

```bash
supabase start                    # base, Auth y API en Docker, con supabase/seed.sql (datos ficticios)
npm run dev:local                 # la app contra la base local, sin tocar .env.local: entra con un correo del seed (ej: vecino1@demo.invalid)
```

El código de ingreso llega a Mailpit (http://127.0.0.1:54324). `npm run db:seed` regenera el seed desde los `demo.ts` y `npm run db:types` los tipos desde la base.

```bash
supabase test db                  # tests de la base (pgTAP)
npm run test:e2e:supabase         # flujos críticos (@critico) contra la base local (la reinicia)
supabase db push --remote         # aplica las migraciones nuevas al proyecto remoto (nunca el seed)
```

### Datos reales de la comunidad

El repo **nunca guarda datos reales** (se clona para cada comunidad): los contactos del comité, la administración y la cuenta del condominio **no se versionan**. Se guardan en `private/<SITE_ID>/directory.json` (ignorado por git, con la forma de `CommunityDirectory` en `src/types/content.ts`). Sin ese archivo, el modo demo muestra un directorio ficticio. En producción se leen de Supabase y se editan desde la app (`/administracion/directorio`); la carga inicial: `SITE_ID=<id> npm run db:directory` convierte ese archivo en `private/<SITE_ID>/directory.sql`, que se pega en el SQL Editor del proyecto.

Lo mismo con los residentes: la planilla de la administración se convierte a `private/<SITE_ID>/residents.json` y `SITE_ID=<id> npm run db:residents` genera la carga inicial (viviendas, estacionamientos, personas y patentes). El censo de mascotas se carga una vez desde `private/<SITE_ID>/pets.json` con `npm run db:pets` (con la clave secreta, solo en la terminal; sin `-- --apply` solo revisa).

### Modo demo

Para desarrollar sin base de datos, la app entra sin login y guarda todo **en memoria** (se pierde al reiniciar). En el header, el panel **Demo** cambia la vivienda y el perfil con que navegas, para probar los límites por vivienda y los permisos.

| Perfil               | Quién es                                     | Qué puede hacer                                                                                                                                                                                                                                                                                  |
| -------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Vecino               | Residente                                    | Reservar y cancelar las reservas de su vivienda (sin ver las de otras), ver sus visitas y sus encomiendas, registrar sus mascotas, reportar mantenciones, pedir o descargar el certificado de residencia (y volver a descargar los vigentes de su vivienda) y comentar o dar me gusta en el muro |
| Comité               | Super usuario de la comunidad                | Lo del vecino + encender o apagar módulos en **Administración**, publicar en el muro y moderarlo, y gestionar las mantenciones                                                                                                                                                                   |
| Encargado de eventos | Vecino que organiza las actividades          | Lo del vecino + publicar en el muro, sus etiquetas y el próximo evento                                                                                                                                                                                                                           |
| Conserjería          | Personal de conserjería (sin vivienda)       | **Ocupación de estacionamientos** (liberar o cancelar reservas), **Visitas** (registrar ingresos y salidas), **Encomiendas** (registrar y entregar), publicar **Avisos**, anotar en el **Libro de novedades** y ver el censo de mascotas                                                         |
| Administración       | Administración del condominio (sin vivienda) | Lo de conserjería + módulos, vecinos, directorio, conserjes, plazos de conservación, mantenciones, visitas frecuentes, responder los reclamos del libro, los datos del certificado en PDF y los certificados emitidos (en Solicitudes)                                                           |
| Super administrador  | Quien mantiene la app (con o sin vivienda)   | Todo, además del equipo, la auditoría, el ingreso seguro, los avisos al celular, el modo mantención, los módulos contratados y el espacio en la nube                                                                                                                                             |

- En `npm run dev` y en los tests está activo, salvo con `DEMO_MODE=false`.
- En un build de producción solo con `DEMO_MODE=true` (E2E, vistas previas y la demo publicada). Sin él, la app usa Supabase y pide ingresar.
- **Nunca** activarlo en el sitio real de los vecinos.

## Llevar la app a otra comunidad

Un repo es una comunidad: para otra se clona todo (repo, base de Supabase y proyecto de Vercel).

1. Crear el repo nuevo desde este e importar la protección de `main` (`.github/rulesets/main.json`).
2. Copiar `src/sites/santa-herminia-iv/` a `src/sites/<id>/`, ajustar nombre y tipo (`kind`: Condominio, Edificio…), URL, logos, colores, estacionamientos, reglas, módulos y la redacción del certificado; registrarla en `src/sites/index.ts`, borrar la carpeta anterior, cambiar el id en la matriz `site` del CI y regenerar el seed (`npm run db:seed`).
3. Base: un proyecto nuevo de Supabase con las migraciones, o una copia vaciada con `supabase/scripts/limpiar-todo.sql`; luego crear la comunidad, la carga inicial (`npm run db:residents`) y el directorio (`npm run db:directory`).
4. Vercel: un proyecto nuevo con `SITE_ID=<id>` y las variables de Supabase, SMTP, el cron y, si se usarán, los avisos al celular (ver "Avisos al celular"), en la región más cercana a la base (`regions` de `vercel.json`; Santa Herminia IV: `gru1`, São Paulo, junto a Supabase en `sa-east-1`).
5. Respaldos: copiar la plantilla de `supabase/scripts/respaldos/` a un repo privado aparte (ver "Respaldos").

El detalle de cada paso está en [`docs/arquitectura.md`](docs/arquitectura.md) ("Llevar la app a otra comunidad"). `src/sites/sites.test.ts` valida la configuración (contraste de colores WCAG AA, zona horaria, reglas, etc.).

## Limpieza de la base

Dos scripts en `supabase/scripts/`, para ejecutar a mano en el SQL Editor (cada uno pide confirmación cambiando `'no'` por `'si'`):

- `limpiar-movimientos.sql`: borra reservas y su resumen mensual, visitas, muro, solicitudes, encomiendas, avisos, libro de novedades, certificados de residencia emitidos, notificaciones, indicadores, turnos, mantenciones de la app y auditoría; conserva viviendas, personas, patentes, estacionamientos, directorio, conserjes y sus huellas, mascotas, avisos rápidos, frases del libro y los datos, la firma y el logo del certificado.
- `limpiar-todo.sql`: deja la base vacía, solo con el esquema, para cargar otra comunidad.

Las fotos se borran vaciando los buckets `wall`, `maintenance`, `parcels`, `announcements` y `logbook` (y `pets` y `concierges`, si se borra todo) en el panel de Supabase. Al agregar una tabla, súmala a los scripts (un test lo exige).

## Respaldos

El plan gratis de Supabase no ofrece respaldos descargables: un workflow de GitHub Actions respalda la base y las imágenes de Storage el día 1 de cada mes y guarda los últimos 3, cifrados con GPG y adjuntos a una Release. Corre en un **repo privado aparte, uno por comunidad**, porque tienen los datos personales. La plantilla y la restauración están en `supabase/scripts/respaldos/` (`README.md`). No guarda lo que se configura en el panel de Supabase. Un dato borrado por su plazo de conservación sigue hasta 3 meses en los respaldos.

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
- PR con migraciones: aplicarlas al remoto (`supabase db push --remote`, desde la rama del PR) **antes** de mergear, porque Vercel publica el código nuevo apenas se mergea. Si la versión publicada no funciona con la migración (ej: borra una columna), aplicarla justo después de mergear.
- Las passkeys (de los vecinos y la huella de cada conserje) valen solo en su dominio: al cambiarlo (ej: al `.cl`), cada persona las registra de nuevo (ver "Cambio de dominio" en [`docs/plataforma.md`](docs/plataforma.md)).
- La URL pública del condominio (`url` en su `config.ts`) debe coincidir con el dominio del proyecto en Vercel: se usa en la metadata, la vista previa al compartir el enlace y los enlaces de los correos. La app es privada (`noindex`): no tiene canonical ni sitemap.
