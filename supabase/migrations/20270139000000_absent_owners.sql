/**
 * * El dueño de una casa arrendada (y su cónyuge) sigue registrado, pero no vive ahí: ve lo de toda la comunidad (muro,
 * * avisos generales y directorio) y no cambia nada. Lo de la casa es de quien la arrienda. Al quitar la marca
 * * "arrendada" lo recupera todo. Ver livesInUnit() en src/lib/residents.ts.
 * *
 * * is_unit_member(), is_unit_holder() y current_unit_ids() son la puerta de casi todas las políticas y funciones de la
 * * casa; aquí se ajustan ellas y las pocas que leen unit_members directo (a quién se le notifica, sobre todo).
 */
create function public.lives_in_unit(p_relation public.unit_relation, p_unit_id uuid) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select p_relation not in ('owner', 'owner_spouse')
    or not exists (select 1 from public.units where id = p_unit_id and rented);
$$;
revoke execute on function public.lives_in_unit from public, anon, authenticated;

-- * Cuando el dueño vuelve, lo de quien arrendó (visitas, certificados) no pasa a ser suyo: cuenta desde que volvió.
alter table public.unit_members add column living_since timestamptz;
comment on column public.unit_members.living_since is 'Cuándo volvió a vivir ahí el dueño o su familia, al dejar de arrendarse; infinity mientras la familia no vuelve y nula si nunca la arrendó.';

-- * Es de esa casa: en una mudanza no va con la persona.
create function public.reset_living_since() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  new.living_since := null;
  return new;
end;
$$;
revoke execute on function public.reset_living_since from public, anon, authenticated;
create trigger unit_members_reset_living_since before update on public.unit_members
  for each row when (new.unit_id is distinct from old.unit_id) execute function public.reset_living_since();

create or replace function public.is_unit_member(p_unit_id uuid) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select public.session_verified() and exists (
    select 1
    from public.unit_members um
    join public.people p on p.id = um.person_id
    where um.unit_id = p_unit_id and p.auth_user_id = (select auth.uid()) and p.active
      and public.lives_in_unit(um.relation, um.unit_id)
  );
$$;

create or replace function public.is_unit_holder(p_unit_id uuid) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select public.session_verified() and exists (
    select 1
    from public.unit_members um
    join public.people p on p.id = um.person_id
    where um.unit_id = p_unit_id
      and um.relation in ('owner', 'owner_spouse', 'tenant')
      and p.auth_user_id = (select auth.uid())
      and p.active
      and public.lives_in_unit(um.relation, um.unit_id)
  );
$$;

create or replace function public.current_unit_ids()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(um.unit_id), '{}')
  from public.unit_members um
  join public.people p on p.id = um.person_id
  where public.session_verified() and p.auth_user_id = (select auth.uid()) and p.active
    and public.lives_in_unit(um.relation, um.unit_id);
$$;

create or replace function public.unit_holders(p_unit_id uuid) returns uuid[]
language sql stable security definer
set search_path = ''
as $$
  select coalesce(array_agg(p.id), '{}')
  from public.unit_members um
  join public.people p on p.id = um.person_id
  where um.unit_id = p_unit_id and um.relation in ('owner', 'owner_spouse', 'tenant') and p.active
    and public.lives_in_unit(um.relation, um.unit_id);
$$;

-- * Quienes viven en la casa, titulares o no: a ellos les llega lo de sus mascotas.
create function public.unit_residents(p_unit_ids uuid[]) returns uuid[]
language sql stable security definer
set search_path = ''
as $$
  select coalesce(array_agg(distinct p.id), '{}')
  from public.unit_members um
  join public.people p on p.id = um.person_id and p.active
  where um.unit_id = any (p_unit_ids) and public.lives_in_unit(um.relation, um.unit_id);
$$;
revoke execute on function public.unit_residents from public, anon, authenticated;

-- * En el certificado de residencia va solo quien vive ahí.
create or replace function public.unit_household(p_unit_id uuid)
returns table (id uuid, full_name text, rut text, foreign_id text)
language sql stable security definer
set search_path = ''
as $$
  select p.id, p.full_name, p.rut, p.foreign_id
  from public.unit_members m
  join public.people p on p.id = m.person_id and p.active
  where m.unit_id = p_unit_id
    and m.community_id = public.current_community_id()
    and public.is_unit_member(p_unit_id)
    and public.lives_in_unit(m.relation, m.unit_id)
  order by p.full_name;
