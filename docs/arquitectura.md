# Arquitectura y convenciones

Guía para trabajar en este repositorio y en los proyectos clonados desde él.

## Qué es este repo

**vecindApp**: app privada para los residentes de un condominio (primer cliente: Condominio Santa Herminia IV). Mobile-first, instalable como PWA y desplegada en Vercel. Nació del template `business-web-starter`, del que conserva el stack, el tema por config, los tests y el CI; el sitio público de negocio se eliminó.

- **Varios condominios:** cada comunidad es una carpeta de `src/sites/<id>/` (`config.ts` + `demo.ts`) y se despliega con `SITE_ID=<id>`. Nada específico de una comunidad en componentes, `lib/` ni `types/`.
- **Por módulos:** cada módulo (estacionamientos, muro, visitas y comunidad hoy; mantención después) se contrata en `config.modules` y, además, el comité o la administración lo encienden o apagan desde `/administracion`.
- **Perfiles:** vecino (`resident`), comité (`committee`, super usuario), encargado de eventos (`events`: vecino que además publica en el muro y maneja sus etiquetas y el próximo evento), conserjería (`concierge`: ve la ocupación en `/estacionamientos/ocupacion`, libera o cancela reservas de cualquier vivienda y registra visitas en `/visitas`), administración (`admin`) y super administrador (`superadmin`, quien mantiene la app; tiene todos los permisos). Qué puede hacer cada uno vive solo en `lib/roles.ts`. Vecinos, comité y encargado de eventos siempre tienen vivienda; conserjería y administración no (`isStaff`), y el super administrador puede tenerla o no. Sin vivienda no se reserva: `getSession()` devuelve `unit: null` y la Server Action lo rechaza. **Dos vistas de estacionamientos:** el vecino reserva en `/estacionamientos` (normas, formulario y sus reservas; **nunca** ve quién reservó ni cuántas reservas tiene otra vivienda, para evitar conflictos: la disponibilidad se ve en el formulario, que solo recibe horarios ocupados); el personal (permiso `parking:view-all`) usa `/estacionamientos/ocupacion` ("Ocupación de estacionamientos": quién ocupa cada uno y reservas del día). La pestaña lleva a cada uno a la suya (`hrefs` de `buildNavigation`) y `/estacionamientos` redirige al personal sin vivienda; el super administrador con vivienda reserva y tiene un enlace a la ocupación.
- **Estado actual:** login con código al correo y datos en Supabase (Postgres + Auth con lista de correos habilitados), con **modo demo** en memoria para desarrollo, tests y la demo publicada (ver Sesión). Pendiente: Storage (fotos del muro).

## Stack y comandos

Next.js 16 (App Router, `cacheComponents` + `partialPrefetching`), React 19, TypeScript estricto, Tailwind CSS 4, despliegue en Vercel. **Node 24 LTS obligatorio** (`nvm use`).

- **Versión de Node:** la fija `engines.node` (`"24.x"`) en `package.json`, que es la fuente que leen Vercel y la validación de `next.config.ts`. `.nvmrc` la replica para nvm y para el CI. `.npmrc` (`engine-strict`) hace fallar `npm install` si Node o una dependencia no la cumplen.
- **Para cambiar de versión** (ej: a 26 cuando Vercel la soporte; hoy solo ofrece 22.x y 24.x): actualiza `engines.node`, `.nvmrc` y `@types/node` al mismo major, y luego `npm install` + verificación completa.
- **TypeScript fijado en `~6.0`** (no `^`): `typescript-eslint`, incluido en `eslint-config-next`, solo soporta `< 6.1`. TypeScript 7 (compilador nativo en Go) no expone la API de JS y rompe el lint. Subir solo cuando `typescript-eslint` lo soporte.
- **ESLint 10:** `npm install` muestra 3 avisos `ERESOLVE overriding peer dependency` porque `eslint-plugin-react`, `eslint-plugin-jsx-a11y` y `eslint-plugin-import` aún no declaran ESLint 10. Son esperados: sus reglas se verificaron y funcionan. Desaparecen cuando esos plugins actualicen su rango.

```bash
npm run dev                      # condominio por defecto, en modo demo
SITE_ID=<id> npm run dev         # otro condominio de src/sites
npm run lint
npm test                         # unitarios (Vitest)
npx vitest run src/lib/contact.test.ts   # un solo archivo (o: npx vitest run -t "nombre del test")
npm run test:watch
npm run test:e2e                 # E2E (Playwright): hace build + start en el puerto 3100
npm run build                    # verificación obligatoria antes de cerrar una tarea
supabase start                   # Supabase local en Docker (aplica supabase/migrations y supabase/seed.sql)
supabase db reset                # base local desde cero: migraciones + seed
supabase test db                 # tests de la base de datos (pgTAP)
supabase db push --remote        # aplica las migraciones al proyecto remoto (nunca el seed)
npm run db:seed                  # regenera supabase/seed.sql desde los demo.ts
npm run db:types                 # regenera src/types/database.ts desde la base local
SITE_ID=<id> npm run db:directory   # genera private/<id>/directory.sql (directorio real) para el SQL Editor del remoto
SITE_ID=<id> npm run db:residents   # genera private/<id>/residents.sql (carga inicial: viviendas, estacionamientos, personas y patentes)
DEMO_MODE=false npm run dev      # app contra Supabase local (URL y publishable key de `supabase status`); los códigos llegan a Mailpit (http://127.0.0.1:54324)
```

