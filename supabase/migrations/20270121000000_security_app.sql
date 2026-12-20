/**
 * * Revisión de seguridad del 2026-12-17, segunda parte: lo que también cambia la app.
 * * 6) La vivienda lee sus visitas solo con unit_visitor_entries(): sin RUT, documento, teléfono ni notas, de los
 * *    últimos 30 días y desde que vive ahí. La tabla la lee solo el personal.
 * * 7) Quién reportó una solicitud (y quién escribió, subió una foto o apoyó) no se lee por la API: se ocultan las
 * *    columnas que lo identifican y las funciones de abajo entregan el id solo a esa persona y a la gestión.
 * * 8) Las reglas de las reservas viven en community_settings y las hace cumplir reserve_parking_spot(): un vecino ya
 * *    no inserta reservas directo.
 */

-- * 6) Visitas -------------------------------------------------------------------------------------------------

drop policy "la vivienda ve sus visitas y el personal todas" on public.visitor_entries;

create policy "el personal ve las visitas" on public.visitor_entries
  for select to authenticated
  using (
    community_id = (select public.current_community_id())
    and (select public.has_any_role('{concierge,admin,superadmin}'))
  );

/**
 * * Lo que la vivienda ve de sus visitas: lo mismo que muestra la app. Desde p_from, sin pasar de 30 días atrás
 * * ni de cuando la persona llegó a la vivienda (las visitas de ocupantes anteriores no son suyas).
 */
create function public.unit_visitor_entries(p_unit_id uuid, p_from timestamptz)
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
    and e.entered_at >= greatest(p_from, now() - interval '30 days', m.created_at)
  order by e.entered_at desc;
$$;

revoke all on function public.unit_visitor_entries(uuid, timestamptz) from public, anon;
grant execute on function public.unit_visitor_entries(uuid, timestamptz) to authenticated;

-- * 7) Quién reportó ---------------------------------------------------------------------------------------------

/**
 * * Quién ve una solicitud, en un solo lugar: la política de la tabla y las funciones de abajo.
 * * Las comunes, todo el condominio; las de una vivienda, esa vivienda, quien la reportó y la gestión (el comité,
 * * solo si la administración se lo habilitó: can_manage_maintenance(), como dejó 20270110000000_committee_and_plan).
 */
create function public.can_see_maintenance(p_community text, p_scope public.maintenance_scope, p_unit_id uuid, p_reporter_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_community = public.current_community_id()
    and (
      p_scope = 'common'
      or public.is_unit_member(p_unit_id)
      or p_reporter_id = public.current_person_id()
      or public.can_manage_maintenance()
    );
$$;

revoke all on function public.can_see_maintenance(text, public.maintenance_scope, uuid, uuid) from public, anon;
grant execute on function public.can_see_maintenance(text, public.maintenance_scope, uuid, uuid) to authenticated;

alter policy "el condominio ve las comunes; la vivienda, las suyas" on public.maintenance_requests
  using ((select public.can_see_maintenance(community_id, scope, unit_id, reporter_id)));

-- ! RLS no oculta columnas: sin estas, el id de quien reportó o escribió se cruza con su nombre en el muro.
revoke select on public.maintenance_requests, public.maintenance_updates, public.maintenance_photos,
  public.maintenance_comments from authenticated;
grant select (id, community_id, title, description, category, priority, scope, unit_id, status, assignee, started_at,
  resolved_at, created_at, updated_at, confirmed_at, confirmed_by_reporter, photos_purged_at)
  on public.maintenance_requests to authenticated;
grant select (id, community_id, request_id, status, note, author_name, created_at, updated_at)
  on public.maintenance_updates to authenticated;
grant select (id, community_id, request_id, storage_path, thumb_path, width, height, sort_order, kind, created_at,
  updated_at) on public.maintenance_photos to authenticated;
grant select (id, community_id, request_id, body, author_name, created_at, updated_at)
  on public.maintenance_comments to authenticated;

-- * Fue quien la reportó. Las políticas que lo preguntan ya no pueden leer reporter_id en una subconsulta.
create function public.is_maintenance_reporter(p_request_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.maintenance_requests
    where id = p_request_id and reporter_id = public.current_person_id()
  );
$$;

revoke all on function public.is_maintenance_reporter(uuid) from public, anon;
grant execute on function public.is_maintenance_reporter(uuid) to authenticated;

alter policy "preguntan quien reportó, su vivienda y la gestión" on public.maintenance_comments
  with check (
    community_id = (select public.current_community_id())
    and (
      (select public.can_manage_maintenance())
      or public.is_maintenance_reporter(request_id)
      or exists (
        select 1 from public.maintenance_requests r
        where r.id = maintenance_comments.request_id and r.scope = 'unit' and public.is_unit_member(r.unit_id)
      )
    )
  );

alter policy "quien reportó y la gestión agregan fotos" on public.maintenance_photos
  with check (
    community_id = (select public.current_community_id())
    and ((select public.can_manage_maintenance()) or (kind = 'report' and public.is_maintenance_reporter(request_id)))
  );

-- * Apoyos: cada uno ve el suyo y la gestión, todos. Cuántos hay lo entrega maintenance_viewer_info().
drop policy "se ven los apoyos de las solicitudes visibles" on public.maintenance_supports;
create policy "cada uno ve su apoyo y la gestión, todos" on public.maintenance_supports
  for select to authenticated
  using (
    community_id = (select public.current_community_id())
    and (person_id = (select public.current_person_id()) or (select public.can_manage_maintenance()))
  );

/**
 * * Por cada solicitud que la persona ve: quién la reportó (solo si fue ella o si gestiona), cuántos la apoyan y
 * * si la apoya ella.
 */
create function public.maintenance_viewer_info(p_ids uuid[])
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
    and public.can_see_maintenance(r.community_id, r.scope, r.unit_id, r.reporter_id);
$$;

revoke all on function public.maintenance_viewer_info(uuid[]) from public, anon;
grant execute on function public.maintenance_viewer_info(uuid[]) to authenticated;

/**
 * * Quién escribió cada pregunta de una solicitud: el id solo si fue la persona o si gestiona, y si la escribió
 * * quien la reportó (para mostrar "Quien la reportó" o "Vecino de la vivienda" sin decir quién es).
 */
create function public.maintenance_comment_authors(p_request_id uuid)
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
    and public.can_see_maintenance(r.community_id, r.scope, r.unit_id, r.reporter_id);
$$;

revoke all on function public.maintenance_comment_authors(uuid) from public, anon;
grant execute on function public.maintenance_comment_authors(uuid) to authenticated;

-- * 8) Reglas de las reservas ------------------------------------------------------------------------------------