$$;

create or replace function public.parcel_recipients(p public.parcels) returns uuid[]
language sql stable security definer
set search_path = ''
as $$
  select case
    when not p.for_holders then array_remove(array[p.recipient_id], null)
    -- * Una que quedó de quien arrendó no es del dueño que volvió.
    else array(
      select h.id from unnest(public.unit_holders(p.unit_id)) h (id)
      join public.unit_members m on m.person_id = h.id and m.unit_id = p.unit_id
      where p.created_at >= coalesce(m.living_since, '-infinity')
    )
  end;
$$;

create or replace function public.notify_frequent_arrived() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform public.notify_people(
    new.community_id,
    public.unit_holders(new.unit_id),
    'frequent-arrived',
    jsonb_build_object(
      'visitorName', btrim(new.first_name || ' ' || coalesce(new.last_name, '')),
      'unitLabel', (select label from public.units where id = new.unit_id)
    )
  );
  return null;
end;
$$;

create or replace function public.send_pet_notice(p_pet_id uuid, p_reason text, p_note text default null) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  pet public.pets;
  v_note text := nullif(btrim(p_note), '');
  v_id uuid;
begin
  if not public.can_view_pets() then
    raise exception 'Solo la conserjería y la administración avisan a la casa de una mascota.' using errcode = '42501';
  end if;
  -- * Bloquea la ficha: dos avisos a la vez dejarían dos abiertos.
  select * into pet from public.pets
  where id = p_pet_id and community_id = public.current_community_id()
  for update;
  if not found or not pet.active then
    raise exception 'La mascota no existe o fue dada de baja.' using errcode = 'P0002';
  end if;
  if p_reason = 'leash' and pet.species <> 'dog' then
    raise exception 'El aviso de la correa es solo para perros.' using errcode = '22023';
  end if;
  if p_reason = 'other' and v_note is null then
    raise exception 'Escribe qué pasó.' using errcode = '22023';
  end if;

  update public.pet_notices set closed_at = now(), outcome = 'replaced'
  where pet_id = pet.id and closed_at is null;

  insert into public.pet_notices (community_id, pet_id, reason, note)
  values (pet.community_id, pet.id, p_reason, v_note)
  returning id into v_id;

  perform public.notify_people(
    pet.community_id,
    public.unit_residents(array[pet.unit_id]),
    'pet-notice',
    jsonb_build_object('noticeId', v_id, 'petId', pet.id, 'name', pet.name, 'reason', p_reason, 'note', v_note)
  );
  return v_id;
end;
$$;

create or replace function public.send_pet_reminder(p_species text) returns integer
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
    public.unit_residents(v_units),
    'pet-reminder',
    jsonb_build_object('species', p_species)
  );
  return cardinality(v_units);
end;
$$;

create or replace function public.report_pet(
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
  if v_person is null or cardinality(public.current_unit_ids()) = 0 then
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

create or replace function public.publish_announcement(p_id uuid)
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
              and public.lives_in_unit(um.relation, um.unit_id)
          )
        )
    ),
    case when item.push then 'announcement-alert' else 'announcement' end,
    jsonb_build_object('announcementId', item.id, 'title', item.title, 'type', item.kind)
  );
end;
$$;

-- * Cuenta las casas por quienes viven en ellas.
create or replace function public.announcement_read_counts(p_ids uuid[])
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
  join public.unit_members um on um.unit_id = u.id and public.lives_in_unit(um.relation, um.unit_id)
  join public.people p on p.id = um.person_id and p.active
  left join public.announcement_reads r on r.announcement_id = a.id and r.person_id = p.id
  where a.id = any (p_ids)
    and a.community_id = public.current_community_id()
    and (a.all_units or au.unit_id is not null)
    and public.can_publish_announcements()
  group by a.id;
$$;

