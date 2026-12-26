# Seguridad y privacidad

Parte de la [documentación de arquitectura](arquitectura.md). Variables de entorno, cabeceras, reglas de la API y aviso de privacidad (Ley 21.719).

## Variables de entorno y secretos

- Documentar cada variable en `.env.example` (sí se versiona; `.env*` está ignorado salvo ese archivo).
- Nunca commitear secretos. Variables expuestas al cliente solo con prefijo `NEXT_PUBLIC_` y solo si son públicas por naturaleza.
- `SITE_ID` elige el condominio. `DEMO_MODE=true` activa el modo demo en un build de producción (E2E, vistas previas, la demo publicada); `DEMO_MODE=false` lo apaga en `npm run dev` para probar contra Supabase local. Nunca activarlo en el sitio real.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` y `EMAIL_FROM_ADDRESS`: correos de la app (puede ser el mismo Gmail de Supabase Auth). En local, el Mailpit de Supabase (`127.0.0.1:54325`). Sin ellos no se envían correos.
- `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: públicas por diseño (la privacidad la da RLS). La app nunca usa `SUPABASE_SECRET_KEY` para leer datos de vecinos: saltaría RLS. En la app solo la usan el cron que borra las fotos vencidas, los avisos al celular y la huella de los conserjes (en `/huella/[id]` no hay sesión: el servidor verifica la firma antes de llamar a funciones solo de `service_role`); fuera de ella, la carga inicial de mascotas (`npm run db:pets`), que la recibe en la terminal y nunca se guarda en un archivo.
- `CRON_SECRET`: protege los Vercel Cron (`vercel.json`); Vercel la envía en la cabecera `Authorization`. Solo en Vercel.

## Revisión y reglas de seguridad

Revisión completa el 2026-12-17, con sus hallazgos corregidos (`20270120000000_security_hardening.sql` y `20270121000000_security_app.sql`).

- **Cabeceras** (`securityHeaders` en `next.config.ts`; en Next.js cumplen el papel de Helmet): `Content-Security-Policy` (scripts, estilos, imágenes y conexiones solo del propio dominio y de Vercel; `object-src 'none'`, `form-action 'self'`, `frame-ancestors 'none'`), `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy` y `Permissions-Policy` (cámara solo desde la app; sin micrófono ni ubicación). Un recurso externo nuevo se agrega a la CSP (ver Cómo crecer).
- **Datos:** RLS en todas las tablas y en los buckets, con tests pgTAP. La clave pública no da acceso a nada que el perfil no permita y la app nunca usa la clave secreta para leer datos: solo la usan las tareas de `SystemTasks` (`lib/system-types.ts`), en un único archivo.
- **La API es otra puerta:** con la clave pública y su sesión, cualquiera puede escribir directo en las tablas lo que su permiso y su RLS dejen, sin pasar por la app. Un permiso sobre toda la tabla más una política que solo revisa el perfil abre más de lo que la app ofrece (revisión del 2026-12-17, `20270120000000_security_hardening.sql`). Reglas:

  1. **permisos por columna** si el perfil solo debe cambiar algunas (ej: `community_settings`: la administración cambia los plazos, el límite de visitas frecuentes, el aviso de privacidad, los días de las encomiendas y el nombre del personal; los interruptores, solo con `set_toggle_enabled()` y `set_plan_toggle()`); una columna nueva que la app actualice directo va en ese `grant update (…)`.
  2. lo que solo escribe el sistema, con una **guardia** que lo rechaza con sesión (ej: `auth_user_id`, que solo vincula `link_person_to_auth_user()`, y las viviendas del personal, que solo toca el super administrador: `guard_unit_members_staff()`).
  3. **un archivo se ve si se ve su registro**: la política de Storage busca la fila por la carpeta (`exists (… where r.id::text = (storage.foldername(objects.name))[2])`, con la RLS de esa tabla), y quien lo subió y la gestión lo ven aparte para poder borrarlo; dentro de la subconsulta, siempre `objects.name` (con `name` solo, Postgres usa la columna de la tabla si tiene una).
  4. **la ruta de cada archivo queda atada a su fila** con `storage_path_ok(ruta, community_id, id del registro)` en una restricción, así nadie registra como suya la foto de otro (el cron de fotos borra con la clave secreta lo que diga la fila).

  Una tabla de fotos nueva lleva las cuatro. Además (`20270121000000_security_app.sql`):

  5. **ocultar a alguien es ocultar sus ids**: un `reporter_id` o un `created_by` visible lleva a su nombre por otra tabla (el muro), así que esas columnas van fuera del `grant select (…)` y una función entrega el id solo a quien corresponde.
  6. **las reglas de un recurso compartido se repiten en la base**: lo que la app valida antes de escribir (las reservas) se escribe con una función que vuelve a validarlo, no con un insert directo.
  7. **cada perfil lee solo lo que la app le muestra**: si la app oculta datos a un perfil (el RUT de las visitas a la vivienda), la tabla no se le abre y una función le entrega solo eso.

