# Plataforma

Parte de la [documentación de arquitectura](arquitectura.md). Lo que comparten todos los módulos: sesión, ingreso, permisos, módulos encendidos, navegación, tema y modo mantención.

## Condominio activo

`src/sites/index.ts` registra las comunidades y resuelve `SITE_ID` (o `DEFAULT_SITE`); un `SITE_ID` inexistente lanza error. `lib/site.ts` expone su `config`.

## Capa de proveedor

La app depende de contratos propios, no de Supabase. `lib/provider.ts` es el único lugar que elige el proveedor: en memoria en el modo demo y Supabase en lo demás.

`Pantallas y acciones → lib/data.ts, lib/auth.ts → provider → providers/supabase/ o memoria`

| Contrato                          | Qué hace                                                                       | Con qué permisos                              |
| --------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------- |
| `DataStore` (`store/types.ts`)    | Todos los datos                                                                | La sesión de quien pide: decide la base (RLS) |
| `SystemTasks` (`system-types.ts`) | Huella del conserje, fotos vencidas y archivos sin registro, avisos al celular | Todos (clave secreta), sin sesión             |
| `AuthProvider` (`auth-types.ts`)  | Código al correo, passkeys, app de códigos y sesión                            | La sesión de la petición                      |
| `UserFiles` (`files-types.ts`)    | Subir, ver y borrar archivos. La usa el almacén del proveedor, no las páginas  | La sesión de quien pide                       |

**Reglas:**

- **El proveedor se elige completo**, nunca por piezas: los permisos de los datos y de los archivos dependen de saber quién inició sesión, y eso lo dice el login. Mezclar dos (ej: login de uno y base de otro) exige pasarle esa identidad a la base.
- **`SystemTasks` no crece por comodidad:** solo lo que corre sin sesión. Lo que lee una página va en `DataStore`. `server-only` impide que llegue al navegador.
- **El proveedor informa el motivo y la app pone el texto** (`AuthFailureReason` → `lib/auth.ts`), así los mensajes no cambian con él.
- **ESLint lo exige** (`no-restricted-imports` y, para `import("…")`, `require("…")` y los tipos `import("…")`, `no-restricted-syntax`; ambas en `eslint.config.mjs`): fuera de `lib/providers/` nadie importa el SDK, los archivos de un proveedor ni `types/database.ts`. Hay dos excepciones: `lib/provider.ts`, que lo elige, y `src/proxy.ts`, solo para `session-refresh.ts`: corre en cada petición y no debe cargar el resto. Los scripts de `scripts/`, que se ejecutan a mano, sí usan Supabase directo.

**Agregar otro proveedor** (ej: Postgres y cuentas en AWS):

1. Crear `lib/providers/<nombre>/` con los contratos de `Provider` y su renovación de sesión.
2. Elegirlo en `lib/provider.ts` y en `src/proxy.ts`, con sus variables en `.env.example`.
3. **La base:** las tablas, las reglas y RLS son Postgres estándar, pero las migraciones usan lo propio de Supabase: `auth.uid()` y `auth.jwt()` (quién pide), los roles `authenticated` y `service_role`, las tablas de `storage` (permisos de los archivos y archivos sin registro), `pg_cron`, `pg_net` y Vault. Cada una necesita su equivalente. Un proveedor que no sea Postgres obliga a reescribir esas reglas.
4. **Las cuentas:** nadie pierde sus datos, porque la cuenta nueva se vincula a su persona por el correo (`link_person_to_auth_user()`), pero solo si `people.auth_user_id` está vacío: hay que vaciarlo al migrar. Además, probablemente cada persona registre de nuevo su passkey y su app de códigos.
5. Cambiar los límites del plan (`lib/cloud-usage.ts`) y sumar el proveedor al aviso de privacidad (`lib/privacy.ts`, con versión nueva).
6. Correr los E2E `@critico` contra él: prueban lo que el modo demo no ve.

## Sesión