Si `supabase start` falla porque no existe la imagen de PostgREST, es la versión que la CLI copió del proyecto remoto en `supabase/.temp/rest-version`: borra ese archivo (es estado local) y la CLI usa la suya.

Toda tarea termina con `npm run lint`, `npm test` y `npm run build` sin errores (y `npm run test:e2e` si toca rutas, layouts o páginas). Si hay más de un condominio en `src/sites/`, ejecuta también el build y los E2E con cada `SITE_ID`. La primera vez, `npx playwright install chromium`.

### Tests

- **Unitarios junto al archivo:** `Rating.tsx` → `Rating.test.tsx` en la misma carpeta (Vitest + Testing Library, jsdom). Si se borra o copia un componente, su test va con él. Cubren `lib/` (las reglas de `lib/parking.ts` y las fechas de `lib/datetime.ts` sobre todo), componentes síncronos y la config.
- **E2E en `e2e/`:** Playwright contra el build de producción, en móvil (Pixel 7) y escritorio. Los Server Components `async` (páginas que llaman a `lib/data.ts`) solo se prueban aquí: Vitest no los soporta.
- **Sin depender de clases CSS:** verificar con roles, textos accesibles, `aria-*` o atributos `data-*`, nunca con clases de Tailwind; así un cambio visual no rompe tests.
- **Agnósticos al condominio:** nunca escribir textos de una comunidad en un test. Los E2E leen la config activa desde `e2e/site.ts` y `data.test.ts` usa `activeSite`; así pasan con cualquier `SITE_ID`. Los tests de reglas usan reglas propias, no las de la config.
- **E2E en modo demo:** `playwright.config.ts` y el CI levantan el build con `DEMO_MODE=true`. Móvil y escritorio corren en paralelo contra el mismo almacenamiento en memoria, por eso cada proyecto usa su propia vivienda y estacionamiento.
- **`src/sites/sites.test.ts`** valida **todos** los condominios registrados: URL, zona horaria IANA, colores hex y contraste WCAG AA de `theme` y `themeDark`, logos existentes, estacionamientos sin ids repetidos, reglas enteras y positivas, y datos demo coherentes (correos de dominio reservado). Es la red de seguridad al editar `config.ts` de una comunidad.
- **CI:** `.github/workflows/ci.yml` (GitHub Actions) corre lint + unitarios una vez, build + E2E por cada condominio de la matriz `site`, los tests de la base (`supabase db start` + `supabase test db`, con la versión de la CLI fijada en el workflow) y un job final `CI completo` que falla si algún job anterior falló o se omitió. La protección de `main` está versionada en `.github/rulesets/main.json` (el template copia el archivo, no la regla: se importa en cada repo en GitHub → Settings → Rules → Rulesets → Import a ruleset) y exige solo `Lint y tests unitarios` y `CI completo`, nombres que no cambian con la matriz: no renombrar esos jobs. Al agregar o quitar un condominio en `src/sites/`, actualiza la matriz. Con `CI=true`, Playwright no compila: usa el build del paso previo. Vercel no corre tests.

## Arquitectura

