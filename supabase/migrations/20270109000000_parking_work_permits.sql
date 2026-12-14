/**
 * * Permiso por obra: los estacionamientos son de las visitas, pero una casa en construcción puede no tener dónde
 * * dejar su auto. Un titular lo registra y rige de inmediato (la administración recibe un aviso, no lo aprueba):
 * * un estacionamiento fijo, hasta 2 semanas, día y noche o de 8:00 a 20:00.
 * * Para que nadie se quede con uno: un permiso por casa, 2 a la vez en el condominio y, terminado uno, 30 días en
 * * que solo la administración lo extiende o da otro.
 */
create table public.parking_work_permits (
  id uuid primary key default gen_random_uuid(),
  community_id text not null,
  unit_id uuid not null,
  -- * Quién lo registró: un titular o la administración.
  requested_by uuid references public.people (id) on delete set null,
  spot_id text not null,
  plate text not null check (plate ~ '^[A-Z0-9]{4,8}$'),
  description text not null check (length(btrim(description)) between 1 and 200),
  -- * Días en la zona horaria del condominio, ambos incluidos.
  starts_on date not null,
  ends_on date not null,
  schedule text not null check (schedule in ('all-day', 'daytime')),
  -- * Terminado por la casa o anulado por la administración (con su motivo) antes de `ends_on`.
  closed_at timestamptz,
  close_reason text check (length(btrim(close_reason)) between 1 and 300),
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  constraint parking_work_permits_range_check check (ends_on >= starts_on),
  constraint parking_work_permits_reason_check check (close_reason is null or closed_at is not null),
  foreign key (community_id, unit_id) references public.units (community_id, id) on delete cascade,
  foreign key (community_id, spot_id) references public.parking_spots (community_id, id) on delete cascade
);

create index parking_work_permits_unit_idx on public.parking_work_permits (unit_id, ends_on);
create index parking_work_permits_days_idx on public.parking_work_permits (community_id, ends_on);
create index parking_work_permits_requested_by_idx on public.parking_work_permits (requested_by);

/**
 * * El permiso ocupa su estacionamiento con reservas (una si es día y noche, una por día si es de día): así las
 * * demás no se cruzan con él, los vecinos lo ven ocupado y, de noche, se puede reservar.
 */
alter table public.parking_reservations
  add column permit_id uuid references public.parking_work_permits (id) on delete cascade;
create index parking_reservations_permit_idx on public.parking_reservations (permit_id) where permit_id is not null;

create trigger parking_work_permits_audit_fields before insert or update on public.parking_work_permits
  for each row execute function public.set_audit_fields();
create trigger parking_work_permits_audit_log after insert or update or delete on public.parking_work_permits
  for each row execute function public.write_audit_log();

alter table public.parking_work_permits enable row level security;

-- ! Privacidad: como las reservas, la vivienda ve los suyos y el personal todos; el resto solo sabe que está ocupado.
create policy "la vivienda ve sus permisos y el personal todos" on public.parking_work_permits
  for select to authenticated
  using (
    (select public.is_unit_member(unit_id))
    or (
      community_id = (select public.current_community_id())
      and (select public.has_any_role('{concierge,admin,superadmin}'))
    )
  );

-- * Se escriben solo con las funciones de abajo.
revoke all on public.parking_work_permits from anon, authenticated;
grant select on public.parking_work_permits to authenticated;

-- ! Nadie agrega por la API una reserva a nombre de un permiso: no contaría aparte en el límite de la vivienda.
create policy "una reserva no es de un permiso" on public.parking_reservations
  as restrictive for insert to authenticated
  with check (permit_id is null);

-- * Último día en que rigió: hasta que se cerró o hasta su término. null si se cerró antes de empezar.
create function public.work_permit_last_day(p public.parking_work_permits, p_time_zone text) returns date
language sql immutable
set search_path = ''
as $$
  select case
    when p.closed_at is null then p.ends_on
    when (p.closed_at at time zone p_time_zone)::date < p.starts_on then null
    else least(p.ends_on, (p.closed_at at time zone p_time_zone)::date)
  end;
$$;

