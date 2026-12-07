/**
 * * Visitas frecuentes (el "libro rojo" de conserjería): personas que entran a una vivienda sin que
 * * conserjería la llame ni la anuncie (familia, trabajadora de casa particular, amistades).
 * * Las piden el propietario, su cónyuge o el arrendatario; la administración da el visto bueno.
 * * Dar acceso necesita visto bueno (una persona o una patente nuevas quedan pendientes); quitarlo es
 * * inmediato (baja de la persona o de una patente). La administración también las carga directo.
 * * Conserjería ve solo las aprobadas; el comité no ve el libro.
 */

create type public.frequent_visitor_status as enum ('pending', 'approved', 'rejected', 'removed');

-- * Relación con la vivienda: opcional (el vecino puede no querer decirla).
create type public.frequent_visitor_relation as enum ('family', 'household_worker', 'friend', 'other');

alter table public.community_settings
  -- * Cuántas visitas frecuentes (pendientes y aprobadas) puede tener cada vivienda. Lo ajusta la administración.
  add column frequent_visitors_per_unit integer not null default 10 check (frequent_visitors_per_unit between 1 and 50),
  -- * Las rechazadas y dadas de baja se borran pasado este plazo (datos de personas externas).
  add column frequent_visitor_retention_months integer not null default 12
    check (frequent_visitor_retention_months between 1 and 120);

create table public.frequent_visitors (
  id uuid primary key default gen_random_uuid(),
  community_id text not null,
  unit_id uuid not null,
  first_name text not null check (length(trim(first_name)) > 0),
  last_name text not null check (length(trim(last_name)) > 0),
  -- * RUT sin puntos y con guion, o el pasaporte o documento si es extranjera: siempre uno de los dos.
  rut text check (rut ~ '^[0-9]{1,8}-[0-9K]$'),
  foreign_id text check (foreign_id ~ '^[A-Z0-9]{4,20}$'),
  relation public.frequent_visitor_relation,
  status public.frequent_visitor_status not null default 'pending',
  -- * Persona de la vivienda que la pidió: si deja la vivienda, sus visitas frecuentes se dan de baja.
  -- * null si la cargó la administración.
  requested_by uuid references public.people (id) on delete set null,
  reviewed_at timestamptz,
  reviewed_by uuid,
  -- * Lo que la administración le dice al vecino al aprobar o rechazar (ej: "Falta el RUT completo").
  review_note text check (length(review_note) <= 200),
  removed_at timestamptz,
  removed_by uuid,
  check ((rut is null) <> (foreign_id is null)),
  foreign key (community_id, unit_id) references public.units (community_id, id) on delete cascade
);

-- * Una misma persona puede ser frecuente de varias viviendas, pero una sola vez en cada una.
create unique index frequent_visitors_unit_rut_key on public.frequent_visitors (unit_id, rut)
  where rut is not null and status in ('pending', 'approved');
create unique index frequent_visitors_unit_foreign_id_key on public.frequent_visitors (unit_id, foreign_id)
  where foreign_id is not null and status in ('pending', 'approved');
create index frequent_visitors_community_idx on public.frequent_visitors (community_id, status);
create index frequent_visitors_requested_by_idx on public.frequent_visitors (requested_by);

-- * Patentes con las que suele venir. Una nueva en una visita ya aprobada también espera el visto bueno.
create table public.frequent_visitor_plates (
  id uuid primary key default gen_random_uuid(),
  community_id text not null,
  frequent_visitor_id uuid not null references public.frequent_visitors (id) on delete cascade,
  plate text not null check (plate ~ '^[A-Z0-9]{4,8}$'),
  approved boolean not null default false,
  unique (frequent_visitor_id, plate)
);

create index frequent_visitor_plates_visitor_idx on public.frequent_visitor_plates (frequent_visitor_id);

-- * Ingreso de una visita frecuente: conserjería no la anunció (en la lista se marca "Frecuente").
alter table public.visitor_entries
  add column frequent_visitor_id uuid references public.frequent_visitors (id) on delete set null;

-- * Auditoría igual que el resto de las tablas editables (ver migración de auditoría).
alter table public.frequent_visitors
  add column created_at timestamptz not null default now(),
  add column created_by uuid,
  add column updated_at timestamptz not null default now(),
  add column updated_by uuid;
