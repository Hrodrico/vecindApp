/**
 * * Libro de novedades (módulo "logbook"): reemplaza al libro de papel de la caseta. Cada turno anota lo que pasa
 * * (novedades) y lo que alguien reclama (reclamos), con la hora. Lo escriben los conserjes; lo leen la administración
 * * y los responsables del comité habilitados. Los vecinos nunca. Un reclamo avisa en la campana y la administración
 * * o el comité lo responden y lo cierran. Nada se borra a mano: quien lo escribió lo corrige en su turno y queda la
 * * versión anterior a la vista, como tachar en el papel.
 */

-- * ---------- Plan e interruptores ----------

create or replace function public.plan_keys()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select '{parking,wall,visitors,community,maintenance,pets,parcels,announcements,logbook,visitorsIdScan,visitorsPass,conciergeShift}'::text[];
$$;

alter table public.community_settings alter column plan_toggles
  set default '{parking,wall,visitors,community,maintenance,pets,parcels,announcements,logbook,visitorsIdScan,visitorsPass,conciergeShift}';

-- * Un condominio que ya usa la app lo tiene contratado pero apagado: la administración lo enciende cuando esté lista.
update public.community_settings
set plan_toggles = array_append(plan_toggles, 'logbook'),
    disabled_toggles = array_append(array_remove(disabled_toggles, 'logbook'), 'logbook')
where not 'logbook' = any (plan_toggles);

