/**
 * * "Vi una mascota suelta": un vecino le avisa a la caseta que vio una mascota suelta o fecas, y ella la busca en el
 * * censo y avisa a su casa. Y el recordatorio general a todas las casas con perros o gatos, para cuando no se sabe de
 * * cuál son las fecas.
 * ! Tampoco la caseta sabe quién avisó: lo que no sabe no lo puede contar. `created_by` no se puede leer desde la API
 * ! (solo queda en la auditoría, que lee el super administrador, por si alguien avisa en falso).
 */
create table public.pet_reports (
  id uuid primary key default gen_random_uuid(),
  community_id text not null references public.communities (id) on delete cascade,
  kind text not null check (kind in ('loose', 'waste')),
  species text not null check (species in ('dog', 'cat', 'other')),
  place text not null check (char_length(btrim(place)) between 1 and 200),
  photo_path text unique,
  photo_thumb_path text,
  closed_at timestamptz,
  -- * notified: se avisó a su casa; logbook: no está en el censo y quedó en el libro; gone: ya no está.
  outcome text check (outcome in ('notified', 'logbook', 'gone', 'expired')),
  check ((closed_at is null) = (outcome is null)),
  check (photo_thumb_path is null or photo_path is not null)
);

/** Recordatorios generales enviados: uno por semana y tipo como máximo. */
create table public.pet_reminders (
  id uuid primary key default gen_random_uuid(),
  community_id text not null references public.communities (id) on delete cascade,
  species text not null check (species in ('dog', 'cat'))
);
create index pet_reminders_community_idx on public.pet_reminders (community_id, species);

do $$
declare
  t text;
begin
  foreach t in array array['pet_reports', 'pet_reminders'] loop
    execute format(
      'alter table public.%I
        add column created_at timestamptz not null default now(),
        add column created_by uuid,
        add column updated_at timestamptz not null default now(),
        add column updated_by uuid', t
    );
    execute format(
      'create trigger %I before insert or update on public.%I for each row execute function public.set_audit_fields()',
      t || '_audit_fields', t
    );
    execute format(
      'create trigger %I after insert or update or delete on public.%I for each row execute function public.write_audit_log()',
      t || '_audit_log', t
    );
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end;
$$;

create index pet_reports_community_idx on public.pet_reports (community_id, created_at desc);

create policy "el personal ve los avisos de los vecinos" on public.pet_reports
  for select to authenticated
  using (community_id = (select public.current_community_id()) and (select public.can_view_pets()));
grant select (id, community_id, kind, species, place, photo_path, photo_thumb_path, closed_at, outcome, created_at)
  on public.pet_reports to authenticated;
-- * Los recordatorios no se leen desde la API: solo cuentan para no repetirlos.

-- * La foto va en el bucket de las mascotas, en la carpeta "avisos": la ve solo el personal (y quien la subió).
create policy "miembros suben la foto de un aviso de mascota" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'pets'
    and (storage.foldername(name))[1] = (select public.current_community_id())
    and (storage.foldername(name))[2] = 'avisos'
  );
create policy "el personal ve las fotos de los avisos de mascotas" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'pets'
    and (storage.foldername(name))[1] = (select public.current_community_id())
    and (storage.foldername(name))[2] = 'avisos'
    and (select public.can_view_pets())
  );

-- * ---------- Notificaciones ----------

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (
  kind in (
    'maintenance-status',
    'maintenance-reply',
    'maintenance-urgent',
    'frequent-requested',
    'frequent-plate-requested',
    'frequent-removed',
    'frequent-plate-removed',
    'frequent-reviewed',
    'reservation-cancelled',
    'secure-login-reset',
    'contact-change',
    'wall-post',
    'cloud-usage',
    'concierge-pending',
    'pet-lost',
    'pet-found',
    'parcel-arrived',
    'parcel-reminder',
    'parcel-picked-up',
    'parcel-closed',
    'parcel-not-mine',
    'parcel-refused',
    'parcel-unclaimed',
    'frequent-arrived',
    'pass-arrived',
    'contractor-authorized',
    'work-permit-requested',
    'work-permit-granted',
    'work-permit-extended',
    'work-permit-cancelled',
    'committee-responsible',
    'announcement',
    'announcement-alert',
    'logbook-complaint',
    'downtime-scheduled',
    'downtime-reminder',
    'certificate-issued',
    'pet-notice',
    'pet-notice-reply',
    'pet-report',
    'pet-report-reviewed',
    'pet-reminder'
  )
);