`getSession()` (`lib/session.ts`, una vez por petición con `cache` de React) devuelve la persona, la vivienda activa (`null` para el personal sin vivienda) y todas sus viviendas. Con Supabase sale de `getCurrentMember()`: la cuenta que inició sesión (`getClaims()`) y su fila en `people` con sus `unit_members`; sin sesión redirige a `/ingresar` y, si no leyó el aviso de privacidad vigente, a `/ingresar/privacidad` (esa pantalla y su acción usan `getSessionForPrivacyNotice()`, que no lo exige). Quien tiene varias viviendas elige una en el menú de la cuenta (cookie `active_unit`, validada contra las suyas). Toda lectura de sesión va dentro de un `<Suspense>`; las páginas quedan como Partial Prerender (encabezado estático, datos del vecino en streaming). El `fallback` de cada página es su esqueleto armado con `components/ui/Skeleton.tsx` (`SkeletonPage`, `SkeletonSection`, `SkeletonList`, `SkeletonForm`, `SkeletonGrid`), que imita su forma; nunca un rectángulo suelto.

**Filtros y paginadores** que solo cambian la URL de la misma página (ej: etiquetas y páginas del muro) no vuelven a mostrar ese esqueleto (Next deja el contenido anterior hasta que llegan los datos): se envuelven en `PendingNavigation`, con `PendingLink` en los enlaces y `PendingContent` en el contenido, que muestra su esqueleto mientras carga y marca de inmediato el filtro tocado.

## Modo demo

`demoMode` (`lib/demo-mode.ts`) está activo en `npm run dev` y en los tests salvo con `DEMO_MODE=false`, y en producción solo con `DEMO_MODE=true`. `lib/provider.ts` elige entonces el almacenamiento en memoria y `getSession()` lee las cookies `demo_unit` y `demo_role` (vivienda y perfil, elegidos en el panel "Demo" del header; para el personal se usa el usuario sin vivienda de ese perfil en `demo.ts`). El proxy no toca la sesión y `/ingresar` solo enlaza a la app.

## Login

`/ingresar` muestra arriba el símbolo y el nombre completo de la comunidad (`config.kind` y `config.name`, "Condominio Santa Herminia IV", `fullCommunityName()`, que usa también el PDF del certificado), pide el correo (si está mal escrito, borde rojo y el error bajo el campo, con la regla de `normalizeEmail`; el error del servidor, ej: correo no habilitado, va en el mismo lugar) y luego el código de 6 dígitos (`lib/auth.ts` valida y pone los mensajes; `signInWithOtp` + `verifyOtp` en `lib/providers/supabase/auth.ts`; sin contraseñas). El Auth Hook rechaza correos que no están en `people` y su mensaje se muestra tal cual. El correo usa `supabase/templates/codigo-acceso.html` (un correo no puede tener un botón "Copiar": sin JavaScript; el código se selecciona entero con un toque, `user-select: all`), que en el proyecto remoto se copia en Authentication → Emails ("Magic link or OTP" y "Confirm sign up", el asunto que indica la plantilla; el nombre del condominio sale de `community_name`, que `requestLoginCode()` guarda en la cuenta al crearla; editarlas exige configurar un SMTP propio). `src/proxy.ts` renueva el token en cada petición (`refreshSession()`, en `lib/providers/supabase/session-refresh.ts`). **`createSupabaseClient()` llama a `connection()`**: sin eso, el prefetch parcial intenta la consulta por adelantado y supabase-js falla con `Date.now()`.

## Ingreso seguro

**Ingreso seguro** (secciones `loginPasskey` y `loginTotp`, sin módulo padre, parten apagadas y solo las enciende el super administrador en Administración → Ingreso, permiso `security:manage`; en Administración y en Mi Perfil se muestran igual: ícono en un círculo, el nombre ("Ingreso con huella o Face ID", "App de códigos") y debajo, más chico, su nombre técnico (Passkey, Segundo factor), `subtitle` en `toggles.ts`; el código al correo siempre sigue disponible).

**Passkey** (huella o Face ID): cada persona la registra en Mi Perfil → Seguridad del ingreso (una por dispositivo: el navegador guarda el id de la que registró, `device-passkeys.ts`, para marcar "Este dispositivo" y no ofrecer agregar otra, que rechazaría; los errores del registro salen como notificación; quitarla pide confirmar, con el aviso de las demás confirmaciones, y en el dispositivo donde se registró avisa al gestor de contraseñas para que no la siga ofreciendo: `forgetDevicePasskey()`, si el navegador lo permite; no cubre las registradas antes de guardar ese dato, las quitadas desde otro dispositivo ni las borradas con "Restablecer ingreso seguro", que el celular puede seguir ofreciendo) y entra con "Entrar con huella o Face ID", sin el correo. La ceremonia la hace el navegador y el desafío y la verificación, el servidor, en dos pasos con Server Actions (`supabase.auth.passkey.*` en `lib/providers/supabase/auth.ts`; la conversión del JSON de WebAuthn, sin dependencias, en `lib/webauthn.ts`), así la sesión queda en las cookies como con el código.

