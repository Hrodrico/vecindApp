/**
 * * Espacio en la nube (plan gratis de Supabase: base 500 MB, Storage 1 GB): las fotos de las solicitudes de
 * * mantención cerradas se borran pasado maintenance_photo_retention_months (12 por defecto). La solicitud, su
 * * historial y sus comentarios se conservan; photos_purged_at dice que tenía fotos y se borraron.
 * ! Supabase no deja borrar archivos de Storage por SQL: estas funciones solo entregan y olvidan los registros.
 * ! Los archivos los borra un Vercel Cron mensual (src/app/api/cron/fotos) con la Storage API, que además
 * ! barre los archivos que quedaron sin registro (orphan_photo_files).
 */
alter table public.community_settings
  add column maintenance_photo_retention_months integer not null default 12
    constraint community_settings_maintenance_photo_retention_check
    check (maintenance_photo_retention_months in (12, 18, 24, 36));

alter table public.maintenance_requests add column photos_purged_at timestamptz;

-- * Miniatura de cada foto (480 px, la genera el celular): la grilla del muro y las tiras de miniaturas la usan
-- * en vez de la foto completa. Las fotos anteriores no tienen: se muestra la principal.
alter table public.wall_photos add column thumb_path text unique;
alter table public.maintenance_photos add column thumb_path text unique;

-- * Fotos de solicitudes resueltas o descartadas (resolved_at marca ambos cierres) que pasaron el plazo.
create function public.expired_maintenance_photos(p_limit integer default 500)
returns table (id uuid, storage_path text, thumb_path text)
language sql stable security definer
set search_path = ''
as $$
  select ph.id, ph.storage_path, ph.thumb_path
  from public.maintenance_photos ph
  join public.maintenance_requests r on r.id = ph.request_id
  join public.community_settings s on s.community_id = r.community_id
  where r.status in ('resolved', 'discarded')
    and r.resolved_at < now() - make_interval(months => s.maintenance_photo_retention_months)
  order by r.resolved_at
  limit p_limit;
$$;

-- * Tras borrar los archivos: borra sus registros y marca la solicitud. Solo las ya vencidas (por si llega otro id).
create function public.forget_maintenance_photos(p_ids uuid[]) returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  deleted integer;
begin
  -- * El borrado por plazo no es una acción de una persona: no se registra en la auditoría.
  perform set_config('app.skip_audit', 'on', true);
  with gone as (
    delete from public.maintenance_photos ph
    using public.maintenance_requests r, public.community_settings s
    where ph.id = any (p_ids)
      and r.id = ph.request_id
      and s.community_id = r.community_id
      and r.status in ('resolved', 'discarded')
      and r.resolved_at < now() - make_interval(months => s.maintenance_photo_retention_months)
    returning ph.request_id
  ), marked as (
    update public.maintenance_requests r set photos_purged_at = now()
    where r.id in (select request_id from gone)
  )
  select count(*) into deleted from gone;
  perform set_config('app.skip_audit', 'off', true);
  return deleted;
end;
$$;

/**
 * * Archivos sin registro en los buckets de fotos (de un día o más): quedan si se corta la conexión entre borrar
 * * el registro y su archivo, o entre subir el archivo y guardar su registro. El cron mensual los borra.
 */
create function public.orphan_photo_files(p_limit integer default 500)
returns table (bucket_id text, name text)
language sql stable security definer
set search_path = ''
as $$
  select o.bucket_id, o.name
  from storage.objects o
  where o.bucket_id in ('wall', 'maintenance')
    and o.created_at < now() - interval '1 day'
    and not exists (
      select 1 from public.wall_photos w where w.storage_path = o.name or w.thumb_path = o.name
    )
    and not exists (
      select 1 from public.maintenance_photos m where m.storage_path = o.name or m.thumb_path = o.name
    )
  order by o.created_at
  limit p_limit;
$$;

-- ! Solo el cron (clave secreta, service_role), nunca un usuario.
revoke execute on function public.expired_maintenance_photos, public.forget_maintenance_photos, public.orphan_photo_files
  from public, anon, authenticated;
grant execute on function public.expired_maintenance_photos, public.forget_maintenance_photos, public.orphan_photo_files
  to service_role;

/**
 * * Espacio usado: tamaño de la base y peso de las fotos de cada bucket del condominio. Solo el super
 * * administrador (al resto, vacío): es información de quien mantiene la app.
 */
create function public.cloud_usage()
returns table (database_bytes bigint, wall_bytes bigint, maintenance_bytes bigint)
language sql stable security definer
set search_path = ''
as $$
  select
    pg_database_size(current_database()),
    coalesce(sum((o.metadata ->> 'size')::bigint) filter (where o.bucket_id = 'wall'), 0)::bigint,
    coalesce(sum((o.metadata ->> 'size')::bigint) filter (where o.bucket_id = 'maintenance'), 0)::bigint
  from storage.objects o
  where (select public.has_any_role('{superadmin}'))
    and o.bucket_id in ('wall', 'maintenance')
    and (storage.foldername(o.name))[1] = (select public.current_community_id())
  having (select public.has_any_role('{superadmin}'));
$$;

revoke execute on function public.cloud_usage from public, anon;
grant execute on function public.cloud_usage to authenticated;