```text
src/app/            Rutas, layouts, metadatos y Server Actions. Único lugar que importa config y datos.
  (app)/            App de vecinos: layout con header (enlaces en escritorio, menú desplegable en celular), inicio y módulos.
    actions.ts      Server Actions (reservar, cancelar, módulos, perfil demo). Siempre validan sesión y permisos.
    administracion/ Encender o apagar módulos (comité, administración y super administrador).
    muro/           Muro: publicaciones (page.tsx), mantenedor de etiquetas (etiquetas/), aviso del próximo evento (proximo-evento/), fotos (fotos/[id]/route.ts), actions.ts y view.ts.
    visitas/        Registro de visitas: conserjería registra ingresos y salidas; el vecino ve las de su vivienda (view.ts). historial/: búsqueda por fechas.
    comunidad/      Directorio: contactos, cuenta del condominio, documentos e información útil.
    estacionamientos/  Página del módulo + view.ts (reservas → props de los componentes).
      ocupacion/    Ocupación: reservas de todos los vecinos (permiso `parking:view-all`: conserjería, administración y super administrador).
  ingresar/         Login: correo → código de 6 dígitos (loginAction). En modo demo solo enlaza a la app.
src/proxy.ts        Renueva la sesión de Supabase en cada petición (no protege rutas: eso lo hace getSession()).
  manifest.ts, icon.tsx, apple-icon.tsx   PWA instalable (ícono generado con los colores del tema).
src/components/
  layout/           AppHeader, AppNavigation (barra en escritorio / `MobileMenu` desplegable en celular, el patrón de noua e ica-cuts), DemoProfileSwitcher, AccountMenu, Container
  auth/             LoginForm
  parking/          SpotGrid, ReservationForm, ReservationList, AllReservationsList
  admin/            ModuleToggleList
  community/        ContactGroupList, BankAccountCard, LinkList
  visitors/         VisitorEntryForm, VisitorEntryList, IdScanner (QR de la cédula)
  wall/             WallComposer, PhotoPicker, WallPostCard (LikeButton, CommentForm, AuthorLine, WallPostMenu, AddPhotosForm, RemovePhotosForm, PhotoOrderForm), TagFilter, TagManager, UpcomingEventForm, UpcomingEventCard
  ui/               Piezas pequeñas (ButtonLink, Media, ImageGallery, ImageCarousel, ThemeToggle, icons)
  brand/            AppIconImage (ícono para ImageResponse)
src/lib/
  data.ts           Capa de acceso a datos: única puerta a viviendas, residentes y reservas; elige el almacenamiento
  store/            memory.ts (modo demo y tests) y supabase.ts (con la sesión del usuario), ambos `DataStore` (types.ts)
  supabase/         Cliente de servidor con las cookies de la sesión y lectura de las variables de entorno
  session.ts        Sesión: persona, vivienda activa y sus viviendas (Supabase o modo demo) y `getNow()`
  auth.ts           Pedir y verificar el código de ingreso, cerrar sesión (Supabase Auth)
  demo-mode.ts      `demoMode`: cuándo se usa el modo demo
  parking.ts        Reglas de reserva (funciones puras, sin I/O)
  roles.ts          Perfiles y permisos (`can(role, permission)`)
  features.ts       Módulos y secciones encendidos (`resolveToggles`), con la dependencia sección → módulo
  contact.ts        Enlaces tel: y WhatsApp desde un teléfono
  wall.ts           Reglas del muro: validar fotos por su contenido (tipo, dimensiones, peso), publicaciones, comentarios, etiquetas y próximo evento
  image-compress.ts Compresión de fotos en el navegador antes de subirlas (WebP, o JPEG en Safari)
  visitors.ts       Reglas del registro de visitas (validación, patente, reserva que ocupa la visita)
  rut.ts            RUT chileno: normalizar, validar el dígito verificador y formatear
  plate.ts          Patentes chilenas (AAAA-00, AA-0000; motos AAA-00, AA-000) y extranjeras
  notifications.ts  Contenido de los correos de la app (asunto, texto y HTML)
  email.ts          Envío por SMTP (nodemailer); en modo demo o sin SMTP no envía
  brand.ts          Archivos de /public como data URL para los íconos
  datetime.ts       Fechas en la zona horaria del condominio
  site.ts, navigation.ts, theme.ts, images.ts
src/sites/<id>/     config.ts (SiteConfig) + demo.ts (viviendas, residentes y directorio ficticios)
src/sites/seed.ts   Genera supabase/seed.sql desde los demo.ts (seed.test.ts verifica que esté al día)
private/<id>/       Datos reales que no van al repo público (ignorado por git): community.sql, directory.json, residents.json, la planilla original con su conversión y los .sql que generan `npm run db:directory` y `npm run db:residents`
src/types/          Contratos: site.ts (configuración), content.ts (datos de la comunidad), database.ts (generado de la base)
```

### Flujos que cruzan archivos