-- * Suma committeeLogbook, que parte apagado (`optInFeatures` de src/lib/features.ts).
create or replace function public.set_toggle_enabled(p_key text, p_enabled boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- * Parten apagados: se guardan en enabled_toggles (`optInFeatures` de src/lib/features.ts).
  v_opt_in constant text[] := '{communityCommitteeEdits,committeeVehicles,committeeModules,committeeAnnouncements,committeeLogbook,contactChangeConcierge,loginPasskey,loginTotp,conciergeShift,conciergeCommitteeManage,conciergeWall,conciergeMaintenance,pushNotices,intercom}';
  v_admin_only constant text[] := '{emailNotices,parkingWorkPermit,committeeWall,committeeMaintenance,committeePets}';
begin
  -- * El ingreso y los avisos al celular dependen del dominio y de sus claves: los decide quien mantiene la app.
  if p_key in ('loginPasskey', 'loginTotp', 'pushNotices') and not public.has_any_role('{superadmin}') then
    raise exception 'Solo el super administrador enciende o apaga esta opción.' using errcode = '42501';
  end if;
  if p_key = any (v_opt_in || v_admin_only) then
    if not public.has_any_role('{admin,superadmin}') then
      raise exception 'Solo la administración enciende o apaga esta opción.' using errcode = '42501';
    end if;
  elsif not (public.has_any_role('{admin,superadmin}') or public.committee_can('committeeModules')) then
    raise exception 'Sin permiso para encender o apagar módulos.' using errcode = '42501';
  end if;
  if p_enabled and p_key = any (public.plan_keys()) and not exists (
    select 1 from public.community_settings
    where community_id = public.current_community_id() and p_key = any (plan_toggles)
  ) then
    raise exception 'Ese módulo no está contratado.' using errcode = '42501';
  end if;

  if p_key = any (v_opt_in) then
    update public.community_settings
    set enabled_toggles = case
      when not p_enabled then array_remove(enabled_toggles, p_key)
      when p_key = any (enabled_toggles) then enabled_toggles
      else array_append(enabled_toggles, p_key)
    end
    where community_id = public.current_community_id();
  else
    update public.community_settings
    set disabled_toggles = case
      when p_enabled then array_remove(disabled_toggles, p_key)
      when p_key = any (disabled_toggles) then disabled_toggles
      else array_append(disabled_toggles, p_key)
    end
    where community_id = public.current_community_id();
  end if;
end;
$$;

create or replace function public.committee_can(p_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_any_role('{committee}')
    and exists (
      select 1
      from public.people p
      join public.community_settings s on s.community_id = p.community_id
      where p.id = public.current_person_id()
        and p.committee_responsible
        and case p_key
          when 'communityCommitteeEdits' then
            p_key = any (s.enabled_toggles) and not ('community' = any (s.disabled_toggles))
          when 'committeeAnnouncements' then
            p_key = any (s.enabled_toggles) and not ('announcements' = any (s.disabled_toggles))
          when 'committeeLogbook' then
            p_key = any (s.enabled_toggles) and not ('logbook' = any (s.disabled_toggles))
          when 'committeeWall' then not (s.disabled_toggles && array[p_key, 'wall'])
          when 'committeeMaintenance' then not (s.disabled_toggles && array[p_key, 'maintenance'])
          when 'committeePets' then not (s.disabled_toggles && array[p_key, 'pets'])
          else p_key = any (s.enabled_toggles)
        end
    );
$$;

-- * ---------- Quién ----------

/** El módulo está encendido en el condominio de la sesión. */
create function public.logbook_enabled()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.community_settings
    where community_id = public.current_community_id() and not ('logbook' = any (disabled_toggles))
  );
$$;

/** Escribe en el libro: la caseta (y el super administrador, que tiene todos los permisos). */
create function public.can_write_logbook()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_any_role('{concierge,superadmin}') and public.logbook_enabled();
$$;

/** Responde y cierra los reclamos: la administración y los responsables del comité habilitados. */
create function public.can_answer_logbook()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (public.has_any_role('{admin,superadmin}') or public.committee_can('committeeLogbook'))
    and public.logbook_enabled();
$$;

/** Lee el libro: quien escribe y quien responde. Nunca un vecino. */
create function public.can_read_logbook()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.can_write_logbook() or public.can_answer_logbook();
$$;

/** Fin del turno en que ocurrió `p_at`: el primer cambio de turno después, en la zona del condominio. */
create function public.shift_end_after(p_community text, p_at timestamptz)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  with settings as (
    select s.concierge_shift_times as times, c.time_zone as tz, (p_at at time zone c.time_zone) as local_at
    from public.community_settings s
    join public.communities c on c.id = s.community_id
    where s.community_id = p_community
  )
  select min(candidate) at time zone (select tz from settings)
  from (
    select (local_at::date + t) as candidate from settings, unnest(times) t
    union all
    select (local_at::date + 1 + t) from settings, unnest(times) t
  ) candidates
  where candidate > (select local_at from settings);
$$;

revoke execute on function public.logbook_enabled, public.can_write_logbook, public.can_answer_logbook,
  public.can_read_logbook, public.shift_end_after from public, anon;
grant execute on function public.can_write_logbook, public.can_answer_logbook, public.can_read_logbook
  to authenticated;

/** Nombres de los conserjes: también para el comité que lee el libro, que firma cada registro con uno. */
create or replace function public.concierge_names()
returns table (id uuid, name text)
language sql stable security definer
set search_path = ''
as $$
  select c.id, public.concierge_name(c)
  from public.concierges c
  where c.community_id = public.current_community_id()
    and (
      public.has_any_role('{concierge,admin,superadmin}')
      or public.can_manage_concierges()
      or public.can_read_logbook()
    );
$$;

-- * ---------- Tablas ----------

create table public.logbook_entries (
  id uuid primary key default gen_random_uuid(),
  community_id text not null references public.communities (id) on delete cascade,
  kind text not null check (kind in ('novelty', 'complaint')),
  -- * La hora en que pasó (la del momento si no se dice otra).
  occurred_at timestamptz not null,
  activity text not null check (char_length(btrim(activity)) between 1 and 200),
  notes text not null default '' check (char_length(notes) <= 2000),
  -- * Solo un reclamo nombra una vivienda (ej: ruidos en la Casa 14).
  unit_id uuid references public.units (id) on delete set null,
  status text check (status in ('open', 'closed')),
  response text check (char_length(response) <= 2000),
  responded_at timestamptz,
  responder_id uuid references public.people (id) on delete set null,
  responder_role public.app_role,
  author_id uuid references public.people (id) on delete set null,
  author_role public.app_role not null,
  -- * Conserje de turno que lo escribió (null: nadie se identificó; se muestra "Conserjería").
  concierge_id uuid references public.concierges (id) on delete set null,
  edited_at timestamptz,
  check ((kind = 'complaint') = (status is not null)),
  check (kind = 'complaint' or (unit_id is null and response is null))
);

create index logbook_entries_community_idx on public.logbook_entries (community_id, occurred_at desc);
create index logbook_entries_open_idx on public.logbook_entries (community_id) where status = 'open';

-- * Lo que decía antes de cada corrección, a la vista de quien lee el libro.
create table public.logbook_entry_versions (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.logbook_entries (id) on delete cascade,
  activity text not null,
  notes text not null,
  unit_id uuid references public.units (id) on delete set null,
  replaced_at timestamptz not null default now()
);

create index logbook_entry_versions_entry_idx on public.logbook_entry_versions (entry_id, replaced_at);

-- * En el bucket "logbook": <community_id>/<entry_id>/<id>.webp y su miniatura.
create table public.logbook_photos (
  id uuid primary key default gen_random_uuid(),
  community_id text not null,
  entry_id uuid not null references public.logbook_entries (id) on delete cascade,
  storage_path text not null unique,
  thumb_path text,
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  sort_order integer not null default 0 check (sort_order between 0 and 2),
  unique (entry_id, sort_order)
);

-- * Frases rápidas: lo que se anota en cada turno (ej: "Monitoreo de CCTV sin observaciones").
create table public.logbook_phrases (
  id uuid primary key default gen_random_uuid(),
  community_id text not null references public.communities (id) on delete cascade,
  text text not null check (char_length(btrim(text)) between 1 and 200)
);

create unique index logbook_phrases_text_idx on public.logbook_phrases (community_id, lower(text));

-- * Auditoría igual que el resto de las tablas editables.
do $$
declare
  t text;
begin
  foreach t in array array['logbook_entries', 'logbook_photos', 'logbook_phrases'] loop
    execute format(
      'alter table public.%I
         add column created_at timestamptz not null default now(),
         add column created_by uuid,
         add column updated_at timestamptz not null default now(),
         add column updated_by uuid',
      t
    );
    execute format(
      'create trigger %I before insert or update on public.%I for each row execute function public.set_audit_fields()',
      t || '_audit_fields', t
    );
    execute format(
      'create trigger %I after insert or update or delete on public.%I for each row execute function public.write_audit_log()',
      t || '_audit_log', t
    );
  end loop;
end;
$$;

alter table public.logbook_entries enable row level security;
alter table public.logbook_entry_versions enable row level security;
alter table public.logbook_photos enable row level security;
alter table public.logbook_phrases enable row level security;

create policy "quien lee el libro ve sus registros" on public.logbook_entries
  for select to authenticated
  using (community_id = (select public.current_community_id()) and (select public.can_read_logbook()));

create policy "se ven las versiones de los registros visibles" on public.logbook_entry_versions
  for select to authenticated
  using (exists (select 1 from public.logbook_entries e where e.id = entry_id));

create policy "se ven las fotos de los registros visibles" on public.logbook_photos
  for select to authenticated
  using (exists (select 1 from public.logbook_entries e where e.id = entry_id));

-- * Solo a un registro propio de este turno: después, sus fotos ya no cambian.
create policy "quien lo escribió le sube fotos en su turno" on public.logbook_photos
  for insert to authenticated
  with check (
    community_id = (select public.current_community_id())
    and (select public.can_write_logbook())
    and exists (
      select 1 from public.logbook_entries e
      where e.id = entry_id
        and e.author_id = (select public.current_person_id())
        and now() < public.shift_end_after(e.community_id, e.created_at)
    )
  );

create policy "quien lee el libro ve las frases" on public.logbook_phrases
  for select to authenticated
  using (community_id = (select public.current_community_id()) and (select public.can_read_logbook()));

-- * Un INSERT solo evalúa with check: repite el perfil (ver 20261203000000_fix_insert_policies.sql).
create policy "la caseta y la administración escriben las frases" on public.logbook_phrases
  for all to authenticated
  using (
    community_id = (select public.current_community_id())
    and (select public.has_any_role('{concierge,admin,superadmin}'))
    and (select public.logbook_enabled())
  )
  with check (
    community_id = (select public.current_community_id())
    and (select public.has_any_role('{concierge,admin,superadmin}'))
    and (select public.logbook_enabled())
  );

-- * Los registros los escriben solo las funciones: por la API se leen, se suben fotos y se mantienen las frases.
revoke all on public.logbook_entries, public.logbook_entry_versions, public.logbook_photos, public.logbook_phrases
  from anon, authenticated;
grant select on public.logbook_entries, public.logbook_entry_versions to authenticated;
grant select, insert on public.logbook_photos to authenticated;
grant select, insert, update, delete on public.logbook_phrases to authenticated;

-- * ---------- Escribir ----------

/** Quién recibe un reclamo en la campana: la administración y los responsables del comité habilitados. */
create function public.logbook_readers(p_community text)
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select public.administration_people(p_community) || coalesce(
    (
      select array_agg(p.id)
      from public.people p
      join public.community_settings s on s.community_id = p.community_id
      where p.community_id = p_community
        and p.role = 'committee'
        and p.active
        and p.committee_responsible
        and 'committeeLogbook' = any (s.enabled_toggles)
        and not exists (select 1 from public.blocked_people b where b.person_id = p.id)
    ),
    '{}'
  );
$$;
revoke execute on function public.logbook_readers from public, anon, authenticated;

/** Valida lo que se anota: la vivienda es del condominio y solo va en un reclamo. */
create function public.check_logbook_unit(p_kind text, p_unit_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_unit_id is null then
    return;
  end if;
  if p_kind <> 'complaint' then
    raise exception 'Solo un reclamo nombra una vivienda.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.units where id = p_unit_id and community_id = public.current_community_id()) then
    raise exception 'Elige una vivienda del condominio.' using errcode = '22023';
  end if;
end;
$$;
revoke execute on function public.check_logbook_unit from public, anon, authenticated;

/** Anota en el libro. Quién lo escribe sale de la sesión; un reclamo avisa a quienes lo responden. */
create function public.add_logbook_entry(
  p_kind text,
  p_occurred_at timestamptz,
  p_activity text,
  p_notes text,
  p_unit_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor public.people;
  v_community text := public.current_community_id();
  v_id uuid;
begin
  if not public.can_write_logbook() then
    raise exception 'Solo la conserjería escribe en el libro.' using errcode = '42501';
  end if;
  -- * Se anota lo que ya pasó, del día: no se adelanta ni se reescribe lo de otra semana.
  if p_occurred_at > now() + interval '5 minutes' or p_occurred_at < now() - interval '24 hours' then
    raise exception 'La hora debe ser de las últimas 24 horas.' using errcode = '22023';
  end if;
  perform public.check_logbook_unit(p_kind, p_unit_id);
  select * into actor from public.people where id = public.current_person_id();
  insert into public.logbook_entries (
    community_id, kind, occurred_at, activity, notes, unit_id, status, author_id, author_role, concierge_id
  )
  values (
    v_community, p_kind, p_occurred_at, btrim(p_activity), btrim(coalesce(p_notes, '')), p_unit_id,
    case when p_kind = 'complaint' then 'open' end, actor.id, actor.role, public.current_concierge_id()
  )
  returning id into v_id;
  if p_kind = 'complaint' then
    perform public.notify_people(
      v_community,
      public.logbook_readers(v_community),
      'logbook-complaint',
      jsonb_build_object(
        'entryId', v_id,
        'activity', btrim(p_activity),
        'unitLabel', (select label from public.units where id = p_unit_id)
      )
    );
  end if;
  return v_id;
end;
$$;

/**
 * Corrige un registro: solo quien lo escribió (con el conserje de turno, el mismo conserje) y antes del cambio de
 * turno. Lo que decía queda en logbook_entry_versions.
 */
create function public.correct_logbook_entry(p_id uuid, p_activity text, p_notes text, p_unit_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  item public.logbook_entries;
begin
  select * into item from public.logbook_entries where id = p_id and community_id = public.current_community_id();
  if not found or not public.can_read_logbook() then
    raise exception 'El registro ya no existe.' using errcode = 'P0002';
  end if;
  if not public.can_write_logbook()
    or item.author_id is distinct from public.current_person_id()
    or item.concierge_id is distinct from public.current_concierge_id()
    or now() >= public.shift_end_after(item.community_id, item.created_at)
  then
    raise exception 'Solo quien lo escribió lo corrige, y en su turno.' using errcode = '42501';
  end if;
  perform public.check_logbook_unit(item.kind, p_unit_id);
  if btrim(p_activity) = item.activity and btrim(coalesce(p_notes, '')) = item.notes
    and p_unit_id is not distinct from item.unit_id
  then
    return;
  end if;
  insert into public.logbook_entry_versions (entry_id, activity, notes, unit_id)
  values (item.id, item.activity, item.notes, item.unit_id);
  update public.logbook_entries
  set activity = btrim(p_activity), notes = btrim(coalesce(p_notes, '')), unit_id = p_unit_id, edited_at = now()
  where id = item.id;
end;
$$;

/** Responde un reclamo y, con `p_close`, lo cierra (sin cerrar, lo deja abierto o lo reabre). */
create function public.answer_logbook_complaint(p_id uuid, p_response text, p_close boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  item public.logbook_entries;
  actor public.people;
begin
  if not public.can_answer_logbook() then
    raise exception 'Solo la administración o el comité habilitado responden un reclamo.' using errcode = '42501';
  end if;
  select * into item from public.logbook_entries where id = p_id and community_id = public.current_community_id();
  if not found or item.kind <> 'complaint' then
    raise exception 'El reclamo ya no existe.' using errcode = 'P0002';
  end if;
  if char_length(btrim(coalesce(p_response, ''))) = 0 and item.response is null then
    raise exception 'Escribe la respuesta.' using errcode = '22023';
  end if;
  select * into actor from public.people where id = public.current_person_id();
  update public.logbook_entries
  set response = coalesce(nullif(btrim(coalesce(p_response, '')), ''), response),
      responded_at = case when nullif(btrim(coalesce(p_response, '')), '') is null then responded_at else now() end,
      responder_id = case when nullif(btrim(coalesce(p_response, '')), '') is null then responder_id else actor.id end,
      responder_role = case when nullif(btrim(coalesce(p_response, '')), '') is null then responder_role else actor.role end,
      status = case when p_close then 'closed' else 'open' end
  where id = item.id;
  -- * Cerrado, el aviso en la campana ya no espera nada de nadie.
  if p_close then
    delete from public.notifications where kind = 'logbook-complaint' and data ->> 'entryId' = item.id::text;
  end if;
end;
$$;

revoke execute on function public.add_logbook_entry, public.correct_logbook_entry, public.answer_logbook_complaint
  from public, anon;
grant execute on function public.add_logbook_entry, public.correct_logbook_entry, public.answer_logbook_complaint
  to authenticated;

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
    'logbook-complaint'
  )
);

-- * ---------- Archivos ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logbook', 'logbook', false, 1048576, '{image/webp,image/jpeg}')
on conflict (id) do nothing;

create policy "quien lee el libro ve sus fotos" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'logbook'
    and exists (select 1 from public.logbook_entries e where e.id::text = (storage.foldername(name))[2])
  );
create policy "quien lo escribió sube sus fotos en su turno" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'logbook'
    and (storage.foldername(name))[1] = (select public.current_community_id())
    and exists (
      select 1 from public.logbook_entries e
      where e.id::text = (storage.foldername(name))[2]
        and e.author_id = (select public.current_person_id())
        and now() < public.shift_end_after(e.community_id, e.created_at)
    )
  );
-- * Si una foto falla al guardarse, quien la subió la borra (no quedan archivos huérfanos).
create policy "quien subió una foto del libro la borra" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'logbook'
    and (storage.foldername(name))[1] = (select public.current_community_id())
    and owner_id = (select auth.uid())::text
  );

