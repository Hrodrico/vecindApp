# Arquitectura y convenciones

Guía para trabajar en este repositorio y en los proyectos clonados desde él.

## Cómo está organizada

Este archivo tiene lo que hay que saber siempre (qué es el repo, comandos, reglas y cómo crecer). El resto va en un archivo por tema y uno por módulo. Cuando un texto dice "ver Notificaciones" o "ver Tema", el tema está en la lista "Dónde está cada tema".

| Documento                        | Qué tiene                                                                                                                                                        |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [estructura.md](estructura.md)   | Qué hay en cada carpeta y archivo de `src/`                                                                                                                      |
| [plataforma.md](plataforma.md)   | Lo que comparten todos los módulos: capa de proveedor, sesión, ingreso, demo, permisos, módulos encendidos, navegación, formularios, tema, PWA y modo mantención |
| [datos.md](datos.md)             | Base de datos, carga inicial, plazos de conservación, espacio en la nube, limpieza y respaldos                                                                   |
| [seguridad.md](seguridad.md)     | Variables de entorno, seguridad y aviso de privacidad                                                                                                            |
| [calidad.md](calidad.md)         | Accesibilidad, botones, revisión de pantallas y convenciones de código                                                                                           |
| [tests.md](tests.md)             | Unitarios, E2E y CI                                                                                                                                              |
| [aws-amplify.md](aws-amplify.md) | Evaluación de una variante en AWS: caminos, límites y etapas                                                                                                     |

### Módulos

- [Estacionamientos](modulos/estacionamientos.md): reservas de los vecinos, ocupación y lo que hace la caseta.
- [Visitas](modulos/visitas.md): registro de ingresos y salidas, escaneo del documento y visitas frecuentes.
- [Encomiendas](modulos/encomiendas.md): paquetes y cartas certificadas que recibe la caseta.
- [Muro](modulos/muro.md): publicaciones, fotos, formato del texto y próximo evento.
- [Solicitudes](modulos/solicitudes.md): mantención y certificado de residencia.
- [Comunidad](modulos/comunidad.md): directorio de contactos y los datos reales de la comunidad, que nunca van en el repo.
- [Censo de mascotas](modulos/mascotas.md): fichas, fotos, mascotas perdidas y carga inicial.
- [Avisos](modulos/avisos.md): el canal oficial de la conserjería y la administración.
- [Libro de novedades](modulos/libro-de-novedades.md): lo que anota la caseta en cada turno, y los reclamos.
- [Indicadores](modulos/indicadores.md): totales de 12 meses por área, favoritos, resumen para la asamblea y CSV.
- [Notificaciones](modulos/notificaciones.md): la campana y los avisos por correo.
- [Conserje de turno](modulos/conserje-de-turno.md): quién trabaja en la cuenta compartida de la caseta: PIN, relevos, reemplazos, huella y "En la caseta", lo que ven los vecinos.
- [Administración de personas](modulos/administracion.md): vecinos, bloqueo y equipo (las secciones de Administración están en Plataforma).
- [Mi Perfil y guía de uso](modulos/perfil-y-ayuda.md): lo que cada persona cambia de sí misma y la ayuda según su perfil.

### Dónde está cada tema