/**
 * * Las reglas de reserva de cada condominio. Los valores por defecto son los de Santa Herminia IV: así el remoto
 * * queda igual que antes al aplicar la migración. Otro condominio los fija en su community.sql.
 */
alter table public.community_settings
  add column parking_max_hours integer not null default 8 check (parking_max_hours between 1 and 24),
  add column parking_max_active_per_unit integer not null default 3 check (parking_max_active_per_unit between 1 and 20),
  add column parking_booking_window_days integer not null default 1
    check (parking_booking_window_days between 1 and 30),
  add column parking_slot_minutes integer not null default 60 check (parking_slot_minutes in (15, 30, 60)),
  add constraint community_settings_parking_slots_check check ((parking_max_hours * 60) % parking_slot_minutes = 0);

-- ! Sin esto, un vecino reserva por la API fuera de las reglas (ej: 90 días seguidos) y deja a los demás sin lugar.
drop policy "se reserva para la propia vivienda" on public.parking_reservations;

/**
 * * Reservar para la propia vivienda con las reglas del condominio: las mismas de validateReservation()
 * * (lib/parking.ts). El cruce con otra reserva lo sigue impidiendo la restricción de exclusión (23P01).
 */
create function public.reserve_parking_spot(
  p_unit_id uuid,
  p_spot_id text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_accepts_accessible boolean default false
)
returns public.parking_reservations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_community text := public.current_community_id();
  v_person uuid := public.current_person_id();
  s public.community_settings;
  v_spot public.parking_spots;
  v_slot bigint;
  v_active integer;
  r public.parking_reservations;
begin
  if v_person is null or not public.is_unit_member(p_unit_id) then
    raise exception 'Solo se reserva para la propia vivienda.' using errcode = '42501';
  end if;
  select * into s from public.community_settings where community_id = v_community;
  select * into v_spot from public.parking_spots where community_id = v_community and id = p_spot_id and active;
  if not found then
    raise exception 'El estacionamiento no existe o no está disponible.' using errcode = '23514';
  end if;

  v_slot := s.parking_slot_minutes * 60;
  if p_ends_at <= p_starts_at then
    raise exception 'La hora de término debe ser posterior a la de inicio.' using errcode = '23514';
  end if;
  if extract(epoch from p_starts_at)::bigint % v_slot <> 0 or extract(epoch from p_ends_at)::bigint % v_slot <> 0 then
    raise exception 'Las reservas van en bloques de % minutos.', s.parking_slot_minutes using errcode = '23514';
  end if;
  -- * Se puede reservar el bloque en curso (ej: a las 18:10, desde las 18:00).
  if p_starts_at + make_interval(secs => v_slot) <= now() then
    raise exception 'No se puede reservar en el pasado.' using errcode = '23514';
  end if;
  if p_ends_at - p_starts_at > make_interval(hours => s.parking_max_hours) then
    raise exception 'Una reserva dura como máximo % horas.', s.parking_max_hours using errcode = '23514';
  end if;
  if p_starts_at > now() + make_interval(days => s.parking_booking_window_days) then
    raise exception 'Se puede reservar con hasta % días de anticipación.', s.parking_booking_window_days
      using errcode = '23514';
  end if;
  if v_spot.accessible and not coalesce(p_accepts_accessible, false) then
    raise exception 'Debes aceptar mover el vehículo si llega una persona con discapacidad.' using errcode = '23514';
  end if;

  -- ! Una vivienda a la vez: dos reservas en paralelo no pasan juntas el límite.
  perform 1 from public.units where id = p_unit_id for update;
  -- * Un permiso por obra cuenta como una sola reserva, como en currentForUnit().
  select count(*) filter (where permit_id is null) + count(distinct permit_id) into v_active
  from public.parking_reservations
  where unit_id = p_unit_id and cancelled_at is null and counts_toward_limit and ends_at > now();
  if v_active >= s.parking_max_active_per_unit then
    raise exception 'Tu vivienda ya tiene % reservas vigentes, el máximo permitido.', s.parking_max_active_per_unit
      using errcode = '23514';
  end if;

  insert into public.parking_reservations (community_id, unit_id, person_id, spot_id, starts_at, ends_at)
  values (v_community, p_unit_id, v_person, p_spot_id, p_starts_at, p_ends_at)
  returning * into r;
  return r;
end;
$$;

revoke all on function public.reserve_parking_spot(uuid, text, timestamptz, timestamptz, boolean) from public, anon;
grant execute on function public.reserve_parking_spot(uuid, text, timestamptz, timestamptz, boolean) to authenticated;