-- * ---------- Plazo de conservación ----------

alter table public.community_settings
  add column logbook_retention_months integer not null default 24
    constraint community_settings_logbook_retention_check check (logbook_retention_months in (12, 18, 24, 36));

/** Borra los registros pasado su plazo, con sus versiones y fotos (los archivos, el cron mensual de la app). */
create function public.purge_old_logbook() returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  deleted integer;
begin
  perform set_config('app.skip_audit', 'on', true);
  delete from public.logbook_entries e
  using public.community_settings s
  where s.community_id = e.community_id
    and e.occurred_at < now() - make_interval(months => s.logbook_retention_months);
  get diagnostics deleted = row_count;
  delete from public.notifications n
  where n.kind = 'logbook-complaint'
    and not exists (select 1 from public.logbook_entries e where e.id::text = n.data ->> 'entryId');
  perform set_config('app.skip_audit', 'off', true);
  return deleted;
end;
$$;
revoke execute on function public.purge_old_logbook from public, anon, authenticated;

select cron.schedule('purge-old-logbook', '15 5 * * 0', $$select public.purge_old_logbook()$$);

-- * ---------- Espacio en la nube ----------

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
  order by o.created_at
  limit p_limit;
$$;

drop function public.cloud_usage();
create function public.cloud_usage()
returns table (
  database_bytes bigint, wall_bytes bigint, maintenance_bytes bigint, pets_bytes bigint, parcels_bytes bigint,
  announcements_bytes bigint, logbook_bytes bigint
)
language sql stable security definer
set search_path = ''
as $$
  select
    pg_database_size(current_database()),
    coalesce(sum((o.metadata ->> 'size')::bigint) filter (where o.bucket_id = 'wall'), 0)::bigint,
    coalesce(sum((o.metadata ->> 'size')::bigint) filter (where o.bucket_id = 'maintenance'), 0)::bigint,
    coalesce(sum((o.metadata ->> 'size')::bigint) filter (where o.bucket_id = 'pets'), 0)::bigint,
    coalesce(sum((o.metadata ->> 'size')::bigint) filter (where o.bucket_id = 'parcels'), 0)::bigint,
    coalesce(sum((o.metadata ->> 'size')::bigint) filter (where o.bucket_id = 'announcements'), 0)::bigint,
    coalesce(sum((o.metadata ->> 'size')::bigint) filter (where o.bucket_id = 'logbook'), 0)::bigint
  from storage.objects o
  where (select public.has_any_role('{superadmin}'))
    and o.bucket_id in ('wall', 'maintenance', 'pets', 'parcels', 'announcements', 'logbook')
    and (storage.foldername(o.name))[1] = (select public.current_community_id())
  having (select public.has_any_role('{superadmin}'));
