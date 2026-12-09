/**
 * * Espacio en la nube (plan gratis de Supabase: base 500 MB, Storage 1 GB): las fotos de las solicitudes de
 * * mantención cerradas se borran pasado maintenance_photo_retention_months (12 por defecto). La solicitud, su
 * * historial y sus comentarios se conservan; photos_purged_at dice que tenía fotos y se borraron.
 * ! Supabase no deja borrar archivos de Storage por SQL: estas funciones solo entregan y olvidan los registros.
 * ! Los archivos los borra un Vercel Cron mensual (src/app/api/cron/fotos) con la Storage API.
 */
alter table public.community_settings
  add column maintenance_photo_retention_months integer not null default 12
    constraint community_settings_maintenance_photo_retention_check
    check (maintenance_photo_retention_months in (12, 18, 24, 36));

alter table public.maintenance_requests add column photos_purged_at timestamptz;

-- * Fotos de solicitudes resueltas o descartadas (resolved_at marca ambos cierres) que pasaron el plazo.
create function public.expired_maintenance_photos(p_limit integer default 500)
returns table (id uuid, storage_path text)
language sql stable security definer
set search_path = ''
as $$
  select ph.id, ph.storage_path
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

-- ! Solo el cron (clave secreta, service_role), nunca un usuario.
revoke execute on function public.expired_maintenance_photos, public.forget_maintenance_photos from public, anon, authenticated;
grant execute on function public.expired_maintenance_photos, public.forget_maintenance_photos to service_role;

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