**Una passkey sirve solo en su dominio** (`rp_id`): las registradas en un dominio de prueba no sirven en el `.cl`.

**App de códigos** (TOTP, Google Authenticator u otra): segundo factor opcional; se activa en Mi Perfil (QR y primer código) y después del código del correo `/ingresar/codigo-app` pide el de la app. Conserjería no la usa (`canUseTotp()`: su cuenta es compartida). La passkey basta sola: no pide la app.

**Con ambas activas**, Supabase exige una sesión verificada con la app (`aal2`) para agregar o quitar passkeys; quien entró con la passkey tiene `aal1`, así que Mi Perfil le pide antes el código de la app (`passkeysNeedTotp()` en `lib/auth.ts`, `confirmAction` de `PasskeyManager`).

**En la base**, `session_verified()` es falso si la persona activó la app y la sesión no la verificó (`aal1` sin passkey en `amr`), y los helpers de sesión (`current_person_id()`, `has_any_role()`…) lo exigen: una sesión con solo el correo no lee nada, ni llamando a la API. `getSession()` la manda a `/ingresar/codigo-app` (`secondFactorPending()`).

**Perdió el celular:** "Restablecer ingreso seguro" en el menú ⋮ de la persona (Vecinos para la administración, que restablece a los vecinos; también Personal para el super administrador, que restablece a todos: `canResetSecureLogin()` y en la base `can_reset_secure_login()`); `reset_secure_login()` borra su app y sus passkeys, lo deja en la auditoría (`secure_login`) y le llega un correo (`secureLoginResetEmail()`). En el modo demo no hay cuentas: la sección lo dice.

**Apagarlas** no borra nada: cada persona vuelve al código del correo y, al encenderlas de nuevo, su passkey o su app vuelven a funcionar sin configurar nada. Por eso, antes de apagarlas, el interruptor pide confirmar con cuántas personas la usan (`confirmOff` de `ModuleToggleList`, `secureLoginOffNotice()` en `lib/residents.ts`, `secure_login_usage()` en la base, solo para el super administrador). La auditoría redacta cada cambio de interruptor como "encendió" o "apagó" con su nombre (`toggleChanges()` en `lib/audit.ts`).

**Supabase:** local, `passkey`, `webauthn` (`rp_id` `localhost`, puertos 3000, 3100 y 3101) y `mfa.totp` en `supabase/config.jsonc`; en el remoto, activarlos en el panel (Authentication) con el dominio real antes de encender las secciones.

**Cambio de dominio** (ej: del de Vercel al `.cl`): las passkeys del dominio anterior no sirven en el nuevo y no se trasladan (la app de códigos no depende del dominio y sigue igual). En orden:

1. el super administrador apaga "Ingreso con huella o Face ID"; 2) cada persona borra su passkey antigua en Mi Perfil (no usar "Restablecer ingreso seguro": borra también la app de códigos); 3) en el panel de Supabase se cambia el Relying Party ID al dominio nuevo y sus orígenes permitidos; 4) se vuelve a encender y cada persona registra una passkey nueva. Mientras tanto, todos entran con el código del correo.

## Permisos

La UI oculta lo que el perfil no puede hacer, pero cada Server Action vuelve a llamar a `can()`. Un permiso nuevo se agrega en `Permission` y `grants` de `lib/roles.ts`.

## Nombres

De los vecinos se muestra el **nombre corto** (`shortName()` en `lib/wall.ts`: primer nombre y primer apellido): encomiendas, muro, ocupación de estacionamientos, solicitudes, notificaciones y el menú de la cuenta. Al elegir a alguien de una casa, `householdName()` (`lib/residents.ts`) vuelve al completo si otra persona de esa casa tiene el mismo nombre corto (ej: padre e hijo). El **nombre completo** queda donde identifica a la persona: certificado de residencia, Vecinos, Equipo, Mi Perfil, auditoría, los correos a la administración, el registro de visitas y, en Encomiendas, el nombre de la etiqueta que no es de la casa y la persona autorizada, que se compara con su documento.