- **Condominio activo:** `src/sites/index.ts` registra las comunidades y resuelve `SITE_ID` (o `DEFAULT_SITE`); un `SITE_ID` inexistente lanza error. `lib/site.ts` expone su `config`.
- **Sesión:** `getSession()` (`lib/session.ts`, una vez por petición con `cache` de React) devuelve la persona, la vivienda activa (`null` para el personal sin vivienda) y todas sus viviendas. Con Supabase sale de `getCurrentMember()`: la cuenta que inició sesión (`getClaims()`) y su fila en `people` con sus `unit_members`; sin sesión redirige a `/ingresar`. Quien tiene varias viviendas elige una en el menú de la cuenta (cookie `active_unit`, validada contra las suyas). Toda lectura de sesión va dentro de un `<Suspense>`; las páginas quedan como Partial Prerender (encabezado estático, datos del vecino en streaming).
- **Modo demo:** `demoMode` (`lib/demo-mode.ts`) está activo en `npm run dev` y en los tests salvo con `DEMO_MODE=false`, y en producción solo con `DEMO_MODE=true`. `lib/data.ts` usa entonces el almacenamiento en memoria y `getSession()` lee las cookies `demo_unit` y `demo_role` (vivienda y perfil, elegidos en el panel "Demo" del header; para el personal se usa el usuario sin vivienda de ese perfil en `demo.ts`). El proxy no toca la sesión y `/ingresar` solo enlaza a la app.
- **Login:** `/ingresar` pide el correo y luego el código de 6 dígitos (`lib/auth.ts`: `signInWithOtp` + `verifyOtp`, sin contraseñas). El Auth Hook rechaza correos que no están en `people` y su mensaje se muestra tal cual. El correo usa `supabase/templates/codigo-acceso.html`, que en el proyecto remoto se copia en Authentication → Emails ("Magic link or OTP" y "Confirm sign up", el asunto que indica la plantilla; el nombre del condominio sale de `community_name`, que `requestLoginCode()` guarda en la cuenta al crearla; editarlas exige configurar un SMTP propio). `src/proxy.ts` renueva el token en cada petición. **`createSupabaseClient()` llama a `connection()`**: sin eso, el prefetch parcial intenta la consulta por adelantado y supabase-js falla con `Date.now()`.
- **Estacionamientos:** reglas en `config.parking.rules` (máx. horas, reservas vigentes por **vivienda**, días de anticipación, bloques). `validateReservation()` (`lib/parking.ts`) es la única fuente de las reglas: el formulario la usa para ofrecer solo opciones válidas y `reserveParkingSpot()` (`lib/data.ts`) la vuelve a aplicar al guardar (con Supabase, con las reservas de la vivienda más los horarios ocupados; si otro vecino gana la carrera, la restricción de exclusión responde `23P01` y se informa como estacionamiento tomado). **Privacidad:** el inicio y el formulario del vecino solo reciben `getBusySlots()` (horarios ocupados sin vivienda ni persona) y `getParkingReservations({ unitId })` de su vivienda; las reservas con quién las hizo solo se leen en la ocupación. Los estacionamientos `accessible` los puede tomar cualquiera, aceptando mover el vehículo. Cancelar una reserva futura la anula; una en curso se libera desde ahora. Las normas que el vecino debe leer antes de reservar (solo visitas, multas, tarjeta de estacionamiento) van en `config.parking.notices`; cada una tiene su `enabled` y se muestran juntas en "Antes de reservar".
- **Módulos encendidos:** un módulo se usa solo si está en `config.modules` (contratado, lo cambia quien mantiene la app) **y** `getEnabledModules()` (`lib/data.ts`) lo da por encendido. La navegación, el inicio, cada página y cada Server Action consultan `getEnabledModules()`; apagar un módulo conserva sus datos. Tras cambiarlo se usa `revalidatePath("/", "layout")`, no `refresh()`, porque también cambia la navegación del layout.
- **Secciones de un módulo:** partes que una comunidad puede no tener (hoy, en Comunidad: documentos e información útil) son `FeatureKey` con el mismo esquema: contratadas en `config.features` y encendidas con `getEnabledFeatures()`. Cada una depende de su módulo (`featureParents` en `lib/features.ts`): apagar el módulo las apaga y bloquea su interruptor, pero cada sección recuerda su propio estado. La regla vive solo en `resolveToggles()`; las Server Actions validan la clave con `isContractedToggle()`.
- **Permisos:** la UI oculta lo que el perfil no puede hacer, pero cada Server Action vuelve a llamar a `can()`. Un permiso nuevo se agrega en `Permission` y `grants` de `lib/roles.ts`.
- **Datos privados de la comunidad:** el repo es **público**. Nombres, teléfonos, viviendas del comité y la cuenta bancaria nunca van en `config.ts` ni en `demo.ts`: Con Supabase, `getCommunityDirectory()` los lee de las tablas `directory_*` (las ve el condominio; las mantienen comité, administración y super administrador). Se cargan al remoto desde `private/<SITE_ID>/directory.json` (ignorado por git) con `SITE_ID=<id> npm run db:directory`, que genera `private/<SITE_ID>/directory.sql` para pegar en el SQL Editor (reemplaza el directorio que haya; `buildDirectorySql()` en `src/sites/directory-sql.ts`, el mismo que agrega el directorio ficticio al seed). En modo demo se lee ese `.json` si existe y, si no (CI, la demo publicada), el directorio ficticio de `demo.ts`. `sites.test.ts` exige que el directorio demo use correos reservados, teléfonos `0000` y enlaces de `example.com`.
- **Carga inicial de un condominio:** la planilla de la administración se convierte a `private/<id>/residents.json` (formato `ResidentsImport`; la conversión depende de cada planilla y queda en `private/<id>/`, ej. `excel_to_residents.py` de Santa Herminia IV). `buildResidentsSql()` (`src/sites/residents-sql.ts`) normaliza RUT, correo, celular y patentes con las reglas de la app, descarta lo inválido con avisos que nombran a la persona por número y vivienda (nunca sus datos) y crea viviendas, estacionamientos (de `config.parking.spots`), personas, sus viviendas y patentes. Un correo repetido es un error: una persona con varias viviendas va en una sola entrada. Es solo la carga inicial: se detiene si el condominio ya tiene personas. Quien no tiene correo queda cargado pero no puede ingresar. El super administrador no necesita vivienda.
- **Base de datos (Supabase):** el esquema vive en `supabase/migrations/` y sus tests (pgTAP) en `supabase/tests/database/`. Un mismo proyecto sirve a varios condominios: todo lleva `community_id` (= `SITE_ID`). Personas (`people`, con su perfil de la app) aparte de viviendas (`units`); `unit_members` las relaciona (copropietario, cónyuge, arrendatario) y una persona puede estar en varias viviendas. `people` es además la lista de correos habilitados: el Auth Hook `hook_before_user_created` rechaza cualquier otro y un trigger vincula la cuenta nueva con su persona. **Privacidad en la base:** un vecino solo lee las reservas de su vivienda; los horarios ocupados salen de `parking_busy_slots()`, que no dice de quién son. Dos reservas no pueden cruzarse (restricción de exclusión). **Historial con plazo:** `purge_old_parking_reservations()` (pg_cron, diario) resume por vivienda y mes en `parking_usage_monthly` y borra las reservas con más de `community_settings.reservation_retention_months` meses. **Estacionamientos:** `parking_spots` (con `active` e `inactive_note` para mantenciones); toda reserva apunta a uno existente y solo se reserva uno activo. **Auditoría:** cada tabla editable tiene `created_at/created_by` y `updated_at/updated_by` (más `cancelled_by` en reservas), completados por trigger con la persona de la sesión (null = sistema); además `audit_log` guarda cada alta, cambio y borrado con los datos antes y después. Solo la leen administración y super administrador, y se borra pasado `audit_retention_months` (24 por defecto). Las tablas nuevas llevan las mismas columnas y triggers de auditoría (ver `visitor_entries` en la migración de visitas). **Visitas:** `visitor_entries` la ve la vivienda y el personal; la escribe el personal; se borra pasado `visitor_retention_months` (12) con `purge_old_visitor_entries()` (pg_cron). `cancel_parking_reservation()` acepta también al personal del condominio; `extend_visitor_stay()` (personal) extiende el plazo de una visita y `parking_busy_slots()` incluye las visitas vencidas que siguen dentro. Las reservas con `counts_toward_limit = false` (servicios) solo las crea el personal. **Muro:** `wall_tags`, `wall_posts` (borrador mientras `published_at` es null), `wall_photos` (`sort_order` único por publicación), `wall_likes`, `wall_comments` y `upcoming_events`, con RLS y auditoría (salvo los me gusta); fotos en el bucket privado `wall` con políticas en `storage.objects`. **Políticas `for all`:** un INSERT solo evalúa `with check`, así que debe repetir el perfil de `using` (ver `20261203000000_fix_insert_policies.sql`).
- **Horas:** el servidor corre en UTC. Las reservas se guardan en ISO UTC y se convierten con `zonedToUtc`/`localTime` usando `config.timeZone`. El formulario recibe `now` del servidor para que servidor y cliente calculen las mismas opciones.
- **Muro:** `/muro` muestra una grilla de tarjetas (`WallPostTile`: portada 16:9, etiqueta, título de 2 líneas, extracto de `config.wall.excerptLength` caracteres con "Ver más", fecha, me gusta y comentarios; alto fijo y el hover de `ProjectCard` de noua e ica-cuts con el color principal) de `config.wall.postsPerPage` por página (3 columnas en escritorio, 1 en celular), con filtro por etiqueta y paginador (`?etiqueta=…&pagina=…`); al tocar una se abre completa en `/muro/[id]` (`WallPostCard`, con `generateStaticParams` de marcador por Cache Components). Publicaciones con título, texto, fotos y etiqueta opcional (Navidad, Avisos…: mantenedor en `/muro/etiquetas` para quien publica: crear, renombrar, activar o desactivar y eliminar; desactivar las saca de las nuevas y eliminar deja sin etiqueta a sus publicaciones). Publican comité, encargado de eventos y administración (`wall:publish`); comentan y dan me gusta todos; borran su autor y la moderación (`wall:moderate`: comité y administración). **Editar** (`/muro/[id]/editar`): título, texto y etiqueta, solo su autor (la moderación borra pero no escribe a nombre de otro; las fotos no se editan); conserva una etiqueta ya desactivada. **Menú ⋮ de la publicación** (`WallPostMenu`): Editar, Agregar fotos, Ordenar fotos, Quitar fotos y Borrar publicación; solo muestra lo que el perfil puede hacer y cada opción abre su panel a lo ancho de la tarjeta. Agregar, ordenar y quitar fotos: su autor (si aún publica) o la moderación. **Quitar fotos** (ej: una familia pide sacar las de su hijo o hija): se marcan una o varias; `deleteWallPhotos()` borra primero los registros (RLS decide) y luego los archivos del bucket. **Agregar fotos** (ej: el autor olvidó una): hasta `maxPhotosPerPost`; se comprimen y suben de a una (`addWallPhotoAction`) después de la última (`nextPhotoSortOrder()`: al quitar fotos quedan huecos). **Ordenar fotos** (ej: se subieron desordenadas): con flechas subir/bajar (sirven con el dedo, el teclado y el lector de pantalla); la primera es la portada. Se guarda con `reorder_wall_photos()` en un solo `update`: la posición única de `wall_photos` es `deferrable` y se revisa al final de la sentencia, y `authenticated` solo puede actualizar `sort_order`. **Formato como en WhatsApp** en publicaciones y comentarios: `*negrita*` (también `**negrita**`, que llega al copiar de otro lado), `_cursiva_` y `~tachado~`; `lib/rich-text.ts` lo separa en trozos y `RichText` los pinta (nunca HTML); el extracto de la tarjeta va sin las marcas. Los comentarios se publican al tiro. El autor muestra solo su nombre corto (`shortName()`: primer nombre y primer apellido, sin la casa), un chip con su perfil y la hora; la base lo copia de la sesión (`set_wall_author()`), así nadie publica a nombre de otro y el vecino no necesita leer `people`. **Fotos:** `config.wall` fija cantidad, dimensión, peso y calidad. `WallComposer` comprime en el navegador (`lib/image-compress.ts`; al redibujar se pierden los metadatos, incluida la ubicación GPS), crea un borrador, sube las fotos de a una (`uploadWallPhotoAction`, `serverActions.bodySizeLimit` 3 MB) y publica; si algo falla, descarta el borrador. El servidor vuelve a validar cada foto por su contenido (`validatePhoto()`). Se guardan en el bucket privado `wall` (`<community_id>/<post_id>/<id>.webp`) y se sirven desde `/muro/fotos/[id]` con la sesión del usuario (`unoptimized` en `ImageAsset`: el optimizador de Next no tiene la sesión). **Próximo evento** (`/muro/proximo-evento`): aviso solo informativo en el inicio (fecha, lugar y enlace al formulario o grupo) hasta el día del evento; cada vecino lo puede ocultar (cookie `dismissed_events`).
- **Visitas:** conserjería registra el ingreso (vivienda, tipo, nombre, RUT validado, teléfono opcional, patente y dónde estaciona) y la salida. **Validación con zod** (`lib/visitors.ts`): el mismo esquema valida cada campo en el navegador (al salir de él y de nuevo al corregirlo, con borde rojo: `TextField`/`SelectField` de `components/ui/FormField.tsx` y el token `danger`) y el formulario completo en el servidor (`parseVisitorEntry()` devuelve el error de cada campo). La patente y el estacionamiento se validan aparte, siempre: en zod, una transformación del objeto no corre si otro campo falla. **Visitas frecuentes:** al salir de la patente o el RUT, `findVisitorAction` completa los datos de su último ingreso. **Escanear cédula** (sección `visitorsIdScan` de Visitas, apagable en Administración): `IdScanner` lee el QR con la cámara (BarcodeDetector o jsqr, en el celular y sin servicios externos; `Permissions-Policy: camera=(self)`) y `rutFromIdCardQr()` toma el RUT del enlace del Registro Civil (el QR no trae el nombre). **Historial** (`/visitas/historial`): fechas y búsqueda por patente, nombre, RUT o vivienda (`matchesVisitorQuery`, sin tildes); en "Dentro del condominio" hay un buscador para registrar salidas rápido. Si estaciona en uno de visitas con una reserva de esa vivienda en curso o que empieza dentro de una hora, `findReservationForVisitor()` la vincula; si no hay reserva, `visitorOccupancy()` registra la ocupación desde ahora y por `config.parking.rules.maxHours` (no se le pregunta a la visita cuánto se queda; si otra reserva empieza antes, termina ahí) como reserva de la vivienda a nombre de quien la registra, así se ve ocupado en el formulario, el inicio y la ocupación. En ambos casos, al registrar la salida se libera (`register_visitor_exit()` en la base, un solo paso). **Plazo:** `visitorStay()` marca cada visita que sigue dentro como vigente, por vencer (`config.visitors.warningMinutes` antes, para avisar a la vivienda) o vencida; conserjería ve el aviso (`StayAlert`) en el inicio y en Visitas, con las vencidas primero. Una visita vencida **no libera** su estacionamiento: `parking_busy_slots()` (y `overstaySlots()` en el modo demo) lo informa ocupado desde que venció hasta una hora más (`OVERSTAY_HOLD_MINUTES`), hasta que se registre la salida o se extienda. Multar o pedir que se retire lo decide la administración fuera de la app; conserjería y administración extienden el plazo (`config.visitors.extendHourOptions`) con una nota opcional que queda en la visita (`extend_visitor_stay()`; `extendedStay()` no pasa la siguiente reserva de ese estacionamiento). **Límite por vivienda:** la ocupación de una visita cuenta en `maxActivePerUnit`; la de un servicio no (`parking_reservations.counts_toward_limit`, `visitorKindCountsTowardLimit`), porque a veces deja el vehículo afuera de la casa. Si la vivienda ya llegó al límite, el formulario lo advierte y la visita entra igual (que una o dos viviendas no ocupen todos los estacionamientos sin que conserjería lo sepa). El vecino ve las visitas de su vivienda de los últimos 30 días, sin el RUT ni las notas, y el plazo de las que siguen dentro (con textos para él: si necesita más tiempo, lo pide a conserjería). El personal ve en el inicio cuántas visitas siguen dentro.
- **Conserjería y reservas:** con `parking:cancel-any` (conserjería, administración y super administrador), la ocupación permite liberar una reserva en curso (sin aviso: la visita pudo irse antes) y cancelar una futura con advertencia y motivo opcional; en ese caso se envía un correo a quien reservó (`reservationCancelledByStaffEmail()` + `sendEmail()`). Si el correo no sale (modo demo, sin SMTP o error), el mensaje le pide a conserjería avisar por otro medio.
- **Formularios:** Server Action + `useActionState`. `ReservationForm` envía con `startTransition` para evitar el reinicio automático de React 19 (dejaba marcada una opción ya ocupada); sin JavaScript, `action` sigue funcionando. Tras mutar se llama a `refresh()`.
- **Tema:** `config.theme`/`themeDark` → `themeToCssVars()` → variables `--brand-*` en `<html>` → `globals.css` → tokens de Tailwind. Un color nuevo requiere tocar `ThemeColors`, `theme.ts`, los dos bloques `--palette-*` de `globals.css` y cada `config.ts`.
- **Modo oscuro:** solo si la comunidad define `themeDark`. `themeInitScript` aplica `.dark` antes de pintar y `ThemeToggle` lo cambia.
- **PWA:** `manifest.ts` e íconos salen de la config: con `branding.mark` (PNG blanco con transparencia) el ícono muestra el símbolo; sin él, las iniciales. El header usa el mismo símbolo teñido con `bg-primary` vía `mask-image`. `publicFileAsDataUrl()` usa `"use cache"` para que los íconos se generen en el build. `viewportFit: "cover"` + `env(safe-area-inset-*)` en el header y al final del contenido para el notch y el indicador de inicio del iPhone. La app es privada: `robots.ts` y la metadata piden `noindex`.
- **Imágenes:** `scripts/generate-image-placeholders.mjs` genera `src/generated/image-placeholders.json` desde `public/images` (si existe) y `withPlaceholder()` lo aplica. `ImageGallery` muestra las fotos del muro; `Media` e `ImageCarousel` siguen disponibles.

