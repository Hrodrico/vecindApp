# vecindApp

App privada para los residentes de un condominio: estacionamientos de visitas y directorio de la comunidad hoy y, módulo a módulo, muro de noticias, eventos y mantención. Mobile-first, instalable en el celular (PWA) y desplegada en **Vercel** ([vecindapp-fawn.vercel.app](https://vecindapp-fawn.vercel.app)). Primer condominio: **Santa Herminia IV**.

> Nació del template `business-web-starter` (Next.js 16 + Tailwind 4), del que conserva el tema por configuración, los tests y el CI.

## Estado

| Módulo                                                                                                                                                                                    | Estado                                                 |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Base: navegación móvil, modo claro/oscuro, PWA                                                                                                                                            | ✅                                                     |
| Estacionamientos de visitas                                                                                                                                                               | ✅ en modo demo (datos en memoria)                     |
| Ocupación de estacionamientos para conserjería y administración: liberar o cancelar reservas (con aviso por correo)                                                                       | ✅                                                     |
| Registro de visitas: conserjería anota ingresos y salidas (con validación al escribir, visitas frecuentes, escaneo del QR de la cédula, historial y búsqueda); cada vivienda ve las suyas | ✅                                                     |
| Perfiles y administración: encender o apagar módulos                                                                                                                                      | ✅ en modo demo                                        |
| Comunidad: contactos, cuenta del condominio, documentos                                                                                                                                   | ✅ (datos reales solo en local, ver abajo)             |
| Login con código al correo, solo correos habilitados (Supabase Auth)                                                                                                                      | ✅ en código; falta configurarlo en el proyecto remoto |
| Base de datos (Supabase Postgres): reservas, módulos, privacidad y auditoría                                                                                                              | ✅ en código; faltan los datos reales                  |
| Muro: publicaciones con fotos, etiquetas (Navidad, Avisos…), me gusta, comentarios moderados y aviso del próximo evento                                                                   | ✅                                                     |
| Mantención y proyectos                                                                                                                                                                    | Pendiente                                              |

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
npm run test:e2e   # E2E (Playwright, móvil y escritorio) contra el build
npm run build
```

### Con Supabase local

Requiere Docker y la [CLI de Supabase](https://supabase.com/docs/guides/local-development).

```bash
supabase start                    # base, Auth y API en Docker, con supabase/seed.sql (datos ficticios)
supabase status                   # URL y publishable key para .env.local
DEMO_MODE=false npm run dev       # la app contra la base local: entra con un correo del seed (ej: vecino1@demo.invalid)
```

El código de ingreso llega a Mailpit (http://127.0.0.1:54324). `npm run db:seed` regenera el seed desde los `demo.ts` y `npm run db:types` los tipos desde la base.

### Datos reales de la comunidad

El repo es público: los contactos del comité, la administración y la cuenta del condominio **no se versionan**. Se guardan en `private/<SITE_ID>/directory.json` (ignorado por git, con la forma de `CommunityDirectory` en `src/types/content.ts`). Sin ese archivo, el modo demo muestra un directorio ficticio. En producción se leen de Supabase: `SITE_ID=<id> npm run db:directory` convierte ese archivo en `private/<SITE_ID>/directory.sql`, que se pega en el SQL Editor del proyecto.

### Modo demo

Para desarrollar sin base de datos, la app entra sin login y guarda las reservas **en memoria** (se pierden al reiniciar). En el header, el panel **Demo** cambia la vivienda y el perfil con que navegas, para probar los límites por vivienda y los permisos.

| Perfil               | Quién es                                     | Qué puede hacer hoy                                                                                                                                 |
| -------------------- | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vecino               | Residente                                    | Reservar y cancelar las reservas de su vivienda (sin ver las de otras), ver las visitas que llegaron a su casa y comentar o dar me gusta en el muro |
| Comité               | Super usuario de la comunidad                | Lo del vecino + encender o apagar módulos en **Administración**, publicar en el muro y moderarlo                                                    |
| Encargado de eventos | Vecino que organiza las actividades          | Lo del vecino + publicar en el muro, sus etiquetas y el próximo evento                                                                              |
| Conserjería          | Personal de conserjería (sin vivienda)       | **Ocupación de estacionamientos** (liberar o cancelar reservas) y **Visitas** (registrar ingresos y salidas)                                        |
| Administración       | Administración del condominio (sin vivienda) | Encender o apagar módulos + lo de conserjería                                                                                                       |
| Super administrador  | Quien mantiene la app (con o sin vivienda)   | Todo                                                                                                                                                |

- En `npm run dev` y en los tests está activo, salvo con `DEMO_MODE=false`.
- En un build de producción solo con `DEMO_MODE=true` (E2E, vistas previas y la demo publicada). Sin él, la app usa Supabase y pide ingresar.
- **Nunca** activarlo en el sitio real de los vecinos.

## Otro condominio

1. Copia `src/sites/santa-herminia-iv/` a `src/sites/<id>/` y ajusta nombre, colores, estacionamientos y reglas.
2. Regístralo en `src/sites/index.ts` y en la matriz `site` de `.github/workflows/ci.yml`.
3. Despliega con `SITE_ID=<id>`.

`src/sites/sites.test.ts` valida cada configuración (contraste de colores WCAG AA, zona horaria, reglas, etc.).

## Despliegue (Vercel)

- Producción se publica desde `main`; cada PR genera una vista previa. Vercel no corre tests: los corre el CI de GitHub Actions.
- Variables de entorno (documentadas en `.env.example`): `SITE_ID` (por defecto `santa-herminia-iv`) y, mientras no exista el login, `DEMO_MODE=true` para poder entrar. Cambiar una variable requiere volver a desplegar, porque se lee al compilar.
- La URL pública del condominio (`url` en su `config.ts`) debe coincidir con el dominio del proyecto en Vercel: se usa en la metadata y el canonical.