alter table public.frequent_visitor_plates
  add column created_at timestamptz not null default now(),
  add column created_by uuid,
  add column updated_at timestamptz not null default now(),
  add column updated_by uuid;

create trigger frequent_visitors_audit_fields before insert or update on public.frequent_visitors
  for each row execute function public.set_audit_fields();
create trigger frequent_visitors_audit_log after insert or update or delete on public.frequent_visitors
  for each row execute function public.write_audit_log();
create trigger frequent_visitor_plates_audit_fields before insert or update on public.frequent_visitor_plates
  for each row execute function public.set_audit_fields();
create trigger frequent_visitor_plates_audit_log after insert or update or delete on public.frequent_visitor_plates
  for each row execute function public.write_audit_log();

/**
 * * Quién de la vivienda maneja sus visitas frecuentes: propietario, cónyuge o arrendatario.
 * ! Un residente no (puede ser un hijo menor de edad). Debe coincidir con canManageFrequentVisitors().
 */
create function public.is_unit_holder(p_unit_id uuid) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.unit_members um
    join public.people p on p.id = um.person_id
    where um.unit_id = p_unit_id
      and um.relation in ('owner', 'owner_spouse', 'tenant')
      and p.auth_user_id = (select auth.uid())
      and p.active
  );
$$;

revoke execute on function public.is_unit_holder from public, anon;
grant execute on function public.is_unit_holder to authenticated;

alter table public.frequent_visitors enable row level security;
alter table public.frequent_visitor_plates enable row level security;

-- ! Datos de personas externas: la vivienda ve las suyas; la administración, todas; conserjería, solo las aprobadas.
create policy "la vivienda, la administración y conserjería ven el libro" on public.frequent_visitors
  for select to authenticated
  using (
    (select public.is_unit_member(unit_id))
    or (community_id = (select public.current_community_id()) and (select public.has_any_role('{admin,superadmin}')))
    or (
      community_id = (select public.current_community_id())
      and status = 'approved'
      and (select public.has_any_role('{concierge}'))
    )
  );

-- * Los vecinos escriben solo con las funciones de abajo (revisan quién pide y el límite).
-- ! with check repite el perfil: en `for all`, un insert solo evalúa with check.
create policy "administración gestiona el libro" on public.frequent_visitors
  for all to authenticated
  using (community_id = (select public.current_community_id()) and (select public.has_any_role('{admin,superadmin}')))
  with check (community_id = (select public.current_community_id()) and (select public.has_any_role('{admin,superadmin}')));

-- * Las patentes se ven si se ve su visita; conserjería, solo las aprobadas.
create policy "quien ve la visita ve sus patentes" on public.frequent_visitor_plates
  for select to authenticated
  using (
    exists (select 1 from public.frequent_visitors f where f.id = frequent_visitor_id)
    and (approved or not (select public.has_any_role('{concierge}')))
  );

create policy "administración gestiona las patentes del libro" on public.frequent_visitor_plates
  for all to authenticated
  using (community_id = (select public.current_community_id()) and (select public.has_any_role('{admin,superadmin}')))
  with check (community_id = (select public.current_community_id()) and (select public.has_any_role('{admin,superadmin}')));

grant select, insert, update, delete on public.frequent_visitors, public.frequent_visitor_plates to authenticated;

-- * Conserjería solo vincula el ingreso con una visita frecuente aprobada de esa vivienda.
drop policy "el personal registra visitas" on public.visitor_entries;
create policy "el personal registra visitas" on public.visitor_entries
  for insert to authenticated
  with check (
    community_id = (select public.current_community_id())
    and (select public.has_any_role('{concierge,admin,superadmin}'))
    and exited_at is null
    -- * La reserva vinculada debe ser de esa vivienda y de ese estacionamiento.
    and (
      reservation_id is null
      or exists (
        select 1 from public.parking_reservations r
        where r.id = reservation_id and r.unit_id = visitor_entries.unit_id and r.spot_id = visitor_entries.spot_id
      )
    )
    and (
      frequent_visitor_id is null
      or exists (
        select 1 from public.frequent_visitors f
        where f.id = frequent_visitor_id and f.unit_id = visitor_entries.unit_id and f.status = 'approved'
      )
    )
  );