## Módulos encendidos

Un módulo se usa solo si está en `config.modules` (contratado, lo cambia quien mantiene la app) **y** `getEnabledModules()` (`lib/data.ts`) lo da por encendido. La navegación, el inicio, cada página y cada Server Action consultan `getEnabledModules()`; apagar un módulo conserva sus datos. Tras cambiarlo se usa `revalidatePath("/", "layout")`, no `refresh()`, porque también cambia la navegación del layout. `/administracion` va en grupos ordenados por uso, cada uno en una tarjeta (`CollapsiblePanel`) que se contrae con un chevron (`<details>`; cerrada, dice qué secciones tiene) y que el navegador recuerda cerrada como las preferencias de la barra lateral (`data-closed-panels` en `<html>` con `panelInitScript` antes de pintar, y localStorage; `lib/collapsible-panels.ts`): **Día a día** (lo que espera respuesta primero: visitas frecuentes por aprobar, luego vecinos, o patentes para el comité, y conserjes)

**Configuración** (módulos; comité, directorio y equipo, juntos porque definen quién es quién y se arman al comenzar; avisos, ingreso, privacidad y auditoría), que se toca una vez, y, solo para el super administrador, **Plan y mantención** (modo mantención, que se usa más veces, módulos contratados, que se tocan al comienzo, y almacenamiento, que solo se mira); cada perfil ve solo lo suyo y un grupo vacío no se muestra. Una sección nueva va en el grupo y el lugar que le corresponda por uso. Las secciones de cada módulo van en un desplegable (`ModuleToggleList`, `<details>`) que parte cerrado, salvo que tenga algo pendiente; el correo del comité va bajo el interruptor "Copia al comité". Si la copia está encendida y no hay correo, un aviso arriba lo dice (`DismissibleNotice`: la X lo oculta hasta cerrar la pestaña, con `sessionStorage`, y desaparece solo al guardar el correo).

## Secciones de un módulo

Partes que una comunidad puede no tener (hoy, en Comunidad: documentos e información útil) son `FeatureKey` con el mismo esquema: contratadas en `config.features` y encendidas con `getEnabledFeatures()`. Cada una depende de su módulo (`featureParents` en `lib/features.ts`): apagar el módulo las apaga y bloquea su interruptor, pero cada sección recuerda su propio estado. La regla vive solo en `resolveToggles()`; las Server Actions validan la clave con `isContractedToggle()`. Una sección que además necesita otra encendida (sin ser su padre) va en `featureRequires`: hoy, la huella de cada conserje necesita al conserje de turno.

**Secciones que parten apagadas** (`optInFeatures`, hoy `communityCommitteeEdits`, `committeeVehicles`, `contactChangeConcierge`, `conciergeShift`, `conciergeOnDuty`, `conciergeCommitteeManage`, `conciergeWall` y `conciergeMaintenance`): aunque estén contratadas, se encienden a propósito y se guardan en `community_settings.enabled_toggles` (la base repite la lista en `set_toggle_enabled()`).

**Quién enciende cada interruptor:** `togglePermission()`; por defecto la gestión (`modules:manage`), pero lo que da permisos al comité solo la administración (`directory:manage`), y el comité ni lo ve.

**Ojo:** un componente cliente que lee la URL (`usePathname`) va dentro de un `<Suspense>`, también en un `fallback`: si no, tras `revalidatePath("/", "layout")` (al encender un módulo) las rutas con parámetros (`/muro/[id]`) no regeneran su esqueleto y no cargan.

## Lo que ve la caseta

El muro y las solicitudes son espacios de la comunidad donde puede haber comentarios sobre el propio personal, y a la caseta no le aportan: la cuenta de conserjería los ve solo si la administración enciende "Conserjería ve el muro" (`conciergeWall`) o "Conserjería ve las solicitudes" (`conciergeMaintenance`), secciones de esos módulos que parten apagadas. `visibleModules()` (`lib/features.ts`) aplica la regla (y deja solo muro, avisos y comunidad al dueño que arrendó su casa, ver [administracion.md](modulos/administracion.md)) y `getVisibleModules()` (`lib/session.ts`) la usan la navegación, las páginas y las Server Actions en vez de `getEnabledModules()`, que queda para Administración (el estado de cada interruptor). En la base, `notify_wall_post()` no le avisa de publicaciones nuevas sin `conciergeWall`.

