-- * Conserjería: registro de visitas y empresas que entran al condominio, y liberar o cancelar reservas.

create type public.visitor_kind as enum ('visit', 'contractor');

-- * Dónde deja el vehículo: estacionamiento de visitas, el de la vivienda, afuera de la casa o sin vehículo.
create type public.visitor_parking as enum ('visitor_spot', 'unit_parking', 'street', 'none');

-- * Datos de personas externas (RUT, teléfono): se borran pasado este plazo.
alter table public.community_settings
  add column visitor_retention_months integer not null default 12 check (visitor_retention_months between 1 and 120);

create table public.visitor_entries (
  id uuid primary key default gen_random_uuid(),
  community_id text not null,
  -- * Vivienda a la que va la visita.
  unit_id uuid not null,
  kind public.visitor_kind not null,
  first_name text not null check (length(trim(first_name)) > 0),
  last_name text not null check (length(trim(last_name)) > 0),
  -- * RUT sin puntos y con guion (ej: 12345678-5). La app valida el dígito verificador.
  rut text not null check (rut ~ '^[0-9]{1,8}-[0-9K]$'),
  phone text,
  -- * Patente sin espacios ni guiones, en mayúsculas. Obligatoria salvo que venga sin vehículo.
  plate text check (plate ~ '^[A-Z0-9]{4,8}$'),
  parking public.visitor_parking not null,
  spot_id text,
  -- * Reserva que ocupa (si estacionó en uno de visitas con reserva de la vivienda): se libera al salir.
  reservation_id uuid references public.parking_reservations (id) on delete set null,
  entered_at timestamptz not null default now(),
  exited_at timestamptz,
  check (exited_at is null or exited_at >= entered_at),
  check ((parking = 'visitor_spot') = (spot_id is not null)),
  check (parking = 'none' or plate is not null),
  foreign key (community_id, unit_id) references public.units (community_id, id) on delete cascade,
  foreign key (community_id, spot_id) references public.parking_spots (community_id, id)
);

create index visitor_entries_community_idx on public.visitor_entries (community_id, entered_at desc);
create index visitor_entries_unit_idx on public.visitor_entries (unit_id, entered_at desc);
-- * Quiénes siguen dentro: lo que conserjería mira todo el día.
create index visitor_entries_open_idx on public.visitor_entries (community_id) where exited_at is null;

alter table public.visitor_entries enable row level security;

-- ! Datos de personas externas: la vivienda ve solo sus visitas; el personal, todas las del condominio.
create policy "la vivienda ve sus visitas y el personal todas" on public.visitor_entries
  for select to authenticated
  using (
    (select public.is_unit_member(unit_id))
    or (community_id = (select public.current_community_id()) and (select public.has_any_role('{concierge,admin,superadmin}')))
  );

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
  );

-- * Corregir un dato mal escrito. La salida se registra con register_visitor_exit() (libera la reserva).
create policy "el personal corrige visitas" on public.visitor_entries
  for update to authenticated
  using (community_id = (select public.current_community_id()) and (select public.has_any_role('{concierge,admin,superadmin}')))
  with check (community_id = (select public.current_community_id()));

create policy "administración borra visitas" on public.visitor_entries
  for delete to authenticated
  using (community_id = (select public.current_community_id()) and (select public.has_any_role('{admin,superadmin}')));

grant select, insert, update, delete on public.visitor_entries to authenticated;

-- * Auditoría igual que el resto de las tablas editables (ver migración de auditoría).
alter table public.visitor_entries
  add column created_at timestamptz not null default now(),
  add column created_by uuid,
  add column updated_at timestamptz not null default now(),
  add column updated_by uuid;

create trigger visitor_entries_audit_fields before insert or update on public.visitor_entries
  for each row execute function public.set_audit_fields();
create trigger visitor_entries_audit_log after insert or update or delete on public.visitor_entries
  for each row execute function public.write_audit_log();

/**
 * * Registra la salida de una visita y, si ocupaba un estacionamiento con reserva en curso, la libera
 * * desde ahora (un solo paso para conserjería). Devuelve si liberó una reserva; null si la visita no
 * * existe o ya había salido.
 */
create function public.register_visitor_exit(p_id uuid) returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  v public.visitor_entries;
begin
  if not public.has_any_role('{concierge,admin,superadmin}') then
    raise exception 'Sin permiso para registrar salidas.' using errcode = '42501';
  end if;
  select * into v from public.visitor_entries
  where id = p_id and community_id = public.current_community_id()
  for update;
  if not found or v.exited_at is not null then
    return null;
  end if;

  update public.visitor_entries set exited_at = now() where id = p_id;
  if v.reservation_id is null then
    return false;
  end if;
  -- * Solo la reserva en curso: una futura no se toca (la visita podría volver).
  update public.parking_reservations
  set ends_at = now(), cancelled_by = public.current_person_id()
  where id = v.reservation_id and cancelled_at is null and starts_at <= now() and ends_at > now();
  return found;
end;
$$;

revoke execute on function public.register_visitor_exit from public, anon;
grant execute on function public.register_visitor_exit to authenticated;

/**
 * * Cancelar o liberar reservas: la propia vivienda y, desde ahora, también conserjería, administración y
 * * super administrador (ej: la visita no vino o el residente llamó para pedirlo). Una futura se anula;
 * * una en curso se libera desde ahora. cancelled_by guarda quién lo hizo.
 */
create or replace function public.cancel_parking_reservation(p_id uuid) returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  r public.parking_reservations;
begin
  select * into r from public.parking_reservations where id = p_id for update;
  if not found or r.cancelled_at is not null or r.ends_at <= now() then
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

-- * Historial con plazo: las visitas se borran pasado visitor_retention_months (12 por defecto).
create function public.purge_old_visitor_entries() returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  deleted integer;
begin
  -- * El borrado por plazo no es una acción de una persona: no se registra en la auditoría.
  perform set_config('app.skip_audit', 'on', true);
  delete from public.visitor_entries v
  using public.community_settings s
  where s.community_id = v.community_id
    and v.entered_at < now() - make_interval(months => s.visitor_retention_months);
  get diagnostics deleted = row_count;
  perform set_config('app.skip_audit', 'off', true);
  return deleted;
end;
$$;

-- ! Solo la corre el sistema (pg_cron), nunca un usuario.
revoke execute on function public.purge_old_visitor_entries from public, anon, authenticated;

select cron.schedule('purge-old-visitor-entries', '40 4 * * *', $$select public.purge_old_visitor_entries()$$);