-- * Máximo de patentes por visita frecuente. Debe coincidir con MAX_FREQUENT_PLATES en src/lib/frequent-visitors.ts.
create function public.frequent_visitor_max_plates() returns integer
language sql immutable
set search_path = ''
as $$
  select 3;
$$;

-- * Quien puede tocar las visitas frecuentes de una vivienda: quien la habita (ver is_unit_holder) o la administración.
create function public.frequent_visitor_actor(p_unit_id uuid) returns text
language sql stable security definer
set search_path = ''
as $$
  select case
    when exists (
      select 1 from public.units u
      where u.id = p_unit_id and u.community_id = public.current_community_id()
    ) and public.has_any_role('{admin,superadmin}') then 'admin'
    when public.is_unit_holder(p_unit_id) then 'holder'
  end;
$$;

revoke execute on function public.frequent_visitor_actor from public, anon, authenticated;

create function public.check_frequent_visitor_limit(p_unit_id uuid, p_adding integer) returns void
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_limit integer;
  v_count integer;
begin
  select s.frequent_visitors_per_unit into v_limit
  from public.community_settings s join public.units u on u.community_id = s.community_id
  where u.id = p_unit_id;
  select count(*) into v_count from public.frequent_visitors
  where unit_id = p_unit_id and status in ('pending', 'approved');
  if v_count + p_adding > coalesce(v_limit, 10) then
    raise exception 'La vivienda llegó al máximo de % visitas frecuentes.', coalesce(v_limit, 10)
      using errcode = '23514';
  end if;
end;
$$;

-- * move_person() es security invoker: quien muda (la administración) debe poder revisar el límite.
revoke execute on function public.check_frequent_visitor_limit from public, anon;
grant execute on function public.check_frequent_visitor_limit to authenticated;

/**
 * * Pide una visita frecuente (queda pendiente) o, si la carga la administración, la deja aprobada.
 * * Devuelve su id.
 */
create function public.request_frequent_visitor(
  p_unit_id uuid,
  p_first_name text,
  p_last_name text,
  p_rut text,
  p_foreign_id text,
  p_relation public.frequent_visitor_relation default null,
  p_plates text[] default '{}'
) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_actor text := public.frequent_visitor_actor(p_unit_id);
  v_admin boolean := v_actor = 'admin';
  v_id uuid;
begin
  if v_actor is null then
    raise exception 'Solo el propietario, su cónyuge o el arrendatario agregan visitas frecuentes.' using errcode = '42501';
  end if;
  if coalesce(array_length(p_plates, 1), 0) > public.frequent_visitor_max_plates() then
    raise exception 'Como máximo % patentes por visita frecuente.', public.frequent_visitor_max_plates()
      using errcode = '23514';
  end if;
  perform public.check_frequent_visitor_limit(p_unit_id, 1);

  insert into public.frequent_visitors (
    community_id, unit_id, first_name, last_name, rut, foreign_id, relation, status, requested_by, reviewed_at, reviewed_by
  )
  select
    u.community_id, u.id, p_first_name, p_last_name, nullif(p_rut, ''), nullif(p_foreign_id, ''), p_relation,
    case when v_admin then 'approved'::public.frequent_visitor_status else 'pending' end,
    case when v_admin then null else public.current_person_id() end,
    case when v_admin then now() end,
    case when v_admin then public.current_person_id() end
  from public.units u where u.id = p_unit_id
  returning id into v_id;

  insert into public.frequent_visitor_plates (community_id, frequent_visitor_id, plate, approved)
  select f.community_id, f.id, plate, v_admin
  from public.frequent_visitors f, unnest(p_plates) as plate
  where f.id = v_id;
  return v_id;
end;
$$;

-- * Agrega una patente a una visita frecuente pendiente o aprobada (pendiente salvo que la agregue la administración).
create function public.add_frequent_visitor_plate(p_id uuid, p_plate text) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  f public.frequent_visitors;
  v_actor text;