### Reglas que no se rompen

1. **Componentes agnósticos al condominio.** Los componentes reciben todo por props y nunca importan `@/lib/site`, `@/lib/data` ni `@/sites`. El cableado se hace en `src/app/`.
2. **Contenido solo vía `src/lib/data.ts`.** Páginas y Server Actions llaman a `getParkingReservations()`, `reserveParkingSpot()`, `getUnits()`, etc. Para pasar a la base de datos se reescribe el cuerpo de esas funciones manteniendo la firma (o se agregan nuevas), no se lee la base de datos desde componentes.
3. **Una sola fuente por dato.** Identidad, colores, módulos activos, etiquetas y reglas viven en `config.ts`; las reglas de negocio, en `lib/parking.ts` (y equivalentes por módulo). No duplicar entre ambos ni escribir textos de negocio en componentes.
4. **Vocabulario en inglés en código, etiquetas en config.** En código: `parking`, `units`, `residents`. Lo visible sale de `config.labels` o de textos en español en `src/app/`.
5. **Colores por tokens.** Usa las clases del tema (`bg-primary`, `text-primary-foreground`, `bg-accent`, `bg-surface`, `text-muted`, `border-border`, `bg-background`, `text-foreground`). Nunca colores hex ni paletas de Tailwind fijas (`bg-gray-100`) en componentes; el mismo componente debe verse bien en modo claro y oscuro y con la paleta de cualquier condominio.
6. **Tipos primero.** Un campo nuevo se agrega en `src/types/` antes de usarlo; si es obligatorio, actualiza todos los condominios de `src/sites/`.
7. **Reutilizar antes de crear, solo código vigente.** Antes de crear un componente, util o icono, buscar en `components/ui/`, `components/sections/`, `components/ui/icons.tsx` y `lib/`. Reutilizar solo lo que está en uso por rutas activas y no es una versión antigua de algo que ya tiene reemplazo.
8. **Estilos sin forzar.** Sin `!important` ni el modificador `!` de Tailwind: si una clase no aplica, resolverlo con el orden, la composición de props o la especificidad. No crear alias de tokens (`--mi-azul: var(--color-primary)`) ni clases con `@apply` para un solo componente; un estilo compartido solo se justifica si se repite en varios componentes y no existe ya como token o componente. Sin Sass/SCSS: Tailwind 4 no está pensado para preprocesadores; para CSS que no cabe en clases (keyframes, selectores complejos) usar un `.module.css` junto al componente con las `var(--…)` del tema.
9. **Componente de referencia.** Para un componente nuevo, seguir el patrón de `components/parking/ReservationList.tsx` + su test (props tipadas y ya formateadas, tokens del tema, Server Action recibida por props, test junto al archivo).
10. **Las reglas se validan en el servidor.** La UI puede ofrecer solo opciones válidas, pero cada Server Action vuelve a validar sesión y reglas. Las reglas viven en funciones puras con tests.