- **Permisos:** cada Server Action vuelve a revisar sesión y permiso (`can()`), aunque la UI oculte la acción. Next.js rechaza las Server Actions que llegan de otro origen (CSRF).
- **Sin sesión:** las páginas redirigen a `/ingresar` y no entregan datos; las fotos se sirven con la sesión de quien las pide (`/muro/fotos/[id]`, `/solicitudes/mantencion/fotos/[id]`).
- **Login:** código de un solo uso al correo, solo para correos habilitados (Auth Hook); sin contraseñas. Supabase limita los envíos y los intentos. Opcionales (los enciende el super administrador): passkey para entrar sin el correo y app de códigos como segundo factor, exigida también por la base (`session_verified()`).
- **CORS:** la app no ofrece una API a otros sitios. Vercel agrega `Access-Control-Allow-Origin: *` a las páginas prerenderizadas y los archivos estáticos (las respuestas con datos no lo traen, y con `*` el navegador nunca entrega a otro sitio una respuesta con la sesión), así que `securityHeaders` lo limita al dominio de producción con `VERCEL_PROJECT_PRODUCTION_URL`, que Vercel entrega en el build (el `.cl` cuando se conecte). Fuera de Vercel no se agrega.
- **CSP sin nonce (decidido el 2026-12-16):** `script-src` lleva `'unsafe-inline'` porque un nonce obliga a generar cada página en cada visita y es incompatible con el prerender parcial (se perdería el esqueleto inmediato y costaría más en Vercel). El riesgo que cubriría, un script inyectado (XSS), no tiene por dónde entrar: React escapa todo el texto, `RichText` nunca arma HTML y el único HTML en línea es el script de preferencias del layout, con contenido fijo. **Regla:** nunca `dangerouslySetInnerHTML`, `innerHTML` ni `eval` con datos de la gente. Revisar si Next.js permite nonce con prerender parcial o SRI estable para los scripts en línea.
- **Dependencias:** Dependabot (`.github/dependabot.yml`); `npm audit --omit=dev` sin vulnerabilidades al revisarlo.
- **Respaldos:** uno al mes, cifrado y en un repo privado aparte (ver "Respaldos de la base"). La frase clave del cifrado se guarda también fuera de GitHub: sin ella, un respaldo no se abre.

## Aviso de privacidad

**Aviso de privacidad** (Ley 21.719, vigente desde el 1 de diciembre de 2026): informa qué datos personales se guardan, para qué, quién los ve, cuánto tiempo y cómo ejercer los derechos (acceso, rectificación, supresión, oposición, portabilidad y bloqueo).

**No es un consentimiento**: la base legal es administrar el condominio y su seguridad (Ley de Copropiedad Inmobiliaria), así que no se acepta nada: la única casilla declara haberlo leído y entendido; la app no usa los datos para publicidad ni los comparte con terceros, salvo los proveedores que la hacen funcionar (Supabase, Vercel, el servicio de correo y GitHub, que guarda los respaldos, con servidores fuera de Chile: transferencia internacional).

**Página pública** `/privacidad`, sin sesión (la leen las visitas desde el QR de la caseta): una tarjeta por finalidad (`privacyPurposes` en `lib/privacy.ts`, cada una con su módulo o sección: solo se muestran las contratadas) con los datos como chips, para qué, quién los ve y cuánto tiempo, escrito con los plazos de conservación del condominio. El responsable de los datos (la comunidad; sin nombre, "la comunidad de copropietarios de …") y el **correo para ejercer los derechos** los completa la administración en Administración → Configuración → Privacidad → Aviso de privacidad (`community_settings.privacy_controller_name` y `privacy_contact_email`; un aviso la alerta si falta el correo); la página los lee con `public_privacy_notice()`, que responde sin sesión solo eso y los plazos.

**Cada persona lo lee una vez:** `getSession()` lleva a `/ingresar/privacidad` (un resumen con "Leer el aviso completo" y la casilla "Declaro haber leído y entendido el aviso de privacidad", que habilita "Entendido"; sin marcarla no se entra a la app y la Server Action la vuelve a exigir, `PRIVACY_ACKNOWLEDGE_FIELD`) a quien no leyó la versión vigente (al ingresar se va directo, `pathAfterSignIn()`, para no mostrar un momento el inicio; y al tocar "Entendido" el aviso sigue en pantalla, con el botón en "Entrando…", hasta que el inicio está listo, en vez de su esqueleto: `KeepScreen` en el formulario y `KeptScreen` en el fallback del inicio), y "Entendido" deja la constancia en `privacy_notice_reads` (una fila por persona: versión y fecha; `read_privacy_notice()` toma a la persona de la sesión). La cuenta de la caseta no lo lee (es compartida).

**Si el texto cambia de fondo**, se sube `PRIVACY_NOTICE_VERSION` (la fecha desde la que rige) y todos lo vuelven a ver (la versión 2026-12-20 agregó "Tu ingreso a la app", el último ingreso que ve el super administrador en Equipo, e "Indicadores", las viviendas que ingresan cada mes; la 2026-12-21, en "Personal de la caseta", las horas y los turnos de cada conserje, que solo ve la administración; la 2026-12-22, la casilla de lectura y "Certificados de residencia"; la 2026-12-23, las copias de seguridad: GitHub como proveedor y que un dato borrado sigue hasta 3 meses en ellas; la 2026-12-24, que el directorio muestra al comité con su cargo y su celular solo si lo elige).

**Todo dato personal nuevo va en el aviso**, aunque no lleve el nombre (una vivienda por mes también lo es): su finalidad en `privacyPurposes`, con qué, para qué, quién y cuánto tiempo, y una versión nueva; la administración ve cuántos leyeron la vigente (`privacy_notice_summary()`).

**Las visitas**, que no tienen cuenta: el cartel imprimible `/privacidad/cartel` (qué se registra, el plazo, el responsable y un QR al aviso; se imprime siempre con la paleta clara) y una línea con el enlace en el mensaje del acceso previo (`passMessage()`). Se enlaza también desde el ingreso y Mi Perfil. El aviso termina con el derecho de autor del producto, como el ingreso (`ProductFooter`). El aviso y el cartel no tienen el menú de la app ni un enlace para volver: todo enlace a ellos abre en otra pestaña (`newTab` de `PageTools`), y el botón de imprimir es solo el ícono, en la esquina del cartel. En modo demo y en el seed, las personas de `demo.ts` ya lo leyeron, así los E2E entran directo.

**Pendiente:** que un abogado revise el texto antes de salir a producción.