-- * A la caseta le llega también al celular. La app repite la lista en pushText() (lib/push.ts).
create or replace function public.is_push_kind(p_kind text) returns boolean
language sql immutable
set search_path = ''
as $$
  select p_kind like 'parcel-%'
    or p_kind in (
      'pet-lost', 'pet-found', 'pet-notice', 'pet-notice-reply', 'pet-report', 'frequent-arrived', 'pass-arrived',
      'announcement-alert', 'downtime-reminder'
    );
$$;

-- * ---------- El aviso del vecino ----------

/** Un residente avisa a la caseta. Como máximo 5 al día por persona. */
create function public.report_pet(
  p_kind text, p_species text, p_place text, p_photo_path text default null, p_photo_thumb_path text default null
) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_person uuid := public.current_person_id();
  v_community text := public.current_community_id();
  v_id uuid;
begin
  if v_person is null or not exists (select 1 from public.unit_members where person_id = v_person) then
    raise exception 'Solo los residentes avisan a la conserjería.' using errcode = '42501';
  end if;
  if exists (
    select 1 from unnest(array[p_photo_path, p_photo_thumb_path]) as path
    where path is not null and not starts_with(path, v_community || '/avisos/')
  ) then
    raise exception 'La foto no llegó bien.' using errcode = '22023';
  end if;
  -- * De a uno por persona: dos envíos a la vez se saltarían el máximo.
  perform pg_advisory_xact_lock(hashtextextended('pet-report:' || v_person, 0));
  if (
    select count(*) from public.pet_reports
    where created_by = v_person and created_at > now() - interval '24 hours'
  ) >= 5 then
    raise exception 'Ya enviaste 5 avisos hoy. Si es urgente, llama a la conserjería.' using errcode = '22023';
  end if;

  insert into public.pet_reports (community_id, kind, species, place, photo_path, photo_thumb_path)
  values (v_community, p_kind, p_species, btrim(p_place), p_photo_path, p_photo_thumb_path)
  returning id into v_id;

  perform public.notify_people(
    v_community,
    array(select id from public.people where community_id = v_community and role = 'concierge' and active),
    'pet-report',
    jsonb_build_object('reportKind', p_kind, 'species', p_species, 'place', btrim(p_place))
  );
  return v_id;
end;
$$;

/** Lo que ya se avisó en la última hora, sin el lugar ni nada más: para no avisar dos veces de lo mismo. */
create function public.recent_pet_reports() returns table (kind text, species text)
language sql stable security definer
set search_path = ''
as $$
  select distinct r.kind, r.species from public.pet_reports r
  where r.community_id = public.current_community_id()
    and r.closed_at is null and r.created_at > now() - interval '1 hour';
$$;

/** Lo cierra el personal. A quien avisó le llega qué se hizo, nunca de quién es la mascota. */
create function public.close_pet_report(p_id uuid, p_outcome text) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  report public.pet_reports;
begin
  if not public.can_view_pets() then
    raise exception 'Solo la conserjería y la administración cierran un aviso.' using errcode = '42501';
  end if;
  if p_outcome is null or p_outcome not in ('notified', 'logbook', 'gone') then
    raise exception 'Elige qué pasó con el aviso.' using errcode = '22023';
  end if;
  update public.pet_reports set closed_at = now(), outcome = p_outcome
  where id = p_id and community_id = public.current_community_id() and closed_at is null
  returning * into report;
  if not found then
    raise exception 'Este aviso ya se cerró.' using errcode = 'P0002';
  end if;
  perform public.notify_people(
    report.community_id, array[report.created_by], 'pet-report-reviewed', jsonb_build_object('outcome', p_outcome)
  );
end;
$$;

-- * ---------- Recordatorio general ----------

/**
 * * A todos los que viven en una casa con perros (o gatos), sin apuntar a nadie. Solo la administración, uno por semana
 * * y tipo. Devuelve a cuántas casas les llegó.
 */