## Navegación

`buildNavigation()` arma los destinos (inicio, módulos encendidos y Administración). Al cargar, mientras se sabe el perfil, va su esqueleto (`NavigationSkeleton`), nunca un menú provisorio: mostraría opciones que después cambian.

**El orden es por perfil**, lo más usado primero (`moduleOrders` y `navAudience()` en `lib/navigation.ts`): la caseta parte con Visitas y Estacionamientos; los vecinos, el comité y el encargado de eventos, con Estacionamientos y Visitas; la administración y el super administrador, con Avisos y Encomiendas. En todos, Visitas va junto a Estacionamientos, luego van Muro, Solicitudes y Comunidad, y al final Indicadores (justo sobre Administración, o último si no la tiene) y el layout los muestra de dos formas.

En **computador**, una barra lateral fija bajo el header, un panel con el color de superficie y sin borde (el borde del header aparece solo con scroll), que cada persona pone a la izquierda o a la derecha en Mi Perfil (`NavSideToggle`) y comprime a solo íconos con el botón ☰ del header (`NavCollapseToggle`, junto a la barra; comprimida, el nombre de cada destino sale al pasar el mouse y sigue siendo su nombre accesible). La opción actual lleva un tono claro del color principal (`bg-primary/12`), no el relleno de un botón. Ambas preferencias quedan en su navegador como el modo oscuro: `navInitScript` pone `data-nav-side` y `data-nav-collapsed` en `<html>` antes de pintar, `components/layout/root-preference.ts` las lee y guarda, y la barra usa las variantes `in-data-[nav-side=right]:` e `in-data-[nav-collapsed=true]:`.

En **celular**, una barra inferior al alcance del pulgar con espacio para el indicador de inicio del iPhone, **sin Inicio** (se llega tocando el logo del header; `bottomNavigation()`), así ese lugar queda para un módulo; si los destinos no caben, los primeros quedan en la barra y el resto en "Más". Un nombre que no cabe en la pestaña ("Estacionamientos") muestra su nombre corto (`moduleShortLabels` en `lib/navigation.ts`: "Estacionar"), según el ancho real de la pestaña (consulta de contenedor); el completo vuelve cuando cabe (tablet) y sigue siendo el nombre accesible. El nombre corto es una decisión de diseño de la app, no de cada condominio. Así caben los módulos que vienen (ej: Avisos).

## Formularios y notificaciones

Server Action + `useActionState`, que devuelve `ActionResult` (`ui/action-result.ts`: el tipo único de resultado; `FormState`, `ReservationFormState`… son alias).

**Toda acción que crea, cambia o borra algo devuelve un mensaje con el dato** ("Patente BBCC-12 agregada.", "Comentario borrado.", "Reserva cancelada: …"). El éxito sale como **notificación**, sin punto final (`toastText()` en `notify`, que lo quita en un solo lugar) y con mensajes cortos que quepan en una línea del celular (Sonner, `ui/Toaster.tsx` en el layout raíz con los tokens del tema; la app solo usa `notify` de `ui/notify.ts`, nunca la librería); el error queda junto al formulario (`FormMessage`: alerta en rojo, `danger`; `variant="boxed"` sobre una lista, `reserveSpace` para que el botón no salte) y el progreso ("Subiendo foto 1 de 2…") también. Un botón suelto (cancelar, borrar, reactivar) va en `ActionForm`, que notifica éxito y error y deshabilita el botón mientras la acción responde (dos toques seguidos la enviarían dos veces); con `quiet`, el éxito solo se anuncia al lector de pantalla, cuando el cambio ya se ve (subir o bajar).

**Si el formulario desaparece con el éxito** (la fila borrada, la persona que se muda), usar `useResultAction`: notifica al responder; un efecto ya no correría. Con el éxito también cierra el panel que contiene el formulario, aunque la página lo vuelva a crear con los datos nuevos (`key`), y cuida el foco (`keepFocus()` en `ui/keep-focus.ts`): si el botón desaparece, pasa a la sección donde estaba y no al inicio de la página. Los avisos que se ocultan con una X (`useDismissed`) hacen lo mismo.