create or replace function public.indicator_mine(p_unit_id uuid default null)
returns table (month date, metric text, value numeric)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_me uuid := public.current_person_id();
  v_community text := public.current_community_id();
  tz text;
  v_since date;
  v_joined timestamptz;
begin
  if v_me is null then
    return;
  end if;
  select time_zone into tz from public.communities where id = v_community;
  v_since := (public.local_month(now(), tz) - interval '1 month')::date;
  -- * Desde que vive en la vivienda; nula si no es suya, y entonces no cuenta nada de ella.
  select min(greatest(m.created_at, m.living_since)) into v_joined
  from public.unit_members m
  where m.unit_id = p_unit_id and m.person_id = v_me and m.community_id = v_community
    and public.lives_in_unit(m.relation, m.unit_id);

  return query
  select x.m, x.metric, x.value from (
    select public.local_month(e.entered_at, tz) m, 'unit.visits' metric, count(*)::numeric value
    from public.visitor_entries e
    where v_joined is not null and e.community_id = v_community and e.unit_id = p_unit_id
      and e.entered_at >= v_joined
    group by 1
    union all
    select public.local_month(r.starts_at, tz), 'unit.reservations', count(*)
    from public.parking_reservations r
    where v_joined is not null and r.community_id = v_community and r.unit_id = p_unit_id
      and r.cancelled_at is null and r.starts_at >= v_joined
    group by 1
    union all
    select public.local_month(r.starts_at, tz), 'unit.parking_minutes',
      sum(extract(epoch from (r.ends_at - r.starts_at)) / 60)::integer
    from public.parking_reservations r
    where v_joined is not null and r.community_id = v_community and r.unit_id = p_unit_id
      and r.cancelled_at is null and r.starts_at >= v_joined
    group by 1
    union all
    select public.local_month(p.received_at, tz), 'own.parcels', count(*)
    from public.parcels p
    where p.community_id = v_community and v_me = any(public.parcel_recipients(p))
    group by 1
    union all
    select public.local_month(q.created_at, tz), 'own.requests', count(*)
    from public.maintenance_requests q
    where q.community_id = v_community and q.reporter_id = v_me
    group by 1
  ) x
  where x.m >= v_since
  order by 1, 2;
end;
$$;

/**
 * * Vecino que solo es dueño de casas arrendadas: no vive en el condominio. Quien además vive en otra casa sigue siendo
 * * un residente más, y el comité y los demás perfiles conservan lo de su cargo (bloqueado vale como vecino, igual que
 * * en has_any_role()).
 */
create function public.lives_elsewhere(p_person_id uuid) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.people p
    where p.id = p_person_id
      and (p.role = 'resident' or exists (select 1 from public.blocked_people b where b.person_id = p.id))
  )
  and exists (select 1 from public.unit_members m where m.person_id = p_person_id)
  and not exists (
    select 1 from public.unit_members m
    where m.person_id = p_person_id and public.lives_in_unit(m.relation, m.unit_id)
  );
$$;
revoke execute on function public.lives_elsewhere from public, anon, authenticated;

-- * La de la sesión: la usa también la política de subir fotos, que corre con los permisos de cada persona.
create function public.current_person_absent() returns boolean
language sql stable security definer
set search_path = ''
as $$
  select public.lives_elsewhere(public.current_person_id());
$$;
revoke execute on function public.current_person_absent from public, anon;
grant execute on function public.current_person_absent to authenticated;

-- * Solo se informa: no comenta, no reacciona ni crea solicitudes (tampoco cambia las que ya tenía).
create function public.reject_absent_owner() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if public.current_person_absent() then
    raise exception 'Tu casa está arrendada: puedes informarte, pero no participar.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function public.reject_absent_owner from public, anon, authenticated;
create trigger wall_comments_reject_absent before insert on public.wall_comments
  for each row execute function public.reject_absent_owner();
create trigger wall_likes_reject_absent before insert on public.wall_likes
  for each row execute function public.reject_absent_owner();
create trigger maintenance_comments_reject_absent before insert on public.maintenance_comments
  for each row execute function public.reject_absent_owner();
create trigger maintenance_supports_reject_absent before insert on public.maintenance_supports
  for each row execute function public.reject_absent_owner();