- **Alto contraste, foco y lector de pantalla:** [calidad.md](calidad.md)
- **Antes de cerrar una pantalla nueva:** [calidad.md](calidad.md)
- **Aviso de privacidad:** [seguridad.md](seguridad.md)
- **AWS (evaluación):** [aws-amplify.md](aws-amplify.md)
- **Avisos:** [modulos/avisos.md](modulos/avisos.md)
- **Base de datos (Supabase):** [datos.md](datos.md)
- **Bloquear a un vecino:** [modulos/administracion.md](modulos/administracion.md)
- **Botones en computador:** [calidad.md](calidad.md)
- **Calidad mínima:** [calidad.md](calidad.md)
- **Capa de proveedor (Supabase u otro):** [plataforma.md](plataforma.md)
- **Carga inicial de un condominio:** [datos.md](datos.md)
- **Censo de mascotas:** [modulos/mascotas.md](modulos/mascotas.md)
- **Certificado de residencia:** [modulos/solicitudes.md](modulos/solicitudes.md)
- **CI:** [tests.md](tests.md)
- **Condominio activo:** [plataforma.md](plataforma.md)
- **Conserje de turno:** [modulos/conserje-de-turno.md](modulos/conserje-de-turno.md)
- **Conserjería y reservas:** [modulos/estacionamientos.md](modulos/estacionamientos.md)
- **Convenciones de código:** [calidad.md](calidad.md)
- **Datos privados de la comunidad:** [modulos/comunidad.md](modulos/comunidad.md)
- **En la caseta (quién atiende):** [modulos/conserje-de-turno.md](modulos/conserje-de-turno.md)
- **Encomiendas:** [modulos/encomiendas.md](modulos/encomiendas.md)
- **Equipo:** [modulos/administracion.md](modulos/administracion.md)
- **Espacio en la nube:** [datos.md](datos.md)
- **Estacionamientos para personas con discapacidad:** [modulos/estacionamientos.md](modulos/estacionamientos.md)
- **Estructura del código:** [estructura.md](estructura.md)
- **Etiquetas de estado y bordes:** [calidad.md](calidad.md)
- **Formularios y notificaciones:** [plataforma.md](plataforma.md)
- **Guía de uso:** [modulos/perfil-y-ayuda.md](modulos/perfil-y-ayuda.md)
- **Horas:** [plataforma.md](plataforma.md)
- **Imágenes:** [plataforma.md](plataforma.md)
- **Indicadores:** [modulos/indicadores.md](modulos/indicadores.md)
- **Ingreso seguro:** [plataforma.md](plataforma.md)
- **Letra grande del teléfono:** [calidad.md](calidad.md)
- **Libro de novedades:** [modulos/libro-de-novedades.md](modulos/libro-de-novedades.md)
- **Limpieza de la base:** [datos.md](datos.md)
- **Llevar la app a otra comunidad:** [este archivo](#llevar-la-app-a-otra-comunidad)
- **Lo que ve la caseta:** [plataforma.md](plataforma.md)
- **Login:** [plataforma.md](plataforma.md)
- **Mantención:** [modulos/solicitudes.md](modulos/solicitudes.md)
- **Mi Perfil:** [modulos/perfil-y-ayuda.md](modulos/perfil-y-ayuda.md)
- **Modo demo:** [plataforma.md](plataforma.md)
- **Modo mantención:** [plataforma.md](plataforma.md)
- **Modo oscuro:** [plataforma.md](plataforma.md)
- **Muro:** [modulos/muro.md](modulos/muro.md)
- **Módulos encendidos:** [plataforma.md](plataforma.md)
- **Navegación:** [plataforma.md](plataforma.md)
- **Nombres:** [plataforma.md](plataforma.md)
- **Notificaciones:** [modulos/notificaciones.md](modulos/notificaciones.md)
- **Permisos:** [plataforma.md](plataforma.md)
- **Plazos de conservación:** [datos.md](datos.md)
- **PWA:** [plataforma.md](plataforma.md)
- **Página de entrada:** [modulos/solicitudes.md](modulos/solicitudes.md)
- **Registro de visitas:** [modulos/visitas.md](modulos/visitas.md)
- **Reglas que no se rompen:** [este archivo](#reglas-que-no-se-rompen)
- **Reglas, privacidad y ocupación:** [modulos/estacionamientos.md](modulos/estacionamientos.md)
- **Respaldos de la base:** [datos.md](datos.md)
- **Secciones de un módulo:** [plataforma.md](plataforma.md)
- **Seguridad:** [seguridad.md](seguridad.md)
- **Sesión:** [plataforma.md](plataforma.md)
- **Tema:** [plataforma.md](plataforma.md)
- **Tests:** [tests.md](tests.md)
- **Variables de entorno y secretos:** [seguridad.md](seguridad.md)
- **Vecinos:** [modulos/administracion.md](modulos/administracion.md)
- **Visitas frecuentes:** [modulos/visitas.md](modulos/visitas.md)

## Qué es este repo

**Comunitara** (antes vecindApp; el repo conserva ese nombre hasta el V1.0): app privada para los residentes de un condominio (primer cliente: Condominio Santa Herminia IV). Mobile-first, instalable como PWA y desplegada en Vercel.

- **Una comunidad por repo:** cada comunidad tiene su propio repo, su base de Supabase y su proyecto de Vercel. Para otra comunidad se clona todo (ver "Llevar la app a otra comunidad" en Cómo crecer); el proyecto no contempla dos comunidades en el mismo repo ni en la misma base. Lo propio de la comunidad vive en `src/sites/<id>/` (`config.ts` + `demo.ts`), que elige `SITE_ID`; `community_id` en la base y la carpeta `src/sites/` se conservan: separan lo de la comunidad del resto y facilitan el clon. Nada específico de una comunidad en componentes, `lib/` ni `types/`.
- **Por módulos:** cada módulo (estacionamientos, muro, visitas, encomiendas, comunidad, solicitudes, mascotas, avisos, libro de novedades e indicadores) se contrata en `config.modules` y, además, el comité o la administración lo encienden o apagan desde `/administracion`.
- **Perfiles:** vecino (`resident`), comité (`committee`, super usuario), encargado de eventos (`events`: vecino que además publica en el muro y maneja sus etiquetas y el próximo evento), conserjería (`concierge`: ve la ocupación en `/estacionamientos/ocupacion`, libera o cancela reservas de cualquier vivienda y registra visitas en `/visitas`), administración (`admin`) y super administrador (`superadmin`, quien mantiene la app; tiene todos los permisos). Qué puede hacer cada uno vive solo en `lib/roles.ts`. Vecinos, comité y encargado de eventos siempre tienen vivienda; conserjería y administración no (`isStaff`), y el super administrador puede tenerla o no. Sin vivienda no se reserva: `getSession()` devuelve `unit: null` y la Server Action lo rechaza. **Dos vistas de estacionamientos:** el vecino reserva en `/estacionamientos` (normas, formulario y sus reservas; **nunca** ve quién reservó ni cuántas reservas tiene otra vivienda, para evitar conflictos: la disponibilidad se ve en el formulario, que solo recibe horarios ocupados); el personal (permiso `parking:view-all`) usa `/estacionamientos/ocupacion` ("Ocupación de estacionamientos": quién ocupa cada uno y reservas del día). La pestaña lleva a cada uno a la suya (`hrefs` de `buildNavigation`) y `/estacionamientos` redirige al personal sin vivienda; el super administrador con vivienda reserva y tiene un enlace a la ocupación.
- **Estado actual:** login con código al correo y datos en Supabase (Postgres + Auth con lista de correos habilitados), con **modo demo** en memoria para desarrollo, tests y la demo publicada (ver Sesión). Las fotos y los PDF se guardan en Storage, en un bucket privado por módulo (`wall`, `maintenance`, `pets`, `parcels`, `announcements`, `logbook` y `concierges`).

## Stack y comandos

Next.js 16 (App Router, `cacheComponents` + `partialPrefetching`), React 19, TypeScript estricto, Tailwind CSS 4, despliegue en Vercel.

**Node 26 LTS** (`nvm use`); también funciona en 24.

- **Versión de Node:** la fija `engines.node` (`"24.x || 26.x"`) en `package.json`, que es la fuente que leen Vercel y la validación de `next.config.ts`. Se trabaja y se prueba en 26 (`.nvmrc`, para nvm y el CI); 24 se permite porque es la única que ofrece AWS Amplify (ver [aws-amplify.md](aws-amplify.md)), y `@types/node` va en 24 para que TypeScript avise si se usa algo que solo existe en 26. `.npmrc` (`engine-strict`) hace fallar `npm install` si Node o una dependencia no la cumplen.
- **Para cambiar de versión** (ej: a 28 cuando sea LTS y Vercel la ofrezca): actualiza `engines.node` y `.nvmrc`, y `@types/node` al major más bajo permitido, y luego `npm install` + verificación completa, y en Vercel la misma versión en Settings → Build and Deployment.
- **TypeScript fijado en `~6.0`** (no `^`): `typescript-eslint`, incluido en `eslint-config-next`, solo soporta `< 6.1`. TypeScript 7 (compilador nativo en Go) no expone la API de JS y rompe el lint. Subir solo cuando `typescript-eslint` lo soporte.
- **ESLint 10:** `npm install` muestra 3 avisos `ERESOLVE overriding peer dependency` porque `eslint-plugin-react`, `eslint-plugin-jsx-a11y` y `eslint-plugin-import` aún no declaran ESLint 10. Son esperados: sus reglas se verificaron y funcionan. Desaparecen cuando esos plugins actualicen su rango.

```bash
npm run dev                      # condominio por defecto, en modo demo
npm run lint
npm run format                   # formatea con Prettier (el CI lo revisa con format:check)
npm test                         # unitarios (Vitest)
npx vitest run src/lib/contact.test.ts   # un solo archivo (o: npx vitest run -t "nombre del test")
npx vitest run --project "modulo:visitas"   # una categoría (o todas las de un grupo: --project "modulo:*")
npm run test:watch
npm run test:e2e                 # E2E (Playwright) en modo demo: hace build + start en el puerto 3100
npm run test:e2e:supabase        # flujos críticos (@critico) contra Supabase local: db reset + build + start en el 3101
npm run guide:screenshots        # capturas de la guía de uso (/ayuda) en modo demo: build + start en el 3100, guarda public/guia/*.webp
npm run build                    # verificación obligatoria antes de cerrar una tarea
supabase start                   # Supabase local en Docker (aplica supabase/migrations y supabase/seed.sql)
supabase db reset                # base local desde cero: migraciones + seed
supabase test db                 # tests de la base de datos (pgTAP)
npm run test:db:postgres         # los mismos, en un Postgres común sin Supabase (que la base no quede amarrada)
supabase db push --remote        # aplica las migraciones al proyecto remoto (nunca el seed)
npm run db:seed                  # regenera supabase/seed.sql desde los config.ts y demo.ts
npm run db:types                 # regenera src/types/database.ts desde la base local
SITE_ID=<id> npm run db:directory   # genera private/<id>/directory.sql (directorio real) para el SQL Editor del remoto
SITE_ID=<id> npm run db:residents   # genera private/<id>/residents.sql (carga inicial: viviendas, estacionamientos, personas y patentes)
SITE_ID=<id> SUPABASE_URL=… SUPABASE_SECRET_KEY=… npm run db:pets   # carga inicial del censo de mascotas desde private/<id>/pets.json (revisa; `-- --apply` carga)
npm run dev:local                # app contra Supabase local, sin tocar .env.local (toma URL y claves de `supabase status`); los códigos llegan a Mailpit (http://127.0.0.1:54324)
# * Carga de prueba (88 casas, de 3 meses a un año de uso) y medición con 30 personas a la vez: ver scripts/carga-de-prueba/README.md
```

Si `supabase start` falla porque no existe la imagen de PostgREST, es la versión que la CLI copió del proyecto remoto en `supabase/.temp/rest-version`: borra ese archivo (es estado local) y la CLI usa la suya.

Toda tarea termina con `npm run format`, `npm run lint`, `npm test` y `npm run build` sin errores (y `npm run test:e2e` si toca rutas, layouts o páginas). La primera vez, `npx playwright install chromium webkit`.

## Reglas que no se rompen

1. **Componentes agnósticos al condominio.** Los componentes reciben todo por props y nunca importan `@/lib/site`, `@/lib/data` ni `@/sites`. El cableado se hace en `src/app/`. Y la app tampoco conoce a su proveedor: Supabase se usa solo dentro de `src/lib/providers/supabase/` (ver Capa de proveedor en [plataforma.md](plataforma.md)); ESLint lo exige.
2. **Contenido solo vía `src/lib/data.ts`.** Páginas y Server Actions llaman a `getParkingReservations()`, `reserveParkingSpots()`, `getUnits()`, etc. Para pasar a la base de datos se reescribe el cuerpo de esas funciones manteniendo la firma (o se agregan nuevas), no se lee la base de datos desde componentes.
3. **Una sola fuente por dato.** Identidad, colores, módulos activos, etiquetas y reglas viven en `config.ts`; las reglas de negocio, en `lib/parking.ts` (y equivalentes por módulo). No duplicar entre ambos ni escribir textos de negocio en componentes.
4. **Vocabulario en inglés en código, etiquetas en config.** En código: `parking`, `units`, `residents`. Lo visible sale de `config.labels` o de textos en español en `src/app/`.
5. **Colores por tokens.** Usa las clases del tema (`bg-primary`, `text-primary-foreground`, `bg-danger`, `text-danger-foreground`, `bg-success` (solo el semáforo), `bg-accessible` (solo el estacionamiento libre para personas con discapacidad, en la ocupación y al reservar) y `bg-warning` (el semáforo y las etiquetas de lo pendiente o atrasado), con su `-foreground`, `stroke-chart-1` a `stroke-chart-4` (solo las partes de un gráfico), `bg-accent`, `bg-surface`, `text-muted`, `border-border` (separar o enmarcar), `border-control` (lo que se toca o se escribe), `bg-background`, `text-foreground`). Nunca colores hex ni paletas de Tailwind fijas (`bg-gray-100`) en componentes; el mismo componente debe verse bien en modo claro y oscuro y con la paleta de cualquier condominio.
6. **Tipos primero.** Un campo nuevo se agrega en `src/types/` antes de usarlo; si es obligatorio, actualiza todos los condominios de `src/sites/`.
7. **Reutilizar antes de crear, solo código vigente.** Antes de crear un componente, util o icono, buscar en `components/ui/`, `components/sections/`, `components/ui/icons.tsx` y `lib/`. Reutilizar solo lo que está en uso por rutas activas y no es una versión antigua de algo que ya tiene reemplazo.
8. **Estilos sin forzar.** Sin `!important` ni el modificador `!` de Tailwind: si una clase no aplica, resolverlo con el orden, la composición de props o la especificidad. No crear alias de tokens (`--mi-azul: var(--color-primary)`) ni clases con `@apply` para un solo componente; un estilo compartido solo se justifica si se repite en varios componentes y no existe ya como token o componente. Sin Sass/SCSS: Tailwind 4 no está pensado para preprocesadores; para CSS que no cabe en clases (keyframes, selectores complejos) usar un `.module.css` junto al componente con las `var(--…)` del tema.
9. **Componente de referencia.** Para un componente nuevo, seguir el patrón de `components/parking/ReservationList.tsx` + su test (props tipadas y ya formateadas, tokens del tema, Server Action recibida por props, test junto al archivo).
10. **Las reglas se validan en el servidor.** La UI puede ofrecer solo opciones válidas, pero cada Server Action vuelve a validar sesión y reglas. Las reglas viven en funciones puras con tests.

## Next.js 16: particularidades de este proyecto

Esta versión difiere de lo que suele conocerse de Next.js; consulta `node_modules/next/dist/docs/` ante cualquier duda.

- **Cache Components está activo.** Las funciones de `lib/data.ts` no usan `"use cache"`: leen con la sesión de cada usuario (RLS), así que son siempre de la petición (`connection()` en el cliente de Supabase). Valores inestables (`new Date()`, `Math.random()`) en render requieren `"use cache"` + `cacheLife`, `await connection()` o un componente cliente.
- **No usar** `export const dynamic`, `revalidate`, `dynamicParams`, `fetchCache` ni `runtime`: no existen con Cache Components.
- **Rutas dinámicas:** `generateStaticParams` debe devolver al menos un parámetro . `params` es una Promise: `const { slug } = await props.params`.
- **Tipos de rutas globales:** `PageProps<"/ruta/[param]">` y `LayoutProps<"/">` no se importan; se generan con `next dev`, `next build` o `next typegen`.
- **Datos por usuario (sesión):** leer `cookies()`/`headers()` fuera de los scopes con `"use cache"` y pasar los valores como argumento; envolver lo dinámico en `<Suspense>`. Revisar `02-guides/authentication-with-cache-components.md` en la doc local.
- **Server Components por defecto.** `"use client"` solo para interactividad (ej: `BottomNavigation`), lo más abajo posible en el árbol.

## Cómo crecer

| Necesidad                                        | Cómo hacerlo                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Otra comunidad                                   | Se clona todo: repo, base y proyecto de Vercel (ver abajo, "Llevar la app a otra comunidad").                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Nuevo módulo (muro, eventos, mantención)         | Tipos en `types/content.ts` → reglas puras en `lib/<modulo>.ts` con tests → funciones en `lib/data.ts` → componentes en `components/<modulo>/` → clave en `ModuleKey`, `modules` y `labels` → página en `(app)/<ruta>/` con `notFound()` si no está contratado y aviso si está apagado (`getEnabledModules()`) → descripción en `boothModules()` de `(app)/administracion/toggles.ts` → `moduleHrefs` e ícono en `lib/navigation.ts`.                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Dato nuevo en la base                            | Migración en `supabase/migrations/` (con RLS y en el arreglo de auditoría) + test pgTAP → `npm run db:types` → método en `DataStore` (`lib/store/types.ts`) (en el tipo de su módulo) implementado en `store/memory/<módulo>.ts` y `providers/supabase/store/<módulo>.ts` → función en `lib/data.ts`. Si el modo demo lo necesita, datos en `demo.ts` y `npm run db:seed`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Dato de la comunidad que también está en la base | Los estacionamientos (cuáles hay, su nombre y cuáles son para personas con discapacidad) viven en `parking.spots` de `config.ts` y en `parking_spots`, que valida al reservar. Un cambio va en ambos: `config.ts` → `npm run db:seed` → migración con `update` filtrado por `community_id` (el remoto no recibe el seed) → capturas de la guía.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Sección que alguna comunidad no tiene            | Clave en `FeatureKey` → módulo padre en `featureParents` (`lib/features.ts`) → valor en `features` de cada `config.ts` → nombre y descripción en `features` de `(app)/administracion/toggles.ts` → mostrarla solo si `getEnabledFeatures()` la da encendida.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Recurso externo (script, iframe, API)            | Agregar el dominio a la directiva de `contentSecurityPolicy` en `next.config.ts`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Integración externa (otra app, un lector)        | Primero, si basta sin API: el lector QR del pedestal en modo teclado escribe en el formulario como un teclado. Si la app **llama** a otra (Kastor, Edifito, ComunidadFeliz), la llamada va en el servidor (`lib/` + Server Action o Route Handler) con su clave en una variable de entorno y su dominio en la CSP (`connect-src` no hace falta si no llama el navegador). Si otra app **llama** a esta, un Route Handler propio en `src/app/api/<integracion>/`, nunca la API de Supabase: una clave por integración (cabecera `Authorization`, como `CRON_SECRET`), validación con zod, límite de pedidos, auditoría y solo los datos que necesita; su contrato en `docs/api/<integracion>.yaml` (OpenAPI), sin publicar Swagger UI en producción. Un proveedor nuevo que recibe datos personales va en el aviso de privacidad (`privacyPurposes`, con versión nueva). |

### Llevar la app a otra comunidad

Un repo es una comunidad: para otra se clona todo.

1. **Repo:** crear el repo nuevo desde este y, en GitHub, importar `.github/rulesets/main.json` (Settings → Rules → Rulesets → Import a ruleset).
2. **Comunidad:** copiar `src/sites/<id-anterior>/` a `src/sites/<id>/`, ajustar `config.ts` (nombre, `url`, logos, colores, estacionamientos, módulos y secciones, plantilla del certificado) y `demo.ts` (datos ficticios); registrarla en `src/sites/index.ts` como `DEFAULT_SITE`, borrar la carpeta de la anterior, cambiar el id en la matriz `site` de `.github/workflows/ci.yml` y regenerar el seed (`npm run db:seed`).
3. **Base:** un proyecto nuevo de Supabase con las migraciones (`supabase link` + `supabase db push`) o una copia de la base de la comunidad anterior, vaciada con `supabase/scripts/limpiar-todo.sql` (ver "Limpieza de la base" en [datos.md](datos.md)). En el panel: el Auth Hook `hook_before_user_created`, el SMTP propio, la plantilla del correo (`supabase/templates/codigo-acceso.html`), la Site URL y el largo del código (6).
4. **Datos:** por el SQL Editor y en este orden: crear la comunidad (`private/<id>/community.sql`: fila en `communities` y `community_settings`, con sus reglas de reserva; el seed nunca se aplica al remoto), la carga inicial (`npm run db:residents`) y el directorio (`npm run db:directory`).
5. **Vercel:** un proyecto nuevo con `SITE_ID=<id>`, las variables de Supabase y de SMTP, y sin `DEMO_MODE`. **Región junto a la base:** `regions` de `vercel.json` debe ser la de Vercel más cercana al proyecto de Supabase (Santa Herminia IV: Supabase en `sa-east-1`, Vercel en `gru1`, ambos en São Paulo). Lejos, cada consulta cruza el continente (unos 120 ms desde Washington, la región por defecto) y una página hace varias.

## Alcance

Todos los módulos planeados están hechos.

**Fuera del alcance:** los gastos comunes (GGCC), que llevan otras apps (Kastor, ComunidadFeliz, Edifito); a lo más, un enlace a la que use la comunidad en los enlaces del directorio.

## Pendientes por evaluar

La app está en pruebas, aún no sale a producción.

- **Monitoreo de errores** (Sentry, un proyecto por comunidad): suma un proveedor al aviso de privacidad.
