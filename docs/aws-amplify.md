# Evaluación de AWS

Si conviene ofrecer una variante de la app en AWS, además de la actual (Vercel + Supabase). Es una evaluación: **nada de esto está en uso** y Santa Herminia IV sigue en Vercel y Supabase. Datos revisados el 2026-12-24 en la documentación de AWS; Amplify se relanzó el 2026-11-30 y cambia rápido, así que conviene volver a mirarlos antes de decidir.

## Los tres caminos

| Camino                                                  | Datos             | A favor                                                                   | En contra                                                            |
| ------------------------------------------------------- | ----------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| **A. Vercel + Supabase** (hoy)                          | São Paulo         | Ya funciona                                                               | Dos proveedores que pagar                                            |
| **B. Amplify nuevo**, completo                          | EE. UU. (Ohio)    | Un plan por cuenta de AWS ($0, $20 o $45 al mes), no por comunidad        | Lejos de Chile y sin fecha conocida para llegar                      |
| **C. AWS por piezas** (RDS o Aurora, S3, Lambda u otro) | Chile (sa-west-1) | Datos en el país y menor latencia: un argumento para las administraciones | El ingreso, la API y el despliegue los armamos y mantenemos nosotros |

Amplify solo como hosting, con Supabase en São Paulo, sirve para probar la demo pero no para producción: cada consulta cruzaría el continente.

B y C comparten lo más difícil: sacar de las migraciones lo propio de Supabase y reemplazar el ingreso. Por eso no se elige todavía entre ellos.

## Amplify nuevo frente a lo que usamos

| Tema               | Amplify                                                                                            | Qué implica                                                                            |
| ------------------ | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Next.js            | Recomienda 16.2 o superior, con `proxy.ts`, streaming e ISR                                        | Sirve. Cache Components no aparece en la documentación de AWS: se prueba en la etapa 3 |
| Node               | Solo 24                                                                                            | La app funciona en 24 y 26 (etapa 1)                                                   |
| Regiones           | 9, sin Chile ni São Paulo                                                                          | Los datos personales irían a EE. UU.: habría que cambiar el aviso de privacidad        |
| Base               | PostgreSQL 17, con RLS, `security definer`, `citext` y `btree_gist`                                | Casi todo el SQL sirve                                                                 |
| `auth.uid()`       | Existe, pero devuelve `text`, no `uuid`                                                            | Ajustar comparaciones y `people.auth_user_id`                                          |
| API de datos       | Compatible con PostgREST, máximo 1.000 filas por lectura                                           | Las consultas del almacén se parecen mucho; cambia el cliente                          |
| Código al correo   | Sí (Better Auth). 100 correos al día con el envío compartido; sin límite diario con un SMTP propio | Sirve. Falta ver cómo dejar entrar solo a los correos habilitados (hoy, el Auth Hook)  |
| Passkeys           | Sí                                                                                                 | Sirve; cada persona registra la suya de nuevo                                          |
| App de códigos     | Activarla exige la contraseña de la persona                                                        | **El mayor riesgo:** la app no usa contraseñas                                         |
| Tareas programadas | Sin `pg_cron`: Lambda con EventBridge Scheduler                                                    | Mover 18 tareas de la base y el cron mensual de fotos                                  |
| Archivos           | S3, sin permisos por fila: los decide el servidor                                                  | Rehacer las políticas de `storage.objects` con una tabla de archivos                   |
| Pausas             | En el plan gratis, la base se pausa tras 7 días sin uso y se reactiva a mano                       | Solo sirve para probar                                                                 |
| Desarrollo local   | Postgres, ingreso y API en Docker, sin cuenta de AWS                                               | La etapa 2 no cuesta nada                                                              |

## Etapas

1. **Node 24 y 26.** Que la app funcione en los dos, sin tocar AWS.
2. **Base e ingreso, en local.** Con Postgres estándar y Better Auth (de código abierto, el mismo que usa Amplify), para que sirva a B y a C: ingreso con código solo para correos habilitados, una tabla con sus permisos, y la app de códigos sin contraseña.
3. **Demo en Amplify**, con datos ficticios en memoria: Cache Components, la carga por partes, las fotos y los tiempos desde Chile.
4. **Decisión.** Comparar B y C con precios reales, revisar de nuevo las regiones y estimar el proveedor completo (ver Capa de proveedor en [plataforma.md](plataforma.md)), o descartarlo.

## Cuenta de AWS

- **Región:** la cuenta es del tipo nuevo, que asigna la región según el país. Para Chile es Ohio (`us-east-2`) y no se puede elegir. Usar la región de Chile exige activar las características avanzadas, que eliminan el límite de gasto, o una cuenta de tipo avanzado.
- **Plan gratuito:** dura 6 meses o hasta gastar los créditos; después hay que pasar al pagado, y ese cambio no se deshace.
- **Sin datos reales** en esta cuenta mientras sea una evaluación. Las claves nunca van en el repo.

## Fuentes

- Amplify: [Next.js](https://docs.aws.amazon.com/amplify/latest/userguide/ssr-supported-features.html), [límites y regiones](https://docs.aws.amazon.com/amplify/latest/userguide/quotas-chapter.html), [precios](https://aws.amazon.com/amplify/pricing/), [permisos](https://docs.aws.amazon.com/amplify/latest/userguide/backend-rls.html), [extensiones](https://docs.aws.amazon.com/amplify/latest/userguide/backend-extensions.html), [dos pasos](https://docs.aws.amazon.com/amplify/latest/userguide/backend-auth-two-step.html), [S3](https://docs.aws.amazon.com/amplify/latest/userguide/integrations-amazon-s3.html) y [tareas programadas](https://docs.aws.amazon.com/amplify/latest/userguide/backend-lambda-schedule.html).
- Cuenta: [región asignada](https://docs.aws.amazon.com/accounts/latest/reference/project-regions.html) y [límite de gasto](https://docs.aws.amazon.com/accounts/latest/reference/create-spend-limit.html).
