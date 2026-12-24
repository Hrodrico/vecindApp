# Evaluación de AWS

Si conviene ofrecer una variante de la app en AWS, además de la actual (Vercel + Supabase). Es una evaluación: **nada de esto está en uso** y Santa Herminia IV sigue en Vercel y Supabase. Datos revisados el 2026-12-24 en la documentación de AWS; Amplify se relanzó el 2026-11-30 y cambia rápido, así que conviene volver a mirarlos antes de decidir.

## Requisito: desacoplado

Cualquier proveedor (Supabase, Vercel o AWS) se debe poder quitar sin tocar las pantallas, las reglas ni los datos. Lo que nos amarra hoy:

| A quién  | Qué                                                                                                        | Cómo se quita                                                                                |
| -------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Supabase | Datos, archivos, ingreso y tareas del sistema                                                              | Otro proveedor en `lib/providers/` (ver Capa de proveedor en [plataforma.md](plataforma.md)) |
| Supabase | Lo que usan las migraciones: `auth`, `storage`, `pg_cron`, `pg_net` y Vault                                | Una capa de compatibilidad en la base (probada en la etapa 2)                                |
| Supabase | Los límites del plan en `cloud-usage.ts` y su nombre en textos de Administración y del aviso de privacidad | A mano: son pocos textos                                                                     |
| Vercel   | `@vercel/analytics` en `layout.tsx`                                                                        | Quitar el componente y la dependencia                                                        |
| Vercel   | El cron mensual de fotos y la región (`vercel.json`)                                                       | Cualquier programador que llame a `/api/cron/fotos` con `CRON_SECRET`                        |
| Vercel   | Dominios en la CSP y `VERCEL_PROJECT_PRODUCTION_URL` en `next.config.ts`                                   | Borrarlos: fuera de Vercel no hacen nada                                                     |
| AWS      | Nada                                                                                                       | Si se adopta, va igual en su propia carpeta de `lib/providers/`                              |

## Los tres caminos

| Camino                                                  | Datos             | A favor                                                                   | En contra                                                            |
| ------------------------------------------------------- | ----------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| **A. Vercel + Supabase** (hoy)                          | São Paulo         | Ya funciona                                                               | Dos proveedores que pagar                                            |
| **B. Amplify nuevo**, completo                          | EE. UU. (Ohio)    | Un plan por cuenta de AWS ($0, $20 o $45 al mes), no por comunidad        | Lejos de Chile y sin fecha conocida para llegar                      |
| **C. AWS por piezas** (RDS o Aurora, S3, Lambda u otro) | Chile (sa-west-1) | Datos en el país y menor latencia: un argumento para las administraciones | El ingreso, la API y el despliegue los armamos y mantenemos nosotros |

Amplify solo como hosting, con Supabase en São Paulo, sirve para probar la demo pero no para producción: cada consulta cruzaría el continente.

Tras la etapa 2, C se ve más directo de lo esperado: la base corre casi sin cambios y el ingreso cumple lo que se necesita. En B, el ingreso y el esquema `auth` los administra Amplify, así que habría que adaptarse a ellos.

## Amplify nuevo frente a lo que usamos

| Tema               | Amplify                                                                                            | Qué implica                                                                                 |
| ------------------ | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Next.js            | Recomienda 16.2 o superior, con `proxy.ts`, streaming e ISR                                        | Sirve. Cache Components no aparece en la documentación de AWS: se prueba en la etapa 3      |
| Node               | Solo 24                                                                                            | La app funciona en 24 y 26 (etapa 1)                                                        |
| Regiones           | 9, sin Chile ni São Paulo                                                                          | Los datos personales irían a EE. UU.: habría que cambiar el aviso de privacidad             |
| Base               | PostgreSQL 17, con RLS, `security definer`, `citext` y `btree_gist`                                | Casi todo el SQL sirve                                                                      |
| `auth.uid()`       | Existe, pero devuelve `text`, no `uuid`                                                            | Ajustar comparaciones y `people.auth_user_id`                                               |
| API de datos       | Compatible con PostgREST, máximo 1.000 filas por lectura                                           | Las consultas del almacén se parecen mucho; cambia el cliente                               |
| Código al correo   | Sí (Better Auth). 100 correos al día con el envío compartido; sin límite diario con un SMTP propio | Sirve. Falta ver cómo dejar entrar solo a los correos habilitados (hoy, el Auth Hook)       |
| Passkeys           | Sí                                                                                                 | Sirve; cada persona registra la suya de nuevo                                               |
| App de códigos     | Activarla exige la contraseña de la persona                                                        | **El mayor riesgo de B:** la app no usa contraseñas. Con Better Auth propio (C) sí se puede |
| Tareas programadas | Sin `pg_cron`: Lambda con EventBridge Scheduler                                                    | Mover 18 tareas de la base y el cron mensual de fotos                                       |
| Archivos           | S3, sin permisos por fila: los decide el servidor                                                  | Rehacer las políticas de `storage.objects` con una tabla de archivos                        |
| Pausas             | En el plan gratis, la base se pausa tras 7 días sin uso y se reactiva a mano                       | Solo sirve para probar                                                                      |
| Desarrollo local   | Postgres, ingreso y API en Docker, sin cuenta de AWS                                               | La etapa 2 no cuesta nada                                                                   |