-- * Ocupa el estacionamiento desde `p_from` hasta el término del permiso. Si choca, responde 23P01.
create function public.add_work_permit_slots(p_id uuid, p_from date) returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  added integer;
begin
  -- * El permiso ya queda en la auditoría: sus horarios, uno por día, solo la llenarían.
  perform set_config('app.skip_audit', 'on', true);
  insert into public.parking_reservations (community_id, unit_id, person_id, spot_id, starts_at, ends_at, permit_id)
  select p.community_id, p.unit_id, p.requested_by, p.spot_id, greatest(slot.starts_at, now()), slot.ends_at, p.id
  from public.parking_work_permits p
  join public.communities c on c.id = p.community_id
  cross join lateral (
    select p_from::timestamp at time zone c.time_zone, (p.ends_on + 1)::timestamp at time zone c.time_zone
    where p.schedule = 'all-day'
    union all
    select (p_from + d + time '08:00') at time zone c.time_zone, (p_from + d + time '20:00') at time zone c.time_zone
    from generate_series(0, p.ends_on - p_from) as d
    where p.schedule = 'daytime'
  ) as slot (starts_at, ends_at)
  where p.id = p_id and slot.ends_at > now();
  get diagnostics added = row_count;
  perform set_config('app.skip_audit', 'off', true);
  return added;
end;
$$;

