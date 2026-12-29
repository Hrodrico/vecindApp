# Respaldos de la base y las imágenes

Respaldo mensual de la base y los archivos de Supabase de una comunidad: roles, esquema y datos (`pg_dump` con la CLI de Supabase), más las políticas de Storage y las tareas de pg_cron, que ese volcado deja fuera, comprimidos y cifrados con GPG, adjuntos a una Release de un **repo privado aparte**. Las imágenes van en un segundo archivo cifrado de la misma Release. Se guardan los últimos 3 y se borran los anteriores.

- **Qué incluye:** todo lo de la base: los esquemas `public` (los datos de la app), `auth` (las cuentas de ingreso, passkeys y app de códigos), `storage` (los registros de los archivos) y `cron` (las tareas programadas). Y los archivos de todos los buckets de Storage: fotos y PDF.
- **Qué no incluye:** los secretos de Vault (`push_url` y `push_secret`), el historial de ejecución de pg_cron y lo que se configura en el panel de Supabase (Auth Hook, SMTP, plantillas del correo, passkeys).
- **Por qué aparte:** el repo de la app lo pueden ver quienes trabajen en él y se clona para cada comunidad. Los respaldos tienen los datos personales de una comunidad, así que van en su propio repo privado, uno por comunidad. Van en Releases y no en el historial de git para que borrar uno lo borre de verdad.
- **Privacidad:** un dato borrado por un plazo de conservación sigue en los respaldos hasta que se borra el último que lo tiene, como máximo 3 meses después.

## Configurar el repo de respaldos (una vez por comunidad)

1. Crear un repo **privado**, por ejemplo `comunitara-respaldos-<comunidad>`, con un README.
2. Copiar `respaldo.yml` a `.github/workflows/respaldo.yml` del repo nuevo.
3. En el repo nuevo, Settings → Secrets and variables → Actions:
   - **Secret `SUPABASE_DB_URL`:** la conexión de la base, en el panel de Supabase → Connect → **Session pooler** (GitHub Actions no tiene IPv6 y la conexión directa del plan gratis solo responde por IPv6). Con la contraseña de la base en lugar de `[YOUR-PASSWORD]`.
   - **Secret `BACKUP_PASSPHRASE`:** una frase clave larga (20 caracteres o más) para cifrar. **Guardarla también fuera de GitHub** (un gestor de contraseñas): GitHub no deja leer un secreto, y sin la frase un respaldo no se puede abrir.
   - **Secrets `SUPABASE_S3_ACCESS_KEY_ID` y `SUPABASE_S3_SECRET_ACCESS_KEY`:** para leer los archivos. En el panel de Supabase → Storage → S3, activar la conexión por S3 y crear una clave de acceso (la parte secreta se muestra una sola vez). Supabase no ofrece claves de solo lectura: esta puede leer, escribir y borrar en todos los buckets, así que solo va aquí.
   - **Variables `SUPABASE_S3_ENDPOINT` y `SUPABASE_S3_REGION`:** se copian de esa misma pantalla (Endpoint y Region). No son secretas.
   - **Variable `BACKUPS_TO_KEEP`** (opcional): cuántos respaldos guardar; 3 si no está.
4. En Actions → Respaldo mensual → **Run workflow**, para el primer respaldo. Luego corre solo el día 1 de cada mes.

Si un respaldo falla, GitHub avisa por correo a quien configuró el workflow. La base se publica primero: si fallan las imágenes (o falta su clave), el respaldo de la base queda igual, sin imágenes, y no se borran los antiguos.

Cada respaldo descarga todos los archivos, lo que cuenta en la transferencia mensual de Supabase (5 GB en el plan gratis).

## Restaurar

1. **Descargar y descifrar** (pide la frase clave):

   ```bash
   gh release download respaldo-AAAA-MM-DD-HHMM --repo <dueño>/comunitara-respaldos-<comunidad>
   gpg --decrypt -o respaldo.tar.gz respaldo-AAAA-MM-DD-HHMM.tar.gz.gpg
   mkdir respaldo && tar -xzf respaldo.tar.gz -C respaldo
   gpg --decrypt -o imagenes.tar respaldo-AAAA-MM-DD-HHMM-imagenes.tar.gpg
   mkdir imagenes && tar -xf imagenes.tar -C imagenes
   ```

2. **Restaurar en un proyecto de Supabase nuevo** (nunca encima de la base en uso), con la conexión de ese proyecto:

   ```bash
   psql --single-transaction --variable ON_ERROR_STOP=1 \
     --file respaldo/roles.sql --file respaldo/schema.sql \
     --command 'SET session_replication_role = replica' \
     --file respaldo/data.sql \
     --command 'SET session_replication_role = origin' --file respaldo/extra.sql \
     --dbname "<conexión del proyecto nuevo>"
   ```

   Si el proyecto nuevo ya creó tareas de pg_cron con el mismo nombre, `cron.schedule` las reemplaza.

3. **Subir los archivos a las mismas rutas**, después de restaurar la base (que ya trae los buckets y los registros). Con una clave de S3 del **proyecto nuevo** (panel → Storage → S3) y la CLI de AWS:

   ```bash
   export AWS_ACCESS_KEY_ID=… AWS_SECRET_ACCESS_KEY=…
   export AWS_ENDPOINT_URL_S3=<endpoint del proyecto nuevo> AWS_DEFAULT_REGION=<su región>
   export AWS_REQUEST_CHECKSUM_CALCULATION=when_required AWS_RESPONSE_CHECKSUM_VALIDATION=when_required
   aws configure set default.s3.addressing_style path
   for dir in imagenes/*/; do aws s3 cp "$dir" "s3://$(basename "$dir")" --recursive --only-show-errors; done
   ```

   Usar `cp` y no `sync`: `sync` ve los registros de la base y puede dar por subido un archivo que no está. Cada archivo conserva su dueño (de eso dependen los permisos para borrarlo); para comprobarlo, `select count(*) from storage.objects where owner_id is null` da lo mismo antes y después.

4. **Completar lo que el respaldo no trae:**
   - Vault: `push_url` y `push_secret` (ver "Avisos al celular" en el README de la app).
   - El panel de Supabase: Auth Hook `hook_before_user_created`, SMTP, la plantilla del correo del código, passkeys y app de códigos (ver "Llevar la app a otra comunidad" en `docs/arquitectura.md`).
   - El historial de migraciones, para que `supabase db push` siga funcionando: desde el repo de la app, con el proyecto nuevo enlazado, `supabase migration repair --status applied $(ls supabase/migrations | cut -c1-14)`.
   - En Vercel, las variables de Supabase del proyecto nuevo.

### Probar un respaldo en local

En una carpeta aparte con un proyecto de Supabase vacío (`supabase init`, sin migraciones; con la base local de la app detenida para que no choquen los puertos):

```bash
supabase start
cat respaldo/roles.sql respaldo/schema.sql <(echo 'SET session_replication_role = replica;') respaldo/data.sql \
  <(echo 'SET session_replication_role = origin;') respaldo/extra.sql |
  docker exec -i supabase_db_<project_id> psql -U postgres -d postgres --single-transaction -v ON_ERROR_STOP=1 -q
supabase stop --no-backup
```

La CLI de Supabase corre `pg_dump` dentro de Docker: para volcar una base de tu propio computador, la conexión usa `host.docker.internal` en lugar de `127.0.0.1`.
