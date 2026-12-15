/**
 * * Avisos (módulo "announcements"): el canal de la conserjería y la administración con la comunidad (trabajos, cortes,
 * * algo perdido, comunicados). Reemplaza el estado de WhatsApp de la caseta. Sin comentarios ni me gusta: no es el
 * * muro. Se publican para todo el condominio o para las casas elegidas, y las demás no los ven ni reciben nada.
 * * Quien publica ve cuántas viviendas lo leyeron; solo el super administrador, quiénes.
 */

-- * ---------- Plan e interruptores ----------

create or replace function public.plan_keys()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select '{parking,wall,visitors,community,maintenance,pets,parcels,announcements,visitorsIdScan,visitorsPass,conciergeShift}'::text[];
$$;

alter table public.community_settings alter column plan_toggles
  set default '{parking,wall,visitors,community,maintenance,pets,parcels,announcements,visitorsIdScan,visitorsPass,conciergeShift}';

-- * Un condominio que ya usa la app lo tiene contratado pero apagado: la administración lo enciende cuando esté lista.
update public.community_settings
set plan_toggles = array_append(plan_toggles, 'announcements'),
    disabled_toggles = array_append(array_remove(disabled_toggles, 'announcements'), 'announcements')
where not 'announcements' = any (plan_toggles);

-- * Suma committeeAnnouncements, que parte apagado (`optInFeatures` de src/lib/features.ts).
create or replace function public.set_toggle_enabled(p_key text, p_enabled boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- * Parten apagados: se guardan en enabled_toggles (`optInFeatures` de src/lib/features.ts).
  v_opt_in constant text[] := '{communityCommitteeEdits,committeeVehicles,committeeModules,committeeAnnouncements,contactChangeConcierge,loginPasskey,loginTotp,conciergeShift,conciergeCommitteeManage,conciergeWall,conciergeMaintenance,pushNotices,intercom}';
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
          when 'committeeWall' then not (s.disabled_toggles && array[p_key, 'wall'])
          when 'committeeMaintenance' then not (s.disabled_toggles && array[p_key, 'maintenance'])
          when 'committeePets' then not (s.disabled_toggles && array[p_key, 'pets'])
          else p_key = any (s.enabled_toggles)
        end
    );
$$;

/** Publica avisos: la caseta, la administración y los responsables del comité habilitados, con el módulo encendido. */
create function public.can_publish_announcements()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (public.has_any_role('{concierge,admin,superadmin}') or public.committee_can('committeeAnnouncements'))
    and exists (
      select 1 from public.community_settings
      where community_id = public.current_community_id() and not ('announcements' = any (disabled_toggles))
    );
$$;

/** Hoy en la zona horaria del condominio de la sesión. */
create function public.community_today()
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select (now() at time zone time_zone)::date from public.communities where id = public.current_community_id();
$$;

revoke execute on function public.can_publish_announcements, public.community_today from public, anon;
grant execute on function public.can_publish_announcements, public.community_today to authenticated;

-- * ---------- Tablas ----------

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  community_id text not null references public.communities (id) on delete cascade,
  kind text not null check (kind in ('works', 'service', 'lost_found', 'notice')),
  title text not null check (char_length(btrim(title)) between 1 and 100),
  body text not null default '' check (char_length(body) <= 2000),
  -- * Cuándo ocurre, en la hora del condominio. Si to_time es menor que from_time, termina al día siguiente.
  event_on date,
  from_time time,
  to_time time,
  -- * Último día en que se muestra como vigente.
  visible_until date not null,
  -- * false: solo las viviendas de announcement_units.
  all_units boolean not null default true,
  push boolean not null default false,
  -- * null: borrador, mientras se suben las fotos y el documento.
  published_at timestamptz,
  -- * Ya terminó o ya apareció.
  resolved_at timestamptz,
  edited_at timestamptz,
  author_id uuid references public.people (id) on delete set null,
  author_role public.app_role not null,
  -- * Conserje de turno que lo publicó.
  concierge_id uuid references public.concierges (id) on delete set null,
  document_path text unique,
  document_name text check (char_length(document_name) <= 120),
  document_bytes integer check (document_bytes > 0),
  check (event_on is not null or (from_time is null and to_time is null)),
  check ((document_path is null) = (document_name is null) and (document_path is null) = (document_bytes is null))
);

create index announcements_community_idx on public.announcements (community_id, published_at desc);

create table public.announcement_units (
  announcement_id uuid not null references public.announcements (id) on delete cascade,
  unit_id uuid not null references public.units (id) on delete cascade,
  primary key (announcement_id, unit_id)
);