$$;

revoke execute on function public.cloud_usage from public, anon;
grant execute on function public.cloud_usage to authenticated;

create or replace function public.check_cloud_usage() returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  s record;
  v_database numeric := pg_database_size(current_database());
  v_photos numeric;
  v_database_percent numeric;
  v_photos_percent numeric;
  warned integer := 0;
begin
  for s in select community_id, cloud_warning_sent from public.community_settings loop
    select coalesce(sum((o.metadata ->> 'size')::bigint), 0) into v_photos
    from storage.objects o
    where o.bucket_id in ('wall', 'maintenance', 'pets', 'parcels', 'announcements', 'logbook')
      and (storage.foldername(o.name))[1] = s.community_id;
    v_database_percent := round(v_database / 500000000 * 100, 1);
    v_photos_percent := round(v_photos / 1000000000 * 100, 1);

    if v_database_percent >= 80 or v_photos_percent >= 80 then
      if not s.cloud_warning_sent then
        perform public.notify_people(
          s.community_id,
          array(select id from public.people where community_id = s.community_id and role = 'superadmin' and active),
          'cloud-usage',
          jsonb_build_object('databasePercent', v_database_percent, 'photosPercent', v_photos_percent)
        );
        update public.community_settings set cloud_warning_sent = true where community_id = s.community_id;
        warned := warned + 1;
      end if;
    elsif s.cloud_warning_sent then
      update public.community_settings set cloud_warning_sent = false where community_id = s.community_id;
    end if;
  end loop;
  return warned;
end;
$$;
