-- * Reservas de estacionamientos, su privacidad y el historial con plazo.
-- * Las reglas (máx. horas, reservas vigentes, anticipación) las valida la app (lib/parking.ts);
-- * la base de datos garantiza lo que no puede fallar: que dos reservas no choquen.

-- * Estacionamientos de visitas. Un estacionamiento en mantención queda inactivo: no se puede reservar.
create table public.parking_spots (
  community_id text not null references public.communities (id) on delete cascade,
  -- * Id estable, el mismo de config.parking.spots (ej: "7"). No cambiarlo si ya tiene reservas.
  id text not null check (id ~ '^[A-Za-z0-9-]+$'),
  label text not null,
  -- * Para personas con discapacidad: cualquiera puede reservarlo, aceptando mover el vehículo.
  accessible boolean not null default false,
  active boolean not null default true,
  -- * Motivo visible mientras está inactivo, ej: "En mantención hasta el viernes".
  inactive_note text,
  sort_order integer not null default 0,
  primary key (community_id, id)
);

create table public.parking_reservations (
  id uuid primary key default gen_random_uuid(),
  community_id text not null,
  unit_id uuid not null,
  -- * Quién reservó. Si la persona se elimina, la reserva sigue siendo de la vivienda.
  person_id uuid references public.people (id) on delete set null,
  -- * Id del estacionamiento en config.parking.spots (ej: "7").
  spot_id text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  -- * Cancelada antes de empezar. Liberar una en curso solo adelanta ends_at.
  cancelled_at timestamptz,
  -- * Quién canceló o liberó (sin clave foránea: la huella se conserva aunque la persona se elimine).
  cancelled_by uuid,
  check (ends_at > starts_at),
  foreign key (community_id, unit_id) references public.units (community_id, id) on delete cascade,
  -- * Las reservas de un estacionamiento eliminado se pierden con él: para pausarlo, desactívalo.
  foreign key (community_id, spot_id) references public.parking_spots (community_id, id) on delete cascade,
  -- ! Dos reservas vigentes del mismo estacionamiento no pueden cruzarse, aunque lleguen al mismo tiempo.
  constraint parking_reservations_no_overlap exclude using gist (
    community_id with =,
    spot_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (cancelled_at is null)
);

create index parking_reservations_unit_idx on public.parking_reservations (unit_id, ends_at);
create index parking_reservations_ends_idx on public.parking_reservations (community_id, ends_at);

-- * Resumen mensual por vivienda: sobrevive al borrado del historial (dashboard de quién reserva más).
create table public.parking_usage_monthly (
  community_id text not null,
  unit_id uuid not null,
  -- * Primer día del mes, en la zona horaria del condominio.
  month date not null,
  reservations integer not null default 0,
  minutes integer not null default 0,
  primary key (community_id, unit_id, month),
  foreign key (community_id, unit_id) references public.units (community_id, id) on delete cascade
);

alter table public.parking_spots enable row level security;
alter table public.parking_reservations enable row level security;
alter table public.parking_usage_monthly enable row level security;

create policy "miembros ven los estacionamientos" on public.parking_spots
  for select to authenticated using (community_id = (select public.current_community_id()));

-- * La administración pone un estacionamiento en mantención (inactivo) o lo reactiva.
create policy "administración gestiona estacionamientos" on public.parking_spots
  for all to authenticated
  using (community_id = (select public.current_community_id()) and (select public.has_any_role('{admin,superadmin}')))
  with check (community_id = (select public.current_community_id()));

-- ! Privacidad: un vecino solo ve las reservas de su vivienda. Para saber qué está ocupado usa
-- ! parking_busy_slots(), que no dice de quién es cada reserva. El personal ve todas (parking:view-all).
create policy "la vivienda ve sus reservas y el personal todas" on public.parking_reservations
  for select to authenticated
  using (
    (select public.is_unit_member(unit_id))
    or (community_id = (select public.current_community_id()) and (select public.has_any_role('{concierge,admin,superadmin}')))
  );

create policy "se reserva para la propia vivienda" on public.parking_reservations
  for insert to authenticated
  with check (
    community_id = (select public.current_community_id())
    and person_id = (select public.current_person_id())
    and (select public.is_unit_member(unit_id))
    and cancelled_at is null
    and exists (
      select 1 from public.parking_spots s
      where s.community_id = parking_reservations.community_id and s.id = parking_reservations.spot_id and s.active
    )
  );

create policy "comité y administración ven el resumen" on public.parking_usage_monthly
  for select to authenticated
  using (community_id = (select public.current_community_id()) and (select public.has_any_role('{committee,admin,superadmin}')));

grant select, insert, update, delete on public.parking_spots to authenticated;
grant select, insert on public.parking_reservations to authenticated;
grant select on public.parking_usage_monthly to authenticated;

-- * Horarios ocupados del condominio, sin vivienda ni persona: lo que necesita el formulario de reserva.
create function public.parking_busy_slots(p_from timestamptz)
returns table (spot_id text, starts_at timestamptz, ends_at timestamptz)
language sql stable security definer
set search_path = ''
as $$
  select r.spot_id, r.starts_at, r.ends_at
  from public.parking_reservations r
  where r.community_id = public.current_community_id()
    and r.cancelled_at is null
    and r.ends_at > p_from
  order by r.starts_at;
$$;

-- * Cancela (si aún no empieza) o libera desde ahora (si está en curso) una reserva de la propia vivienda.
create function public.cancel_parking_reservation(p_id uuid) returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  r public.parking_reservations;
begin
  select * into r from public.parking_reservations where id = p_id for update;
  if not found or r.cancelled_at is not null or r.ends_at <= now() or not public.is_unit_member(r.unit_id) then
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

revoke execute on function public.parking_busy_slots, public.cancel_parking_reservation from public, anon;
grant execute on function public.parking_busy_slots, public.cancel_parking_reservation to authenticated;

/**
 * * Historial con plazo: resume por vivienda y mes las reservas que terminaron hace más de
 * * reservation_retention_months (canceladas no cuentan) y luego las borra. Corre a diario con pg_cron.
 */
create function public.purge_old_parking_reservations() returns integer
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
    select r.id, r.community_id, r.unit_id, r.starts_at, r.ends_at, r.cancelled_at, c.time_zone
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
    where cancelled_at is null
    group by 1, 2, 3
    on conflict (community_id, unit_id, month) do update
    set reservations = public.parking_usage_monthly.reservations + excluded.reservations,
        minutes = public.parking_usage_monthly.minutes + excluded.minutes
  )
  delete from public.parking_reservations r using expired e where r.id = e.id;
  get diagnostics deleted = row_count;
  perform set_config('app.skip_audit', 'off', true);
  return deleted;
end;
$$;

-- ! Solo la corre el sistema (pg_cron), nunca un usuario.
revoke execute on function public.purge_old_parking_reservations from public, anon, authenticated;

create extension if not exists pg_cron with schema pg_catalog;

-- * Todos los días a las 04:30 UTC (madrugada en Chile).
select cron.schedule(
  'purge-old-parking-reservations',
  '30 4 * * *',
  $$select public.purge_old_parking_reservations()$$
);