create trigger maintenance_requests_reject_absent before insert or update on public.maintenance_requests
  for each row execute function public.reject_absent_owner();
create trigger maintenance_photos_reject_absent before insert or update on public.maintenance_photos
  for each row execute function public.reject_absent_owner();
alter policy "suben fotos a una solicitud que ven" on storage.objects
  with check (
    bucket_id = 'maintenance'
    and (storage.foldername(name))[1] = (select public.current_community_id())
    and not (select public.current_person_absent())
    and exists (
      select 1 from public.maintenance_requests r
      where r.id::text = (storage.foldername(objects.name))[2]
    )
  );

-- * Las mascotas perdidas se avisan a quienes viven en el condominio.

create or replace function public.notify_pet_lost() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.lost_at is null or old.lost_at is not null then
    return null;
  end if;
  perform public.notify_people(
    new.community_id,
    array(
      select id from public.people
      where community_id = new.community_id and active
        and not public.lives_elsewhere(people.id)
        and not exists (
          select 1 from public.notification_settings ns where ns.person_id = people.id and not ns.pets
        )
    ),
    'pet-lost',
    jsonb_build_object(
      'petId', new.id,
      'name', new.name,
      'species', new.species,
      'unitLabel', (select label from public.units where id = new.unit_id)
    )
  );
  return null;
end;
$$;

create or replace function public.notify_pet_found() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.notifications
  set data = data || jsonb_build_object('resolved', case when new.active then 'found' else 'inactive' end)
  where kind = 'pet-lost' and data ->> 'petId' = new.id::text and not data ? 'resolved';

  if new.active then
    perform public.notify_people(
      new.community_id,
      array(
        select id from public.people
        where community_id = new.community_id and active
          and not public.lives_elsewhere(people.id)
          and not exists (
            select 1 from public.notification_settings ns where ns.person_id = people.id and not ns.pets
          )
      ),
      'pet-found',
      jsonb_build_object(
        'petId', new.id,
        'name', new.name,
        'species', new.species,
        'unitLabel', (select label from public.units where id = new.unit_id)
      )
    );
  end if;
  return null;
end;
$$;