## Next.js 16: particularidades de este proyecto

Esta versión difiere de lo que suele conocerse de Next.js; consulta `node_modules/next/dist/docs/` ante cualquier duda (ver AGENTS.md).

- **Cache Components está activo.** Las funciones de `lib/data.ts` no usan `"use cache"`: leen con la sesión de cada usuario (RLS), así que son siempre de la petición (`connection()` en el cliente de Supabase). Valores inestables (`new Date()`, `Math.random()`) en render requieren `"use cache"` + `cacheLife`, `await connection()` o un componente cliente.
- **No usar** `export const dynamic`, `revalidate`, `dynamicParams`, `fetchCache` ni `runtime`: no existen con Cache Components.
- **Rutas dinámicas:** `generateStaticParams` debe devolver al menos un parámetro . `params` es una Promise: `const { slug } = await props.params`.
- **Tipos de rutas globales:** `PageProps<"/ruta/[param]">` y `LayoutProps<"/">` no se importan; se generan con `next dev`, `next build` o `next typegen`.
- **Datos por usuario (sesión):** leer `cookies()`/`headers()` fuera de los scopes con `"use cache"` y pasar los valores como argumento; envolver lo dinámico en `<Suspense>`. Revisar `02-guides/authentication-with-cache-components.md` en la doc local.
- **Server Components por defecto.** `"use client"` solo para interactividad (ej: `MobileMenu`), lo más abajo posible en el árbol.