create index announcement_units_unit_idx on public.announcement_units (unit_id);

-- * En el bucket "announcements": <community_id>/<announcement_id>/<id>.webp y su miniatura.
create table public.announcement_photos (
  id uuid primary key default gen_random_uuid(),
  community_id text not null,
  announcement_id uuid not null references public.announcements (id) on delete cascade,
  storage_path text not null unique,
  thumb_path text,
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  sort_order integer not null default 0 check (sort_order between 0 and 2),
  unique (announcement_id, sort_order)
);

create table public.announcement_reads (
  announcement_id uuid not null references public.announcements (id) on delete cascade,
  person_id uuid not null references public.people (id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (announcement_id, person_id)
);

create index announcement_reads_person_idx on public.announcement_reads (person_id);

alter table public.announcements enable row level security;
alter table public.announcement_units enable row level security;
alter table public.announcement_photos enable row level security;
alter table public.announcement_reads enable row level security;

-- * Cada vecino ve solo sus propias viviendas en la lista: a qué otras casas llegó no le corresponde.
create policy "quien publica ve las viviendas de un aviso; cada vecino, las suyas" on public.announcement_units
  for select to authenticated
  using ((select public.can_publish_announcements()) or public.is_unit_member(unit_id));

/**
 * * Quien publica ve todos (los borradores, solo los suyos). El resto, los de todo el condominio y los de sus casas.
 * ! Lo perdido o encontrado deja de verse para los vecinos apenas se cierra o vence: la foto puede tener datos de
 * ! alguien (un pase escolar). Repite visibleToNeighbors() de src/lib/announcements.ts.
 */
create policy "cada persona ve los avisos que le llegan" on public.announcements
  for select to authenticated
  using (
    community_id = (select public.current_community_id())
    and (
      (published_at is null and author_id = (select public.current_person_id()))
      or (
        published_at is not null
        and (
          (select public.can_publish_announcements())
          or (
            (
              all_units
              or exists (
                select 1 from public.announcement_units u
                where u.announcement_id = announcements.id and public.is_unit_member(u.unit_id)
              )
            )
            and (
              kind <> 'lost_found'
              or (resolved_at is null and visible_until >= (select public.community_today()))
            )
          )
        )
      )
    )
  );

create policy "su autor o la administración borran un aviso" on public.announcements
  for delete to authenticated
  using (
    community_id = (select public.current_community_id())
    and (
      (select public.has_any_role('{admin,superadmin}'))
      or (author_id = (select public.current_person_id()) and (select public.can_publish_announcements()))
    )
  );

create policy "se ven las fotos de los avisos visibles" on public.announcement_photos
  for select to authenticated
  using (exists (select 1 from public.announcements a where a.id = announcement_id));

-- * Solo a un borrador propio: una vez publicado, el aviso no cambia sus fotos.
create policy "el autor sube fotos a su borrador" on public.announcement_photos
  for insert to authenticated
  with check (
    community_id = (select public.current_community_id())
    and exists (
      select 1 from public.announcements a
      where a.id = announcement_id
        and a.published_at is null
        and a.author_id = (select public.current_person_id())
    )
    and (select public.can_publish_announcements())
  );

create policy "cada persona ve sus lecturas" on public.announcement_reads
  for select to authenticated
  using (person_id = (select public.current_person_id()));

-- * Se escriben con las funciones; por la API solo se leen, se suben fotos a un borrador y se borra un aviso.
revoke all on public.announcements, public.announcement_units, public.announcement_photos, public.announcement_reads
  from anon, authenticated;
grant select, delete on public.announcements to authenticated;
grant select on public.announcement_units, public.announcement_reads to authenticated;
grant select, insert on public.announcement_photos to authenticated;

-- * Auditoría igual que el resto de las tablas editables.
do $$
declare
  t text;
begin
  foreach t in array array['announcements', 'announcement_photos'] loop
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

-- * ---------- Escribir ----------

/** El aviso que se corrige o se cierra: lo toca su autor (si aún publica) o la administración. */
create function public.editable_announcement(p_id uuid)
returns public.announcements
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  item public.announcements;
begin
  select * into item from public.announcements
  where id = p_id and community_id = public.current_community_id();
  if not found then
    raise exception 'El aviso ya no existe.' using errcode = 'P0002';
  end if;
  if not public.can_publish_announcements()
    or not (public.has_any_role('{admin,superadmin}') or item.author_id is not distinct from public.current_person_id())
  then
    raise exception 'Solo quien lo publicó o la administración cambian este aviso.' using errcode = '42501';
  end if;
  return item;
end;
$$;
revoke execute on function public.editable_announcement from public, anon, authenticated;

/** Crea el borrador. Quién lo escribe sale de la sesión, nunca de la app. Sin viviendas, es para todo el condominio. */
create function public.create_announcement(
  p_kind text,
  p_title text,
  p_body text,
  p_event_on date,
  p_from_time time,
  p_to_time time,
  p_visible_until date,
  p_unit_ids uuid[],
  p_push boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor public.people;
  v_community text := public.current_community_id();
  v_units uuid[] := coalesce(p_unit_ids, '{}');
  v_id uuid;
begin
  if not public.can_publish_announcements() then
    raise exception 'Tu perfil no publica avisos.' using errcode = '42501';
  end if;
  if p_visible_until < public.community_today() then
    raise exception 'El aviso ya habría vencido.' using errcode = '22023';
  end if;
  select * into actor from public.people where id = public.current_person_id();
  -- * Un borrador no es un movimiento: a la auditoría llega al publicarlo.
  perform set_config('app.skip_audit', 'on', true);
  insert into public.announcements (
    community_id, kind, title, body, event_on, from_time, to_time, visible_until, all_units, push, author_id,
    author_role, concierge_id
  )
  values (
    v_community, p_kind, btrim(p_title), btrim(coalesce(p_body, '')), p_event_on, p_from_time, p_to_time,
    p_visible_until, cardinality(v_units) = 0, p_push, actor.id, actor.role, public.current_concierge_id()
  )
  returning id into v_id;
  insert into public.announcement_units (announcement_id, unit_id)
  select v_id, u.id from public.units u where u.community_id = v_community and u.id = any (v_units);
  perform set_config('app.skip_audit', 'off', true);
  if cardinality(v_units) > 0 and not exists (
    select 1 from public.announcement_units where announcement_id = v_id
  ) then
    raise exception 'Elige viviendas del condominio.' using errcode = '22023';
  end if;
  return v_id;
end;
$$;

/** Deja el documento (PDF) en un borrador propio. El archivo ya está en el bucket. */
create function public.set_announcement_document(p_id uuid, p_path text, p_name text, p_bytes integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  item public.announcements := public.editable_announcement(p_id);
begin
  if item.published_at is not null or item.author_id is distinct from public.current_person_id() then
    raise exception 'El documento se agrega antes de publicar.' using errcode = '42501';
  end if;
  if p_path not like item.community_id || '/' || item.id || '/%' then
    raise exception 'El documento no es de este aviso.' using errcode = '42501';
  end if;
  perform set_config('app.skip_audit', 'on', true);
  update public.announcements
  set document_path = p_path, document_name = p_name, document_bytes = p_bytes
  where id = p_id;
  perform set_config('app.skip_audit', 'off', true);
end;
$$;

/** Lo publica y avisa en la campana a quienes les llega. Con `push`, además al celular. */
create function public.publish_announcement(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  item public.announcements := public.editable_announcement(p_id);
begin
  if item.published_at is not null then
    return;
  end if;
  if item.author_id is distinct from public.current_person_id() then
    raise exception 'Solo quien lo escribió lo publica.' using errcode = '42501';
  end if;
  update public.announcements set published_at = now() where id = p_id;
  perform public.notify_people(
    item.community_id,
    array(
      select p.id from public.people p
      where p.community_id = item.community_id
        and p.active
        and (
          item.all_units
          -- * A casas elegidas: ellas y la administración, que sabe lo que publica la caseta.
          or p.role = 'admin'
          or exists (
            select 1
            from public.unit_members um
            join public.announcement_units au on au.unit_id = um.unit_id
            where um.person_id = p.id and au.announcement_id = item.id
          )
        )
    ),
    case when item.push then 'announcement-alert' else 'announcement' end,
    jsonb_build_object('announcementId', item.id, 'title', item.title, 'type', item.kind)
  );
end;
$$;

/** Corrige el texto y las fechas. A quién le llega y sus fotos no cambian: ya se avisó. */
create function public.update_announcement(
  p_id uuid,
  p_title text,
  p_body text,
  p_event_on date,
  p_from_time time,
  p_to_time time,
  p_visible_until date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  item public.announcements := public.editable_announcement(p_id);
begin
  update public.announcements
  set title = btrim(p_title),
      body = btrim(coalesce(p_body, '')),
      event_on = p_event_on,
      from_time = p_from_time,
      to_time = p_to_time,
      visible_until = p_visible_until,
      edited_at = now()
  where id = p_id;
  -- * La campana muestra el título corregido.
  update public.notifications
  set data = data || jsonb_build_object('title', btrim(p_title))
  where community_id = item.community_id
    and kind in ('announcement', 'announcement-alert')
    and data ->> 'announcementId' = p_id::text;
end;
$$;

/** "Ya terminó" o "Ya apareció": deja de estar vigente; con false, vuelve a mostrarse. */
create function public.resolve_announcement(p_id uuid, p_resolved boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  item public.announcements;
begin
  -- * Lo cierra cualquiera que publique: las llaves que avisó un conserje las entrega el del turno siguiente.
  select * into item from public.announcements
  where id = p_id and community_id = public.current_community_id() and published_at is not null;
  if not found then
    raise exception 'El aviso ya no existe.' using errcode = 'P0002';
  end if;
  if not public.can_publish_announcements() then
    raise exception 'Tu perfil no publica avisos.' using errcode = '42501';
  end if;
  update public.announcements
  set resolved_at = case when p_resolved then coalesce(resolved_at, now()) end
  where id = p_id;
  update public.notifications
  set data = case when p_resolved then data || '{"resolved": true}' else data - 'resolved' end
  where community_id = item.community_id
    and kind in ('announcement', 'announcement-alert')
    and data ->> 'announcementId' = p_id::text;
end;
$$;

-- * Al borrar un aviso, sus notificaciones: no llevan a ninguna parte.
create function public.drop_announcement_notices()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.notifications
  where community_id = old.community_id
    and kind in ('announcement', 'announcement-alert')
    and data ->> 'announcementId' = old.id::text;
  return null;
end;
$$;
revoke execute on function public.drop_announcement_notices from public, anon, authenticated;

create trigger drop_announcement_notices after delete on public.announcements
  for each row execute function public.drop_announcement_notices();

-- * ---------- Quién lo leyó ----------

/** Lo abrió la persona de la sesión: queda su lectura y se marca leída su notificación. */
create function public.mark_announcement_read(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := public.current_person_id();
begin
  if me is null or not exists (
    select 1 from public.announcements a
    where a.id = p_id
      and a.community_id = public.current_community_id()
      and a.published_at is not null
      and (
        a.all_units
        or public.can_publish_announcements()
        or exists (
          select 1 from public.announcement_units u
          where u.announcement_id = a.id and public.is_unit_member(u.unit_id)
        )
      )
  ) then
    return;
  end if;
  insert into public.announcement_reads (announcement_id, person_id) values (p_id, me) on conflict do nothing;
  update public.notifications set read_at = now()
  where person_id = me
    and read_at is null
    and kind in ('announcement', 'announcement-alert')
    and data ->> 'announcementId' = p_id::text;
end;
$$;

/**
 * * Viviendas donde alguien lo abrió, de las que lo recibieron (con al menos una persona activa). Solo para quien
 * * publica, y sin decir cuáles.
 */
create function public.announcement_read_counts(p_ids uuid[])
returns table (announcement_id uuid, read_units integer, total_units integer)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id,
    count(distinct um.unit_id) filter (where r.person_id is not null)::integer,
    count(distinct um.unit_id)::integer
  from public.announcements a
  join public.units u on u.community_id = a.community_id
  left join public.announcement_units au on au.announcement_id = a.id and au.unit_id = u.id
  join public.unit_members um on um.unit_id = u.id
  join public.people p on p.id = um.person_id and p.active
  left join public.announcement_reads r on r.announcement_id = a.id and r.person_id = p.id
  where a.id = any (p_ids)
    and a.community_id = public.current_community_id()
    and (a.all_units or au.unit_id is not null)
    and public.can_publish_announcements()
  group by a.id;
$$;

/** Quiénes lo leyeron y cuándo: solo el super administrador (al resto, vacío). */
create function public.announcement_readers(p_id uuid)
returns table (person_name text, unit_label text, read_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select p.full_name, string_agg(u.label, ', ' order by u.label), r.read_at
  from public.announcement_reads r
  join public.announcements a on a.id = r.announcement_id and a.community_id = public.current_community_id()
  join public.people p on p.id = r.person_id
  left join public.unit_members um on um.person_id = p.id
  left join public.units u on u.id = um.unit_id
  where r.announcement_id = p_id and public.has_any_role('{superadmin}')
  group by p.id, p.full_name, r.read_at
  order by r.read_at desc;
$$;

revoke execute on function public.create_announcement, public.set_announcement_document, public.publish_announcement,
  public.update_announcement, public.resolve_announcement, public.mark_announcement_read,
  public.announcement_read_counts, public.announcement_readers from public, anon;
grant execute on function public.create_announcement, public.set_announcement_document, public.publish_announcement,
  public.update_announcement, public.resolve_announcement, public.mark_announcement_read,
  public.announcement_read_counts, public.announcement_readers to authenticated;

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
    'announcement-alert'
  )
);

create or replace function public.is_push_kind(p_kind text) returns boolean
language sql immutable
set search_path = ''
as $$
  select p_kind like 'parcel-%'
    or p_kind in ('pet-lost', 'pet-found', 'frequent-arrived', 'pass-arrived', 'announcement-alert');
$$;

-- * ---------- Archivos ----------

-- * Fotos y documento en un bucket privado propio: el archivo lo lee solo quien ve el aviso.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('announcements', 'announcements', false, 2621440, '{image/webp,image/jpeg,application/pdf}')
on conflict (id) do nothing;

create policy "quien ve el aviso ve sus archivos" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'announcements'
    and exists (select 1 from public.announcements a where a.id::text = (storage.foldername(name))[2])
  );
create policy "quien publica sube archivos a su borrador" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'announcements'
    and (storage.foldername(name))[1] = (select public.current_community_id())
    and exists (
      select 1 from public.announcements a
      where a.id::text = (storage.foldername(name))[2]
        and a.published_at is null
        and a.author_id = (select public.current_person_id())
    )
  );
-- * Primero se borra el aviso y después sus archivos: quien los subió o la administración.
create policy "su autor o la administración borran los archivos de un aviso" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'announcements'
    and (storage.foldername(name))[1] = (select public.current_community_id())
    and (owner_id = (select auth.uid())::text or (select public.has_any_role('{admin,superadmin}')))
  );
-- ! La API de Storage borra solo lo que también se puede leer: sin el aviso, esta política lo permite a los mismos.
create policy "su autor o la administración ven los archivos que borran" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'announcements'
    and (storage.foldername(name))[1] = (select public.current_community_id())
    and (owner_id = (select auth.uid())::text or (select public.has_any_role('{admin,superadmin}')))
  );

-- * ---------- Plazo de conservación ----------

alter table public.community_settings
  add column announcement_retention_months integer not null default 12
    constraint community_settings_announcement_retention_check check (announcement_retention_months in (12, 18, 24, 36));

/**
 * * Borra los avisos pasado su plazo desde el último día en que se mostraron, con quién los leyó, y los borradores que
 * * quedaron a medias. Sus archivos quedan sin registro y los borra el cron mensual de la app (orphan_photo_files()).
 */
create function public.purge_old_announcements() returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  deleted integer;
begin
  perform set_config('app.skip_audit', 'on', true);
  delete from public.announcements a
  using public.community_settings s
  where s.community_id = a.community_id
    and (
      a.visible_until < current_date - make_interval(months => s.announcement_retention_months)
      or (a.published_at is null and a.created_at < now() - interval '1 day')
    );
  get diagnostics deleted = row_count;
  perform set_config('app.skip_audit', 'off', true);
  return deleted;
end;
$$;
revoke execute on function public.purge_old_announcements from public, anon, authenticated;

select cron.schedule('purge-old-announcements', '10 5 * * 0', $$select public.purge_old_announcements()$$);

-- * ---------- Espacio en la nube ----------

create or replace function public.orphan_photo_files(p_limit integer default 500)
returns table (bucket_id text, name text)
language sql stable security definer
set search_path = ''
as $$
  select o.bucket_id, o.name
  from storage.objects o
  where o.bucket_id in ('wall', 'maintenance', 'pets', 'parcels', 'announcements')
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
  order by o.created_at
  limit p_limit;
$$;

drop function public.cloud_usage();
create function public.cloud_usage()
returns table (
  database_bytes bigint, wall_bytes bigint, maintenance_bytes bigint, pets_bytes bigint, parcels_bytes bigint,
  announcements_bytes bigint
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
    coalesce(sum((o.metadata ->> 'size')::bigint) filter (where o.bucket_id = 'announcements'), 0)::bigint
  from storage.objects o
  where (select public.has_any_role('{superadmin}'))
    and o.bucket_id in ('wall', 'maintenance', 'pets', 'parcels', 'announcements')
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
    where o.bucket_id in ('wall', 'maintenance', 'pets', 'parcels', 'announcements')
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