begin
  select * into f from public.frequent_visitors where id = p_id and status in ('pending', 'approved');
  if not found then
    raise exception 'Esa visita frecuente ya no existe.' using errcode = 'P0002';
  end if;
  v_actor := public.frequent_visitor_actor(f.unit_id);
  if v_actor is null then
    raise exception 'Solo el propietario, su cónyuge o el arrendatario cambian las visitas frecuentes.' using errcode = '42501';
  end if;
  if (select count(*) from public.frequent_visitor_plates where frequent_visitor_id = p_id)
    >= public.frequent_visitor_max_plates() then
    raise exception 'Como máximo % patentes por visita frecuente.', public.frequent_visitor_max_plates()
      using errcode = '23514';
  end if;
  insert into public.frequent_visitor_plates (community_id, frequent_visitor_id, plate, approved)
  values (f.community_id, p_id, p_plate, v_actor = 'admin');
end;
$$;

-- * Quitar acceso es inmediato: la patente se borra sin esperar el visto bueno.
create function public.remove_frequent_visitor_plate(p_plate_id uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_unit uuid;
begin
  select f.unit_id into v_unit
  from public.frequent_visitor_plates p join public.frequent_visitors f on f.id = p.frequent_visitor_id
  where p.id = p_plate_id;
  if not found then
    raise exception 'Esa patente ya no existe.' using errcode = 'P0002';
  end if;
  if public.frequent_visitor_actor(v_unit) is null then
    raise exception 'Solo el propietario, su cónyuge o el arrendatario cambian las visitas frecuentes.' using errcode = '42501';
  end if;
  delete from public.frequent_visitor_plates where id = p_plate_id;
end;
$$;

-- * Dar de baja también es inmediato. Se conserva (ver el plazo de borrado) para saber quién tuvo acceso.
create function public.remove_frequent_visitor(p_id uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  f public.frequent_visitors;
begin
  select * into f from public.frequent_visitors where id = p_id and status in ('pending', 'approved') for update;
  if not found then
    raise exception 'Esa visita frecuente ya no existe.' using errcode = 'P0002';
  end if;
  if public.frequent_visitor_actor(f.unit_id) is null then
    raise exception 'Solo el propietario, su cónyuge o el arrendatario cambian las visitas frecuentes.' using errcode = '42501';
  end if;
  update public.frequent_visitors
  set status = 'removed', removed_at = now(), removed_by = public.current_person_id()
  where id = p_id;
end;
$$;

/**
 * * Visto bueno de la administración. Una pendiente se aprueba con sus patentes o se rechaza. En una ya
 * * aprobada, se revisan solo las patentes nuevas (rechazarlas las borra).
 */
create function public.review_frequent_visitor(p_id uuid, p_approve boolean, p_note text default null)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  f public.frequent_visitors;
begin
  if not public.has_any_role('{admin,superadmin}') then
    raise exception 'Solo la administración aprueba las visitas frecuentes.' using errcode = '42501';
  end if;
  select * into f from public.frequent_visitors
  where id = p_id and community_id = public.current_community_id() and status in ('pending', 'approved')
  for update;
  if not found then
    raise exception 'Esa visita frecuente ya no existe.' using errcode = 'P0002';
  end if;

  if p_approve then
    update public.frequent_visitor_plates set approved = true where frequent_visitor_id = p_id and not approved;
  else
    delete from public.frequent_visitor_plates where frequent_visitor_id = p_id and not approved;
  end if;
  update public.frequent_visitors
  set
    status = (case when f.status = 'approved' or p_approve then 'approved' else 'rejected' end)::public.frequent_visitor_status,
    reviewed_at = now(),
    reviewed_by = public.current_person_id(),
    review_note = nullif(trim(p_note), '')
  where id = p_id;
end;
$$;

revoke execute on function
  public.request_frequent_visitor, public.add_frequent_visitor_plate, public.remove_frequent_visitor_plate,
  public.remove_frequent_visitor, public.review_frequent_visitor
from public, anon;
grant execute on function
  public.request_frequent_visitor, public.add_frequent_visitor_plate, public.remove_frequent_visitor_plate,
  public.remove_frequent_visitor, public.review_frequent_visitor
to authenticated;

/**
 * * Quien deja la vivienda (se le quita, se muda o se da de baja) deja de dar acceso: las visitas
 * * frecuentes que pidió se dan de baja solas. En una mudanza, move_person() traslada antes las elegidas.
 */
create function public.remove_frequent_visitors_of(p_person_id uuid, p_unit_id uuid) returns void
language sql security definer
set search_path = ''
as $$
  update public.frequent_visitors
  set status = 'removed', removed_at = now(), removed_by = public.current_person_id()
  where requested_by = p_person_id
    and (p_unit_id is null or unit_id = p_unit_id)
    and status in ('pending', 'approved');
$$;

revoke execute on function public.remove_frequent_visitors_of from public, anon, authenticated;

create function public.on_unit_member_left() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' or new.unit_id <> old.unit_id or new.person_id <> old.person_id then
    perform public.remove_frequent_visitors_of(old.person_id, old.unit_id);
  end if;
  return null;
end;
$$;

create function public.on_person_deactivated() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if old.active and not new.active then
    perform public.remove_frequent_visitors_of(new.id, null);
  end if;
  return null;
end;
$$;

revoke execute on function public.on_unit_member_left, public.on_person_deactivated from public, anon, authenticated;

create trigger unit_members_frequent_visitors after update or delete on public.unit_members
  for each row execute function public.on_unit_member_left();
create trigger people_frequent_visitors after update of active on public.people
  for each row execute function public.on_person_deactivated();

/**
 * * Mudanza dentro del condominio: además de las patentes, la persona se lleva las visitas frecuentes
 * * elegidas (las que pidió) a la vivienda nueva, sin un nuevo visto bueno: la mudanza la hace la misma
 * * administración que las aprueba. Las que no se lleva se dan de baja (trigger de unit_members).
 */
drop function public.move_person(uuid, uuid, uuid, uuid[], public.unit_relation);

create function public.move_person(
  p_person_id uuid,
  p_from_unit uuid,
  p_to_unit uuid,
  p_vehicle_ids uuid[] default '{}',
  p_relation public.unit_relation default null,
  p_frequent_visitor_ids uuid[] default '{}'
) returns void
language plpgsql security invoker
set search_path = ''
as $$
declare
  v_moving integer;
begin
  if p_from_unit = p_to_unit then
    raise exception 'Elige una vivienda distinta.' using errcode = '22023';
  end if;

  update public.frequent_visitors set unit_id = p_to_unit
  where id = any (p_frequent_visitor_ids)
    and unit_id = p_from_unit
    and requested_by = p_person_id
    and status in ('pending', 'approved');
  get diagnostics v_moving = row_count;
  if v_moving > 0 then
    -- * Ya están en la vivienda nueva: el límite se revisa contando también las que llegan.
    perform public.check_frequent_visitor_limit(p_to_unit, 0);
  end if;

  update public.unit_members
  set unit_id = p_to_unit, relation = coalesce(p_relation, relation)
  where person_id = p_person_id and unit_id = p_from_unit;
  if not found then
    raise exception 'La persona no está en esa vivienda o no tienes permiso.' using errcode = '42501';
  end if;

  update public.vehicles set unit_id = p_to_unit
  where id = any (p_vehicle_ids) and unit_id = p_from_unit;
end;
$$;

revoke execute on function public.move_person from public, anon;
grant execute on function public.move_person to authenticated;

-- * Las rechazadas y dadas de baja se borran pasado frequent_visitor_retention_months (12 por defecto).
create function public.purge_old_frequent_visitors() returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  deleted integer;
begin
  -- * El borrado por plazo no es una acción de una persona: no se registra en la auditoría.
  perform set_config('app.skip_audit', 'on', true);
  delete from public.frequent_visitors f
  using public.community_settings s
  where s.community_id = f.community_id
    and f.status in ('rejected', 'removed')
    and coalesce(f.removed_at, f.reviewed_at, f.updated_at)
      < now() - make_interval(months => s.frequent_visitor_retention_months);
  get diagnostics deleted = row_count;
  perform set_config('app.skip_audit', 'off', true);
  return deleted;
end;
$$;

-- ! Solo la corre el sistema (pg_cron), nunca un usuario.
revoke execute on function public.purge_old_frequent_visitors from public, anon, authenticated;

select cron.schedule('purge-old-frequent-visitors', '50 4 * * *', $$select public.purge_old_frequent_visitors()$$);