## Cómo crecer

| Necesidad | Cómo hacerlo |
| --- | --- |
| Otro condominio | Carpeta `src/sites/<id>/` con `config.ts` y `demo.ts`, entrada en `sites` de `src/sites/index.ts`, agregarlo a la matriz `site` del CI y desplegar con `SITE_ID=<id>`. En el remoto, por el SQL Editor y en este orden: crear el condominio (`private/<id>/community.sql`: fila en `communities` y `community_settings`; el seed nunca se aplica al remoto), la carga inicial (`npm run db:residents`) y el directorio (`npm run db:directory`). |
| Nuevo módulo (muro, eventos, mantención) | Tipos en `types/content.ts` → reglas puras en `lib/<modulo>.ts` con tests → funciones en `lib/data.ts` → componentes en `components/<modulo>/` → clave en `ModuleKey`, `modules` y `labels` → página en `(app)/<ruta>/` con `notFound()` si no está contratado y aviso si está apagado (`getEnabledModules()`) → descripción en `moduleDescriptions` de `(app)/administracion/page.tsx` → `moduleHrefs` e ícono en `lib/navigation.ts`. |
| Dato nuevo en la base | Migración en `supabase/migrations/` (con RLS y en el arreglo de auditoría) + test pgTAP → `npm run db:types` → método en `DataStore` (`lib/store/types.ts`) implementado en `memory.ts` y `supabase.ts` → función en `lib/data.ts`. Si el modo demo lo necesita, datos en `demo.ts` y `npm run db:seed`. |
| Sección que alguna comunidad no tiene | Clave en `FeatureKey` → módulo padre en `featureParents` (`lib/features.ts`) → valor en `features` de cada `config.ts` → nombre y descripción en `features` de `(app)/administracion/page.tsx` → mostrarla solo si `getEnabledFeatures()` la da encendida. |
| Recurso externo (script, iframe, API) | Agregar el dominio a la directiva de `contentSecurityPolicy` en `next.config.ts`. |