create function public.send_pet_reminder(p_species text) returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  v_community text := public.current_community_id();
  v_units uuid[];
begin
  if not public.has_any_role('{admin,superadmin}') then
    raise exception 'Solo la administración envía un recordatorio general.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('pet-reminder:' || v_community, 0));
  if exists (
    select 1 from public.pet_reminders
    where community_id = v_community and species = p_species and created_at > now() - interval '7 days'
  ) then
    raise exception 'Ya enviaste este recordatorio esta semana.' using errcode = '22023';
  end if;
  select coalesce(array_agg(distinct unit_id), '{}') into v_units from public.pets
  where community_id = v_community and active and species = p_species;
  if cardinality(v_units) = 0 then
    raise exception 'No hay casas con esas mascotas en el censo.' using errcode = '22023';
  end if;

  insert into public.pet_reminders (community_id, species) values (v_community, p_species);
  perform public.notify_people(
    v_community,
    array(
      select m.person_id from public.unit_members m
      join public.people p on p.id = m.person_id and p.active
      where m.unit_id = any (v_units)
    ),
    'pet-reminder',
    jsonb_build_object('species', p_species)
  );
  return cardinality(v_units);
end;
$$;

revoke execute on function public.report_pet, public.recent_pet_reports, public.close_pet_report,
  public.send_pet_reminder from public, anon;
grant execute on function public.report_pet, public.recent_pet_reports, public.close_pet_report,
  public.send_pet_reminder to authenticated;

-- * ---------- Limpieza ----------

/** Cierra los que nadie revisó en una semana: esa mascota ya no está ahí. */
create function public.expire_pet_reports() returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  expired integer;
begin
  update public.pet_reports set closed_at = now(), outcome = 'expired'
  where closed_at is null and created_at < now() - interval '7 days';
  get diagnostics expired = row_count;
  return expired;
end;
$$;

/** Borra los avisos de los vecinos y los recordatorios de más de 30 días. Las fotos las borra el cron mensual. */
create function public.purge_old_pet_reports() returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  deleted integer;
begin
  perform set_config('app.skip_audit', 'on', true);
  delete from public.pet_reports where created_at < now() - interval '30 days';
  get diagnostics deleted = row_count;
  delete from public.pet_reminders where created_at < now() - interval '30 days';
  perform set_config('app.skip_audit', 'off', true);
  return deleted;
end;
$$;
revoke execute on function public.expire_pet_reports, public.purge_old_pet_reports from public, anon, authenticated;

select cron.schedule('expire-pet-reports', '36 5 * * *', $$select public.expire_pet_reports()$$);
select cron.schedule('purge-old-pet-reports', '45 5 * * 0', $$select public.purge_old_pet_reports()$$);

-- * La foto de un aviso vigente no es un archivo sin registro.
create or replace function public.orphan_photo_files(p_limit integer default 500)
returns table (bucket_id text, name text)
language sql stable security definer
set search_path = ''
as $$
  select o.bucket_id, o.name
  from storage.objects o
  where o.bucket_id in ('wall', 'maintenance', 'pets', 'parcels', 'announcements', 'logbook')
    and o.created_at < now() - interval '1 day'
    and not exists (
      select 1 from public.wall_photos w where w.storage_path = o.name or w.thumb_path = o.name
    )
    and not exists (
      select 1 from public.maintenance_photos m where m.storage_path = o.name or m.thumb_path = o.name
    )
    and not exists (
      select 1 from public.pet_photos p where p.storage_path = o.name or p.thumb_path = o.name
    )
    and not exists (
      select 1 from public.parcels e where e.photo_path = o.name or e.photo_thumb_path = o.name
    )
    and not exists (
      select 1 from public.announcement_photos a where a.storage_path = o.name or a.thumb_path = o.name
    )
    and not exists (select 1 from public.announcements d where d.document_path = o.name)
    and not exists (
      select 1 from public.logbook_photos l where l.storage_path = o.name or l.thumb_path = o.name
    )
    and not exists (
      select 1 from public.pet_reports r where r.photo_path = o.name or r.photo_thumb_path = o.name
    )
  order by o.created_at
  limit p_limit;
$$;
