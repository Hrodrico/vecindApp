# vecindApp

App privada para los residentes de un condominio: estacionamientos de visitas, registro de visitas, directorio de la comunidad, muro de noticias y solicitudes (mantención y certificado de residencia). Mobile-first, instalable en el celular (PWA) y desplegada en **Vercel** ([vecindapp-fawn.vercel.app](https://vecindapp-fawn.vercel.app)), con los datos en **Supabase**. **En pruebas:** aún no sale a producción. Comunidad de este repo: **Santa Herminia IV**. Cada comunidad tiene su propio repo, base de datos y despliegue (ver "Llevar la app a otra comunidad").

> Nació del template `business-web-starter` (Next.js 16 + Tailwind 4), del que conserva el tema por configuración, los tests y el CI. La arquitectura, las reglas y las convenciones están en [`docs/arquitectura.md`](docs/arquitectura.md).

## Estado

| Módulo                                                                                                                                                   | Estado                                |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| Base: navegación móvil, modo claro/oscuro, PWA                                                                                                           | ✅                                    |
| Login con código de 6 dígitos al correo, solo para correos habilitados (Supabase Auth)                                                                   | ✅                                    |
| Estacionamientos de visitas: reservas por vivienda con sus reglas; ocupación para el personal (liberar o cancelar, con aviso por correo)                 | ✅                                    |
| Visitas: ingresos y salidas, plazo de estadía, visitas frecuentes, escaneo de la cédula (QR y MRZ, en el celular), historial; cada vivienda ve las suyas | ✅                                    |
| Comunidad: contactos, cuenta del condominio, documentos e información útil, editables desde Administración                                               | ✅                                    |
| Muro: publicaciones con fotos, etiquetas, me gusta, comentarios moderados y aviso del próximo evento                                                     | ✅                                    |
| Solicitudes: mantención (fotos, estados, plazos, confirmación de quien reportó) y certificado de residencia por correo                                   | ✅ (el certificado en PDF, pendiente) |
| Administración: módulos y secciones encendibles, vecinos y patentes, personal y último ingreso, auditoría                                                | ✅                                    |
| Encomiendas: conserjería y administración las registran; el vecino ve las suyas                                                                          | Por refinar                           |
| Avisos y Novedades: conserjería y administración los publican; los vecinos los leen                                                                      | Por refinar                           |
| Indicadores: dashboards y gráficos (uso de estacionamientos y otros)                                                                                     | Lo último                             |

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
| Reservas vigentes por **vivienda** (no por persona) | 4                                         |
| Anticipación máxima                                 | 1 día                                     |
| Bloques                                             | 1 h                                       |

Los estacionamientos para personas con discapacidad los puede reservar cualquiera si acepta mover su vehículo cuando llegue alguien que lo necesite.

Antes de reservar, el vecino ve las normas de `parking.notices` (solo para visitas, multa, devolución de la tarjeta). Por privacidad, un vecino nunca ve quién reservó: solo los horarios ocupados. La ocupación completa la ve el personal en `/estacionamientos/ocupacion`.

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

El repo es privado, pero igual **nunca guarda datos reales** (se clona para cada comunidad): los contactos del comité, la administración y la cuenta del condominio **no se versionan**. Se guardan en `private/<SITE_ID>/directory.json` (ignorado por git, con la forma de `CommunityDirectory` en `src/types/content.ts`). Sin ese archivo, el modo demo muestra un directorio ficticio. En producción se leen de Supabase y se editan desde la app (`/administracion/directorio`); la carga inicial: `SITE_ID=<id> npm run db:directory` convierte ese archivo en `private/<SITE_ID>/directory.sql`, que se pega en el SQL Editor del proyecto.

Lo mismo con los residentes: la planilla de la administración se convierte a `private/<SITE_ID>/residents.json` y `SITE_ID=<id> npm run db:residents` genera la carga inicial (viviendas, estacionamientos, personas y patentes).

### Modo demo

Para desarrollar sin base de datos, la app entra sin login y guarda las reservas **en memoria** (se pierden al reiniciar). En el header, el panel **Demo** cambia la vivienda y el perfil con que navegas, para probar los límites por vivienda y los permisos.

| Perfil               | Quién es                                     | Qué puede hacer hoy                                                                                                                                                                     |
| -------------------- | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vecino               | Residente                                    | Reservar y cancelar las reservas de su vivienda (sin ver las de otras), ver sus visitas, reportar mantenciones, pedir el certificado de residencia y comentar o dar me gusta en el muro |
| Comité               | Super usuario de la comunidad                | Lo del vecino + encender o apagar módulos en **Administración**, publicar en el muro y moderarlo, y gestionar las mantenciones                                                          |
| Encargado de eventos | Vecino que organiza las actividades          | Lo del vecino + publicar en el muro, sus etiquetas y el próximo evento                                                                                                                  |
| Conserjería          | Personal de conserjería (sin vivienda)       | **Ocupación de estacionamientos** (liberar o cancelar reservas) y **Visitas** (registrar ingresos y salidas)                                                                            |
| Administración       | Administración del condominio (sin vivienda) | Lo de conserjería + módulos, vecinos, directorio y mantenciones                                                                                                                         |
| Super administrador  | Quien mantiene la app (con o sin vivienda)   | Todo, además del personal y la auditoría                                                                                                                                                |

- En `npm run dev` y en los tests está activo, salvo con `DEMO_MODE=false`.
- En un build de producción solo con `DEMO_MODE=true` (E2E, vistas previas y la demo publicada). Sin él, la app usa Supabase y pide ingresar.
- **Nunca** activarlo en el sitio real de los vecinos.

## Llevar la app a otra comunidad

Un repo es una comunidad: para otra se clona todo (repo, base de Supabase y proyecto de Vercel).

1. Crear el repo nuevo desde este e importar la protección de `main` (`.github/rulesets/main.json`).
2. Copiar `src/sites/santa-herminia-iv/` a `src/sites/<id>/`, ajustar nombre, URL, logos, colores, estacionamientos, reglas y módulos; registrarla en `src/sites/index.ts`, borrar la carpeta anterior y cambiar el id en la matriz `site` del CI.
3. Base: un proyecto nuevo de Supabase con las migraciones, o una copia vaciada con `supabase/scripts/limpiar-todo.sql`; luego crear la comunidad, la carga inicial (`npm run db:residents`) y el directorio (`npm run db:directory`).
4. Vercel: un proyecto nuevo con `SITE_ID=<id>` y las variables de Supabase y SMTP.

El detalle de cada paso está en [`docs/arquitectura.md`](docs/arquitectura.md) ("Llevar la app a otra comunidad"). `src/sites/sites.test.ts` valida la configuración (contraste de colores WCAG AA, zona horaria, reglas, etc.).

## Limpieza de la base

Dos scripts en `supabase/scripts/`, para ejecutar a mano en el SQL Editor (cada uno pide confirmación cambiando `'no'` por `'si'`):

- `limpiar-movimientos.sql`: borra reservas, visitas, muro, solicitudes y auditoría; conserva viviendas, personas, patentes, estacionamientos y directorio.
- `limpiar-todo.sql`: deja la base vacía, solo con el esquema, para cargar otra comunidad.

Las fotos se borran vaciando los buckets `wall` y `maintenance` en el panel de Supabase. Al agregar una tabla, súmala a los scripts (un test lo exige).

## Despliegue (Vercel)

- Producción se publica desde `main`; cada PR genera una vista previa. Vercel no corre tests: los corre el CI de GitHub Actions.
- Variables de entorno (documentadas en `.env.example`): `SITE_ID` (por defecto `santa-herminia-iv`), `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, y las `SMTP_*` y `EMAIL_FROM_ADDRESS` para los correos de la app. Producción va **sin** `DEMO_MODE`. Cambiar una variable requiere volver a desplegar, porque se lee al compilar.
- Al mergear un PR con migraciones, aplicarlas enseguida al remoto (`supabase db push --remote`): Vercel publica el código nuevo apenas se mergea.
- La URL pública del condominio (`url` en su `config.ts`) debe coincidir con el dominio del proyecto en Vercel: se usa en la metadata y el canonical.