-- * Al arrendarla se liberan también las reservas futuras y los permisos por obra del dueño.
create or replace function public.clear_owner_household(p_unit_id uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  delete from public.vehicles where unit_id = p_unit_id;
  update public.pets set active = false where unit_id = p_unit_id and active;
  perform public.remove_frequent_visitors_of(person_id, unit_id), public.cancel_visitor_passes_of(person_id, unit_id),
    public.close_work_permits_of(person_id, unit_id)
  from public.unit_members where unit_id = p_unit_id and relation <> 'tenant';
  update public.parking_reservations set cancelled_at = now(), cancelled_by = public.current_person_id()
  where unit_id = p_unit_id and starts_at > now() and cancelled_at is null and permit_id is null;
  delete from public.expected_parcels where unit_id = p_unit_id;
end;
$$;

create or replace function public.unit_visitor_entries(p_unit_id uuid, p_from timestamptz)
returns table (
  id uuid,
  unit_id uuid,
  kind public.visitor_kind,
  unidentified boolean,
  description text,
  first_name text,
  last_name text,
  plate text,
  parking public.visitor_parking,
  spot_id text,
  reservation_id uuid,
  entered_at timestamptz,
  exited_at timestamptz,
  frequent_visitor_id uuid,
  visitor_pass_id uuid,
  company text
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.unit_id, e.kind, e.unidentified, e.description, e.first_name, e.last_name, e.plate, e.parking,
    e.spot_id, e.reservation_id, e.entered_at, e.exited_at, e.frequent_visitor_id, e.visitor_pass_id, e.company
  from public.visitor_entries e
  join public.unit_members m on m.unit_id = e.unit_id and m.person_id = public.current_person_id()
  where e.unit_id = p_unit_id
    and e.community_id = public.current_community_id()
    and public.is_unit_member(p_unit_id)
    and e.entered_at >= greatest(p_from, now() - interval '30 days', m.created_at, m.living_since)
  order by e.entered_at desc;
$$;

create or replace function public.can_see_certificate(p_unit_id uuid, p_requested_by uuid, p_issued_at timestamptz)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select public.is_unit_member(p_unit_id) and exists (
    select 1 from public.unit_members m
    where m.unit_id = p_unit_id
      and m.person_id = public.current_person_id()
      and (p_issued_at >= greatest(m.created_at, m.living_since) or p_requested_by = m.person_id)
  );
$$;

create or replace function public.set_unit_rented(p_unit_id uuid, p_rented boolean) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_rented boolean;
begin
  if not public.has_any_role('{admin,superadmin}') then
    raise exception 'Solo la administración marca una vivienda como arrendada.' using errcode = '42501';
  end if;
  select rented into v_rented from public.units
  where id = p_unit_id and community_id = public.current_community_id() for update;
  if not found then
    raise exception 'La vivienda no existe.' using errcode = '42501';
  end if;
  if v_rented = p_rented then return; end if;
  if p_rented then
    perform public.clear_owner_household(p_unit_id);
    -- * La familia del dueño también se fue: de baja (se reactiva si vuelven) o, si vive en otra casa, solo sale de esta.
    delete from public.unit_members m
    where m.unit_id = p_unit_id and m.relation = 'other'
      and exists (select 1 from public.unit_members o where o.person_id = m.person_id and o.unit_id <> p_unit_id);
    update public.people p set active = false
    from public.unit_members m
    where m.person_id = p.id and m.unit_id = p_unit_id and m.relation = 'other' and p.active
      and p.id is distinct from public.current_person_id();
  elsif exists (
    select 1 from public.unit_members m join public.people p on p.id = m.person_id and p.active
    where m.unit_id = p_unit_id and m.relation = 'tenant'
  ) then
    raise exception 'En la casa vive un arrendatario.' using errcode = '22023';
  end if;
  update public.units set rented = p_rented where id = p_unit_id;
end;
$$;

/**
 * * Lo que quien arrendó dejó en la casa (reservas, visitas, encomiendas, solicitudes) tampoco lo ve el dueño que volvió.
 * * Políticas restrictivas: se suman a las que ya hay, sin repetirlas, y solo limitan a quien tiene living_since.
 * ! Un mapa vivienda → fecha, que se calcula una vez por consulta con `(select …)` y no por cada fila.
 */
create function public.current_unit_returns() returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select case when public.has_any_role('{concierge,admin,superadmin}') then '{}'::jsonb else (
    select coalesce(jsonb_object_agg(m.unit_id, m.living_since), '{}')
    from public.unit_members m
    where m.person_id = public.current_person_id() and m.living_since is not null
  ) end;
$$;
revoke execute on function public.current_unit_returns from public, anon;
grant execute on function public.current_unit_returns to authenticated;

create policy "quien vuelve no ve lo de quien arrendó" on public.parking_reservations
  as restrictive for select to authenticated
  using (
    created_at >= coalesce(((select public.current_unit_returns()) ->> unit_id::text)::timestamptz, '-infinity')
    or person_id = (select public.current_person_id())
  );
create policy "quien vuelve no ve lo de quien arrendó" on public.parking_work_permits
  as restrictive for select to authenticated
  using (
    created_at >= coalesce(((select public.current_unit_returns()) ->> unit_id::text)::timestamptz, '-infinity')
    or requested_by = (select public.current_person_id())
  );
create policy "quien vuelve no ve lo de quien arrendó" on public.visitor_passes
  as restrictive for select to authenticated
  using (
    created_at >= coalesce(((select public.current_unit_returns()) ->> unit_id::text)::timestamptz, '-infinity')
    or authorized_by = (select public.current_person_id())
  );
create policy "quien vuelve no ve lo de quien arrendó" on public.frequent_visitors
  as restrictive for select to authenticated
  using (
    created_at >= coalesce(((select public.current_unit_returns()) ->> unit_id::text)::timestamptz, '-infinity')
    or requested_by = (select public.current_person_id())
  );
create policy "quien vuelve no ve lo de quien arrendó" on public.parcels
  as restrictive for select to authenticated
  using (
    created_at >= coalesce(((select public.current_unit_returns()) ->> unit_id::text)::timestamptz, '-infinity')
    or recipient_id = (select public.current_person_id())
  );
create policy "quien vuelve no ve lo de quien arrendó" on public.maintenance_requests
  as restrictive for select to authenticated
  using (
    created_at >= coalesce(((select public.current_unit_returns()) ->> unit_id::text)::timestamptz, '-infinity')
    or reporter_id = (select public.current_person_id())
    or unit_id is null
    or (select public.can_manage_maintenance())
  );
-- * Las mascotas del dueño se reactivan al volver: solo se ocultan las que siguen de baja.
create policy "quien vuelve no ve lo de quien arrendó" on public.pets
  as restrictive for select to authenticated
  using (
    active
    or created_at >= coalesce(((select public.current_unit_returns()) ->> unit_id::text)::timestamptz, '-infinity')
    or (select public.can_view_pets())
  );

create or replace function public.maintenance_viewer_info(p_ids uuid[])
returns table (request_id uuid, reporter_id uuid, support_count integer, supported_by_me boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id,
    case when r.reporter_id = public.current_person_id() or public.can_manage_maintenance() then r.reporter_id end,
    (select count(*)::integer from public.maintenance_supports s where s.request_id = r.id),
    exists (
      select 1 from public.maintenance_supports s where s.request_id = r.id and s.person_id = public.current_person_id()
    )
  from public.maintenance_requests r
  where r.id = any (p_ids)
    and public.can_see_maintenance(r.community_id, r.scope, r.unit_id, r.reporter_id)
    -- * La función no pasa por la política de "quien vuelve no ve lo de quien arrendó": la repite.
    and (
      r.created_at >= coalesce((public.current_unit_returns() ->> r.unit_id::text)::timestamptz, '-infinity')
      or r.reporter_id = public.current_person_id()
      or public.can_manage_maintenance()
    );
$$;

create or replace function public.maintenance_comment_authors(p_request_id uuid)
returns table (comment_id uuid, author_id uuid, by_reporter boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id,
    case when c.author_id = public.current_person_id() or public.can_manage_maintenance() then c.author_id end,
    c.author_id is not null and c.author_id = r.reporter_id
  from public.maintenance_comments c
  join public.maintenance_requests r on r.id = c.request_id
  where c.request_id = p_request_id
    and public.can_see_maintenance(r.community_id, r.scope, r.unit_id, r.reporter_id)
    -- * La función no pasa por la política de "quien vuelve no ve lo de quien arrendó": la repite.
    and (
      r.created_at >= coalesce((public.current_unit_returns() ->> r.unit_id::text)::timestamptz, '-infinity')
      or r.reporter_id = public.current_person_id()
      or public.can_manage_maintenance()
    );
$$;

/**
 * * Al cambiar la marca "arrendada", desde cuándo ve la casa el dueño y su familia. En un trigger y no en
 * * set_unit_rented(): la llegada de un arrendatario también la pone (on_tenant_arrived).
 */
create function public.on_unit_rented_changed() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.rented then
    -- * A la familia que se fue no le corresponde nada de quien arriende, aunque se reactive antes de que vuelvan.
    update public.unit_members m set living_since = 'infinity'
    where m.unit_id = new.id and m.relation = 'other'
      and not exists (select 1 from public.people p where p.id = m.person_id and p.active);
  else
    -- * El dueño vuelve, con la familia que salió al arrendarla (o que ya estaba de baja). Quien siguió ahí, no cambia.
    -- ! Nunca a un arrendatario de baja: actualizar su vínculo vuelve a marcar la casa (on_tenant_arrived).
    update public.unit_members m set living_since = now()
    where m.unit_id = new.id
      and (
        m.relation in ('owner', 'owner_spouse')
        or (m.relation = 'other' and (
          m.living_since = 'infinity'
          or not exists (select 1 from public.people p where p.id = m.person_id and p.active)
        ))
      );
  end if;
  return null;
end;
$$;
revoke execute on function public.on_unit_rented_changed from public, anon, authenticated;
create trigger units_rented_changed after update on public.units
  for each row when (new.rented is distinct from old.rented) execute function public.on_unit_rented_changed();
