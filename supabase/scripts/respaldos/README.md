# Respaldos de la base

Respaldo mensual de la base de Supabase de una comunidad: roles, esquema y datos (`pg_dump` con la CLI de Supabase), más las políticas de Storage y las tareas de pg_cron, que ese volcado deja fuera, comprimidos y cifrados con GPG, adjuntos a una Release de un **repo privado aparte**. Se guardan los últimos 3 y se borran los anteriores.

- **Qué incluye:** todo lo de la base: los esquemas `public` (los datos de la app), `auth` (las cuentas de ingreso, passkeys y app de códigos), `storage` (los registros de las fotos) y `cron` (las tareas programadas).
- **Qué no incluye:** los archivos de las fotos (Storage), los secretos de Vault (`push_url` y `push_secret`), el historial de ejecución de pg_cron y lo que se configura en el panel de Supabase (Auth Hook, SMTP, plantillas del correo, passkeys).
- **Por qué aparte:** el repo de la app lo pueden ver quienes trabajen en él y se clona para cada comunidad. Los respaldos tienen los datos personales de una comunidad, así que van en su propio repo privado, uno por comunidad. Van en Releases y no en el historial de git para que borrar uno lo borre de verdad.
- **Privacidad:** un dato borrado por un plazo de conservación sigue en los respaldos hasta que se borra el último que lo tiene, como máximo 3 meses después.

## Configurar el repo de respaldos (una vez por comunidad)

1. Crear un repo **privado**, por ejemplo `comunitara-respaldos-<comunidad>`, con un README.
2. Copiar `respaldo.yml` a `.github/workflows/respaldo.yml` del repo nuevo.
3. En el repo nuevo, Settings → Secrets and variables → Actions:
   - **Secret `SUPABASE_DB_URL`:** la conexión de la base, en el panel de Supabase → Connect → **Session pooler** (GitHub Actions no tiene IPv6 y la conexión directa del plan gratis solo responde por IPv6). Con la contraseña de la base en lugar de `[YOUR-PASSWORD]`.
   - **Secret `BACKUP_PASSPHRASE`:** una frase clave larga (20 caracteres o más) para cifrar. **Guardarla también fuera de GitHub** (un gestor de contraseñas): GitHub no deja leer un secreto, y sin la frase un respaldo no se puede abrir.
   - **Variable `BACKUPS_TO_KEEP`** (opcional): cuántos respaldos guardar; 3 si no está.
4. En Actions → Respaldo mensual → **Run workflow**, para el primer respaldo. Luego corre solo el día 1 de cada mes.

Si un respaldo falla, GitHub avisa por correo a quien configuró el workflow.

## Restaurar

1. **Descargar y descifrar** (pide la frase clave):

   ```bash
   gh release download respaldo-AAAA-MM-DD-HHMM --repo <dueño>/comunitara-respaldos-<comunidad>
   gpg --decrypt -o respaldo.tar.gz respaldo-AAAA-MM-DD-HHMM.tar.gz.gpg
   mkdir respaldo && tar -xzf respaldo.tar.gz -C respaldo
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

3. **Completar lo que el respaldo no trae:**
   - Vault: `push_url` y `push_secret` (ver "Avisos al celular" en el README de la app).
   - El panel de Supabase: Auth Hook `hook_before_user_created`, SMTP, la plantilla del correo del código, passkeys y app de códigos (ver "Llevar la app a otra comunidad" en `docs/arquitectura.md`).
   - El historial de migraciones, para que `supabase db push` siga funcionando: desde el repo de la app, con el proyecto nuevo enlazado, `supabase migration repair --status applied $(ls supabase/migrations | cut -c1-14)`.
   - En Vercel, las variables de Supabase del proyecto nuevo.
   - Las fotos no vuelven: los registros de las fotos quedan sin archivo.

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