-- * Deja libre el estacionamiento desde ahora; lo que ya ocupó queda en el historial.
create function public.release_work_permit_slots(p_id uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform set_config('app.skip_audit', 'on', true);
  delete from public.parking_reservations where permit_id = p_id and starts_at >= now();
  update public.parking_reservations
  set ends_at = now(), cancelled_by = public.current_person_id()
  where permit_id = p_id and ends_at > now();
  perform set_config('app.skip_audit', 'off', true);
end;
$$;

create function public.unit_holders(p_unit_id uuid) returns uuid[]
language sql stable security definer
set search_path = ''
as $$
  select coalesce(array_agg(p.id), '{}')
  from public.unit_members um
  join public.people p on p.id = um.person_id
  where um.unit_id = p_unit_id and um.relation in ('owner', 'owner_spouse', 'tenant') and p.active;
$$;

/**
 * * Deben coincidir con MAX_PERMIT_DAYS, PERMIT_ADVANCE_DAYS, PERMIT_PAUSE_DAYS y MAX_PERMITS en
 * * src/lib/work-permits.ts. La administración puede pasar la pausa de 30 días y el máximo del condominio.
 */
create function public.create_work_permit(
  p_unit_id uuid,
  p_spot_id text,
  p_plate text,
  p_description text,
  p_starts_on date,
  p_ends_on date,
  p_schedule text
) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_community text;
  v_time_zone text;
  v_today date;
  v_admin boolean := public.has_any_role('{admin,superadmin}');
  v_holder boolean := public.is_unit_holder(p_unit_id);
  v_last date;
  v_id uuid;
begin
  -- * Bloquea el condominio: dos permisos a la vez no pasan el máximo.
  select c.id, c.time_zone, (now() at time zone c.time_zone)::date into v_community, v_time_zone, v_today
  from public.units u join public.communities c on c.id = u.community_id
  where u.id = p_unit_id
  for no key update of c;
  if not (v_holder or (v_admin and v_community = public.current_community_id())) then
    raise exception 'Solo el propietario, su cónyuge o el arrendatario registran un permiso por obra.'
      using errcode = '42501';
  end if;
  if p_starts_on < v_today or p_starts_on > v_today + 14 then
    raise exception 'El permiso parte entre hoy y las próximas 2 semanas.' using errcode = '23514';
  end if;
  if p_ends_on < p_starts_on or p_ends_on > p_starts_on + 13 then
    raise exception 'El permiso dura como máximo 2 semanas.' using errcode = '23514';
  end if;
  if not exists (
    select 1 from public.parking_spots where community_id = v_community and id = p_spot_id and active
  ) then
    raise exception 'Ese estacionamiento no está disponible.' using errcode = '23514';
  end if;
  if exists (
    select 1 from public.parking_work_permits
    where unit_id = p_unit_id and closed_at is null and ends_on >= v_today
  ) then
    raise exception 'La vivienda ya tiene un permiso por obra vigente.' using errcode = '23514';
  end if;
  if not v_admin then
    select max(public.work_permit_last_day(p, v_time_zone)) into v_last
    from public.parking_work_permits p
    where p.unit_id = p_unit_id;
    if p_starts_on <= v_last + 30 then
      raise exception 'Tu último permiso terminó hace menos de 30 días. Pídele otro a la administración.'
        using errcode = '23514';
    end if;
    if exists (
      select 1 from generate_series(0, p_ends_on - p_starts_on) as d
      where (
        select count(*) from public.parking_work_permits p
        where p.community_id = v_community and p.closed_at is null and p_starts_on + d between p.starts_on and p.ends_on
      ) >= 2
    ) then
      raise exception 'Ya hay 2 permisos por obra en esas fechas. Elige otras o habla con la administración.'
        using errcode = '23514';
    end if;
  end if;

  insert into public.parking_work_permits (
    community_id, unit_id, requested_by, spot_id, plate, description, starts_on, ends_on, schedule
  ) values (
    v_community, p_unit_id, public.current_person_id(), p_spot_id, p_plate, btrim(p_description), p_starts_on,
    p_ends_on, p_schedule
  )
  returning id into v_id;
  if public.add_work_permit_slots(v_id, p_starts_on) = 0 then
    raise exception 'Por hoy ya terminó ese horario. Elige otro día.' using errcode = '23514';
  end if;

  -- * Quien lo registra ya lo sabe: se avisa a la otra parte.
  perform public.notify_people(
    v_community,
    case when v_holder then public.administration_people(v_community) else public.unit_holders(p_unit_id) end,
    case when v_holder then 'work-permit-requested' else 'work-permit-granted' end,
    jsonb_build_object(
      'unitLabel', (select label from public.units where id = p_unit_id),
      'spotId', p_spot_id,
      'startsOn', p_starts_on,
      'endsOn', p_ends_on
    )
  );
  return v_id;
end;
$$;

-- * Sin motivo, lo termina la casa; con motivo, lo anula la administración y a la casa le llega.
create function public.close_work_permit(p_id uuid, p_reason text default null) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v public.parking_work_permits;
  v_reason text := nullif(btrim(p_reason), '');
  v_today date;
begin
  select * into v from public.parking_work_permits where id = p_id for update;
  if not found or not (
    case
      when v_reason is null then public.is_unit_holder(v.unit_id)
      else v.community_id = public.current_community_id() and public.has_any_role('{admin,superadmin}')
    end
  ) then
    raise exception 'Este permiso lo terminan los titulares de la vivienda o, con un motivo, la administración.'
      using errcode = '42501';
  end if;
  select (now() at time zone time_zone)::date into v_today from public.communities where id = v.community_id;
  if v.closed_at is not null or v.ends_on < v_today then
    raise exception 'Ese permiso ya terminó.' using errcode = '23514';
  end if;
  update public.parking_work_permits set closed_at = now(), close_reason = v_reason where id = p_id;
  perform public.release_work_permit_slots(p_id);
  if v_reason is not null then
    perform public.notify_people(
      v.community_id,
      public.unit_holders(v.unit_id),
      'work-permit-cancelled',
      jsonb_build_object('spotId', v.spot_id, 'reason', v_reason)
    );
  end if;
end;
$$;

-- * Solo la administración, hasta 2 semanas más cada vez y en el mismo estacionamiento. Si está tomado, 23P01.
create function public.extend_work_permit(p_id uuid, p_until date) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v public.parking_work_permits;
  v_today date;
begin
  select * into v from public.parking_work_permits where id = p_id for update;
  if not found
    or v.community_id is distinct from public.current_community_id()
    or not public.has_any_role('{admin,superadmin}')
  then
    raise exception 'Solo la administración extiende un permiso por obra.' using errcode = '42501';
  end if;
  select (now() at time zone time_zone)::date into v_today from public.communities where id = v.community_id;
  if v.closed_at is not null or v.ends_on < v_today then
    raise exception 'Ese permiso ya terminó: da uno nuevo.' using errcode = '23514';
  end if;
  if p_until <= v.ends_on or p_until > v.ends_on + 14 then
    raise exception 'Se extiende hasta 2 semanas más.' using errcode = '23514';
  end if;
  update public.parking_work_permits set ends_on = p_until where id = p_id;
  perform public.add_work_permit_slots(p_id, v.ends_on + 1);
  perform public.notify_people(
    v.community_id,
    public.unit_holders(v.unit_id),
    'work-permit-extended',
    jsonb_build_object('spotId', v.spot_id, 'endsOn', p_until)
  );
end;
$$;

-- * Quien deja la vivienda no sigue estacionando: su permiso termina, como sus visitas autorizadas.
create function public.close_work_permits_of(p_person_id uuid, p_unit_id uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  for v_id in
    update public.parking_work_permits
    set closed_at = now()
    where requested_by = p_person_id
      and (p_unit_id is null or unit_id = p_unit_id)
      and closed_at is null
      and ends_on >= current_date - 1
    returning id
  loop
    perform public.release_work_permit_slots(v_id);
  end loop;
end;
$$;

create or replace function public.on_unit_member_left() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' or new.unit_id <> old.unit_id or new.person_id <> old.person_id then
    perform public.remove_frequent_visitors_of(old.person_id, old.unit_id);
    perform public.cancel_visitor_passes_of(old.person_id, old.unit_id);
    perform public.close_work_permits_of(old.person_id, old.unit_id);
  end if;
  return null;
end;
$$;

create or replace function public.on_person_deactivated() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if old.active and not new.active then
    perform public.remove_frequent_visitors_of(new.id, null);
    perform public.cancel_visitor_passes_of(new.id, null);
    perform public.close_work_permits_of(new.id, null);
  end if;
  return null;
end;
$$;

revoke execute on function public.create_work_permit, public.close_work_permit, public.extend_work_permit
  from public, anon;
grant execute on function public.create_work_permit, public.close_work_permit, public.extend_work_permit
  to authenticated;
-- ! Solo las usan las funciones de arriba.
revoke execute on function public.work_permit_last_day, public.add_work_permit_slots, public.release_work_permit_slots,
  public.unit_holders, public.close_work_permits_of from public, anon, authenticated;

-- * Igual que antes, salvo los horarios de un permiso: se terminan o se anulan con el permiso, no uno por uno.
create or replace function public.cancel_parking_reservation(p_id uuid) returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  r public.parking_reservations;
begin
  select * into r from public.parking_reservations where id = p_id for update;
  if not found or r.cancelled_at is not null or r.ends_at <= now() or r.permit_id is not null then
    return false;
  end if;
  if not (
    public.is_unit_member(r.unit_id)
    or (r.community_id = public.current_community_id() and public.has_any_role('{concierge,admin,superadmin}'))
  ) then
    return false;
  end if;
  if r.starts_at > now() then
    update public.parking_reservations set cancelled_at = now(), cancelled_by = public.current_person_id() where id = p_id;
  else
    update public.parking_reservations set ends_at = now(), cancelled_by = public.current_person_id() where id = p_id;
  end if;
  return true;
end;
$$;

-- * Los permisos se borran con el plazo de las reservas y no suman al resumen mensual: no son reservas de visitas.
create or replace function public.purge_old_parking_reservations() returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  deleted integer;
begin
  -- * El borrado por plazo no es una acción de una persona: no se registra en la auditoría.
  perform set_config('app.skip_audit', 'on', true);
  -- * Resumir y borrar en una sola sentencia: ambas partes ven exactamente las mismas reservas vencidas.
  with expired as (
    select r.id, r.community_id, r.unit_id, r.starts_at, r.ends_at, r.cancelled_at, r.permit_id, c.time_zone
    from public.parking_reservations r
    join public.community_settings s on s.community_id = r.community_id
    join public.communities c on c.id = r.community_id
    where r.ends_at < now() - make_interval(months => s.reservation_retention_months)
  ),
  summarized as (
    insert into public.parking_usage_monthly (community_id, unit_id, month, reservations, minutes)
    select
      community_id,
      unit_id,
      date_trunc('month', starts_at at time zone time_zone)::date,
      count(*),
      sum(extract(epoch from (ends_at - starts_at)) / 60)::integer
    from expired
    where cancelled_at is null and permit_id is null
    group by 1, 2, 3
    on conflict (community_id, unit_id, month) do update
    set reservations = public.parking_usage_monthly.reservations + excluded.reservations,
        minutes = public.parking_usage_monthly.minutes + excluded.minutes
  )
  delete from public.parking_reservations r using expired e where r.id = e.id;
  get diagnostics deleted = row_count;
  delete from public.parking_work_permits p
  using public.community_settings s
  where s.community_id = p.community_id
    and p.ends_on < (now() - make_interval(months => s.reservation_retention_months))::date;
  perform set_config('app.skip_audit', 'off', true);
  return deleted;
end;
$$;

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
    'work-permit-cancelled'
  )
);