**Guardar siempre se nota**, además de la notificación. Según el caso:

- **Crear algo de una lista** ("+ Agregar…", "+ Nueva publicación", "+ Patente nueva"): el formulario se cierra y, al reabrirlo, parte en blanco. Los campos con su propio estado (fecha, hora, texto con formato) no se vacían solos: van en un contenedor con `key={useSavedCount(state)}`, y el `FormMessage` fuera de él y siempre montado (si se vuelve a crear, no cierra el panel).
- **Editar algo** (menú ⋮ o "Editar"): se cierra y se ve el dato nuevo.
- **Ajustes** (plazos, cargos, correo del comité, turnos…), que no tienen una lista a la que volver: `useSettingsForm` + `SettingsButton`. La pantalla sigue igual y el botón está apagado mientras no haya cambios; al guardar se vuelve a apagar. El texto del botón no cambia a "Guardado": eso lo dice la notificación.
- **Reservar:** la vista y el foco van a la reserva nueva de la lista.
- **Lo que se usa muchas veces seguidas** (ingreso de visitas, encomiendas, libro de novedades): sigue abierto y vacío.

**Con un error**, el foco va al primer campo que hay que corregir (`isFirstInvalid()` en `ui/first-invalid.ts`), también si es una fecha.

**Si la acción redirige** (borrar o editar una publicación), `setFlash()` (`lib/flash.ts`) deja el mensaje en una cookie de un solo uso y `FlashToast` lo muestra en la página nueva. Los E2E buscan los avisos con `notification(page, texto)` (`e2e/site.ts`). `ReservationForm` envía con `startTransition` para evitar el reinicio automático de React 19 (dejaba marcada una opción ya ocupada); sin JavaScript, `action` sigue funcionando. Tras mutar se llama a `refresh()`.

## Horas

El servidor corre en UTC. Las reservas se guardan en ISO UTC y se convierten con `zonedToUtc`/`localTime` usando `config.timeZone`. El formulario recibe `now` del servidor para que servidor y cliente calculen las mismas opciones.

## Tema

Los bordes, las etiquetas y la letra grande del teléfono se explican en [calidad.md](calidad.md).

`config.theme`/`themeDark` → `themeToCssVars()` → variables `--brand-*` en `<html>` → `globals.css` → tokens de Tailwind. Un color nuevo requiere tocar `ThemeColors`, `theme.ts`, los dos bloques `--palette-*` de `globals.css` y cada `config.ts`.

**Colores de gráficos** (`chart1` a `chart4`, clases `stroke-chart-1`…): solo para las partes de un gráfico de anillo, en un orden en que cada uno se distingue de sus vecinos, también el último del primero; al cambiarlos para otra comunidad, validarlos (modo claro y oscuro, sobre su `surface`) con un validador de paletas que mida la separación con daltonismo, y siempre con la leyenda que escribe cada número.

## Modo oscuro

Solo si la comunidad define `themeDark`. `themeInitScript` aplica `.dark` antes de pintar y `ThemeToggle` (interruptor "Modo oscuro" en el menú de la cuenta o, en modo demo, en el panel "Demo"; su ícono dice el modo actual: sol en claro, luna en oscuro) lo cambia.

## PWA

`manifest.ts` e íconos salen de la config: con `branding.mark` (PNG blanco con transparencia) el ícono muestra el símbolo; sin él, las iniciales. El header usa el mismo símbolo teñido con `bg-primary` vía `mask-image`. `publicFileAsDataUrl()` usa `"use cache"` para que los íconos se generen en el build. `viewportFit: "cover"` + `env(safe-area-inset-*)` en el header y al final del contenido para el notch y el indicador de inicio del iPhone. La app es privada: `robots.ts` y la metadata piden `noindex`.

## Logo en los QR

Todo QR de la app lleva al centro el símbolo de la comunidad (`branding.mark`, blanco sobre un cuadro del color principal): el acceso previo (en pantalla y como imagen para enviar), la huella del conserje, el cartel de privacidad, la app de códigos y el certificado en PDF. Sin símbolo en la config, van solos.