## Etapas

1. **Node 24 y 26 (hecha).** Que la app funcione en los dos, sin tocar AWS.
2. **Base e ingreso, en local (hecha).** Con Postgres estándar y Better Auth (de código abierto, el mismo que usa Amplify), para que sirva a B y a C: ingreso con código solo para correos habilitados, una tabla con sus permisos, y la app de códigos sin contraseña.
3. **Demo en Amplify**, con datos ficticios en memoria: Cache Components, la carga por partes, las fotos y los tiempos desde Chile.
4. **Decisión.** Comparar B y C con precios reales, revisar de nuevo las regiones y estimar el proveedor completo (ver Capa de proveedor en [plataforma.md](plataforma.md)), o descartarlo.

## Resultado de la etapa 2 (2026-12-24)

Prueba local con datos ficticios: PostgreSQL 17 común en Docker y Better Auth 1.7.32.

**Base.** Las 70 migraciones se aplican sin cambios, salvo las dos líneas que instalan `pg_cron` y `pg_net`, sobre una capa de compatibilidad chica (`scripts/postgres-comun/compatibilidad.sql`). Pasan los 970 tests de la base, los mismos que corren con Supabase, y el CI lo repite en cada PR (`npm run test:db:postgres`). La capa imita solo lo que se usa:

- `auth`: `uid()` y `jwt()` leen la identidad que pone la app en cada transacción (`request.jwt.claims`), y las tablas `users`, `mfa_factors` y `webauthn_credentials`.
- `storage`: el registro de los archivos y sus permisos por fila. Los archivos mismos irían en S3.
- `cron`: anota las tareas; las tiene que correr un programador externo.
- `net` y `vault`: una cola de llamadas y los secretos. En producción necesitan un reemplazo real (los secretos no se guardan sin cifrar).

**Ingreso.** Con Better Auth propio, en la misma base (esta prueba no quedó en el repo):

- Entra solo un correo habilitado; a los demás ni se les envía el código. La cuenta se vincula sola a su persona.
- Los permisos por fila funcionan: un vecino ve solo las reservas de su vivienda, y sin sesión no se ve ninguna.
- La app de códigos se activa **sin contraseña** (`allowPasswordless`).
- ! Better Auth **no pide** la app de códigos a quien entra con el código del correo: solo a quien usa contraseña. La base lo cubre (`session_verified()` no entrega datos sin el segundo paso), siempre que la sesión lleve su nivel, y la pantalla la tiene que pedir la app.
- Las passkeys entregan sus opciones de registro; falta probarlas en un celular real.

**Lo que no se probó:** RDS o Aurora de verdad (sus usuarios no son superusuarios, y `service_role` necesita saltarse RLS), subir archivos a S3, la conexión de la app a la base sin PostgREST y el rendimiento. El almacén actual usa `supabase-js` en más de 140 consultas: hay que reescribirlas o poner un PostgREST propio.

## Cuenta de AWS

- **Región:** la cuenta es del tipo nuevo, que asigna la región según el país. Para Chile es Ohio (`us-east-2`) y no se puede elegir. Usar la región de Chile exige activar las características avanzadas, que eliminan el límite de gasto, o una cuenta de tipo avanzado.
- **Plan gratuito:** dura 6 meses o hasta gastar los créditos; después hay que pasar al pagado, y ese cambio no se deshace.
- **Sin datos reales** en esta cuenta mientras sea una evaluación. Las claves nunca van en el repo.

## Fuentes

- Amplify: [Next.js](https://docs.aws.amazon.com/amplify/latest/userguide/ssr-supported-features.html), [límites y regiones](https://docs.aws.amazon.com/amplify/latest/userguide/quotas-chapter.html), [precios](https://aws.amazon.com/amplify/pricing/), [permisos](https://docs.aws.amazon.com/amplify/latest/userguide/backend-rls.html), [extensiones](https://docs.aws.amazon.com/amplify/latest/userguide/backend-extensions.html), [dos pasos](https://docs.aws.amazon.com/amplify/latest/userguide/backend-auth-two-step.html), [S3](https://docs.aws.amazon.com/amplify/latest/userguide/integrations-amazon-s3.html) y [tareas programadas](https://docs.aws.amazon.com/amplify/latest/userguide/backend-lambda-schedule.html).
- Cuenta: [región asignada](https://docs.aws.amazon.com/accounts/latest/reference/project-regions.html) y [límite de gasto](https://docs.aws.amazon.com/accounts/latest/reference/create-spend-limit.html).