## Variables de entorno y secretos

- Documentar cada variable en `.env.example` (sí se versiona; `.env*` está ignorado salvo ese archivo).
- Nunca commitear secretos. Variables expuestas al cliente solo con prefijo `NEXT_PUBLIC_` y solo si son públicas por naturaleza.
- `SITE_ID` elige el condominio. `DEMO_MODE=true` activa el modo demo en un build de producción (E2E, vistas previas, la demo publicada); `DEMO_MODE=false` lo apaga en `npm run dev` para probar contra Supabase local. Nunca activarlo en el sitio real.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` y `EMAIL_FROM_ADDRESS`: correos de la app (puede ser el mismo Gmail de Supabase Auth). En local, el Mailpit de Supabase (`127.0.0.1:54325`). Sin ellos no se envían correos.
- `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: públicas por diseño (la privacidad la da RLS). La app nunca usa `SUPABASE_SECRET_KEY` para leer datos de vecinos: saltaría RLS.

## Calidad mínima

- **Accesibilidad:** HTML semántico, `alt` descriptivo en imágenes informativas, `aria-label` en botones de solo icono, foco visible, navegación por teclado, contraste suficiente con los colores del tema.
- **Responsive / mobile-first:** revisar en móvil antes que en escritorio.
- **Imágenes:** siempre vía `next/image` (componente `Media`), con `sizes` correcto; `priority` solo en la imagen principal visible al cargar.
- **SEO:** cada página con título propio y canonical; `site.url` con el dominio real antes de publicar.
- **Contenido:** los datos de `demo.ts` son ficticios (correos `.invalid`) y solo existen en modo demo; no publicarlos como reales.
- **Privacidad:** es una app privada de vecinos: `noindex`, sin datos personales en URLs ni logs.

## Convenciones de código

- TypeScript estricto, sin `any`. Tipos de dominio en `src/types/`, props tipadas con `type Props`.
- Exports nombrados para componentes (`export function HeroSection`); `export default` solo donde Next.js lo exige (pages, layouts, robots, sitemap).
- Alias `@/` para imports desde `src/`.
- **Idioma:** el código va en inglés (identificadores, archivos, carpetas, ids de `src/sites/`). En español: lo que ve el cliente final (textos de UI, contenido, metadatos SEO, URL como `/estacionamientos` e `/ingresar`) y lo dirigido a desarrolladores (comentarios, mensajes de error, logs y documentación).
- **Comentarios:** breves y solo cuando explican el porqué o el negocio detrás del código. No se comenta qué hace el código.
  - Siempre con la sintaxis de [Better Comments](https://marketplace.visualstudio.com/items?itemName=aaron-bond.better-comments): `// *` destacado, `// !` alerta, `// ?` duda, `// TODO` pendiente. En JSX: `{/* * … */}`; en CSS: `/* * … */`.
  - Si ocupa más de una línea va en bloque `/** … */`, con el tag en cada línea:
    ```ts
    /**
     * ! Next.js renderiza not-found en streaming: la primera visita responde 200
     * ! aunque el trabajo no exista, por eso se verifica el noindex y no el código HTTP.
     */
    ```
  - Los comentarios existentes se migran a esta sintaxis solo cuando se toca ese archivo.
- **Dependencias:** agregar o quitar solo con `npm install <paquete>` / `npm uninstall <paquete>`, sin editar `package.json` a mano, para que `package-lock.json` quede consistente.
- Commits pequeños y descriptivos; no commitear sin que `npm run build` pase.
- **Mensajes de commit con [Conventional Commits](https://www.conventionalcommits.org/es/):** `<type>(<scope opcional>): <qué se hizo>`. El `type` va en inglés y en minúscula; la descripción, en español, en presente o imperativo, sin punto final y en menos de 72 caracteres. Si hace falta más detalle, va en el cuerpo, separado por una línea en blanco.
  - Tipos: `feat` (funcionalidad nueva), `fix` (corrección), `style` (cambios visuales o de formato sin cambiar la lógica), `refactor`, `perf`, `test`, `docs`, `build` (dependencias, Next.js, Node), `ci` (GitHub Actions, rulesets) y `chore` (mantención, contenido, imágenes).
  - Scope opcional: el área tocada, por ejemplo `header`, `navegacion`, `estacionamientos`, `pwa`, `datos`, `e2e`.
  - Ejemplos: `feat(tema): agrega modo oscuro con botón sol/luna`, `fix(galeria): bloquea el scroll de la página con el visor abierto`.
  - Un cambio que rompe compatibilidad lleva `!` tras el tipo (`feat!: …`) y un pie `BREAKING CHANGE: …`.