- **Una sola regla:** `qrGrid()` (`lib/qr.ts`) deja vacíos los cuadros del centro (menos del 7 % del código) y sube la corrección de errores de M a H (recupera hasta el 30 %). `app/qr-logo.ts` arma el logo desde la config y llega a los componentes por props.
- **Color fijo:** el del modo claro, porque un QR es siempre oscuro sobre blanco.
- **App de códigos:** la app dibuja el QR desde el enlace `otpauth://` que entrega el proveedor, no usa su imagen.
- **Un QR nuevo** usa `QrCode` con `logo` y, en su E2E, `expectReadableQr()` (`e2e/qr.ts`), que lo lee desde la pantalla.

## Imágenes

`ImageGallery` muestra las fotos del muro y `Media` es la base de toda imagen con `next/image`.

## Modo mantención

**Modo mantención** (en código `downtime`: `maintenance` es el módulo de solicitudes; permiso `downtime:manage`, solo el super administrador, en Administración → Plan y mantención → Modo mantención, `/administracion/modo-mantencion`): mientras está encendido, **solo entra el super administrador**; `getSession()` lleva a todo el resto a `/en-mantencion` (fuera del layout de la app, sin leer la sesión, con el motivo y "Volvemos a las 23:00"; terminada, vuelve al inicio), así lo cumplen todas las páginas y Server Actions sin revisarlo una por una.

**Programarlo**: día, desde y hasta (si "hasta" es menor, termina al día siguiente; hasta 24 horas), con cuántos días antes aparece el aviso (1, 2, 3 o 7: `NOTICE_DAY_OPTIONS`) y un motivo opcional (sin él, "Trabajos de mejora y mantención."). Al programarlo, todos reciben un aviso en la campana, también quien la programa (los otros super administradores, no) (`downtime-scheduled`) y, el día antes, entre las 9:00 y las 21:00, un recordatorio que llega también al celular (`downtime-reminder`, `remind_downtimes()`, pg_cron cada hora). Desde los días elegidos, un aviso fijo a la comunidad en todas las pantallas (`DowntimeNotice` en el layout) que cada persona oculta con la X hasta el día siguiente (cookie `dismissed_downtime`); el día de la mantención no se puede ocultar. Se enciende y se apaga solo a esas horas (`downtimeStage()` compara con la hora actual: no hay tarea que lo encienda).

**Encender ahora** (una urgencia, sin aviso): sigue hasta apagarlo; si había una programada, se adelanta. "Cancelar mantención" borra la programada y sus avisos de la campana. Mientras está encendido, el super administrador ve arriba "Modo mantención encendido" con el enlace para apagarlo.

**En la base**, tabla `downtimes` (una fila por mantención, con auditoría; `ends_at` null si se encendió a mano) que escriben solo `schedule_downtime()`, `start_downtime()`, `end_downtime()` y `cancel_downtime()`, que revisan el perfil; **la base no bloquea las consultas** durante la mantención: lo hace la app.

**Acceso del super administrador:** durante la mantención, `/ingresar` también lleva a la página de mantención (nadie más inicia sesión); el super administrador entra por su enlace con clave secreta, `/ingresar/mantencion?clave=…`, que se crea con cada mantención y ve solo él en Administración → Modo mantención (`access_key`, que el resto no lee: la tabla la lee solo él y los demás usan `public_downtime()`, que también responde sin sesión). El enlace igual pide su correo o su passkey: si entra otra persona, va a la página de mantención. En modo demo, `memory.ts` repite las reglas y el enlace entra como super administrador.

**Sin el enlace** (caso de borde): con la sesión iniciada no hace falta, porque el super administrador sigue entrando y lo ve en Administración; una programada se apaga sola a su hora. Solo si cerró sesión, no copió el enlace y la encendió con "Encender ahora" (sin hora de término), se resuelve en el SQL Editor de Supabase, que no pasa por la app:

```sql
-- * La clave del enlace: /ingresar/mantencion?clave=<access_key>
select access_key from downtimes where ends_at is null or ends_at > now();

-- * O apagarla de inmediato (queda en la auditoría como hecho por el sistema)
update downtimes set ends_at = now() where ends_at is null or ends_at > now();
```
