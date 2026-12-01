-- * Visitas: plazo del estacionamiento (sigue ocupado mientras la visita no salga, y se puede extender)
-- * y servicios fuera del límite de reservas vigentes de la vivienda.

/**
 * * Reservas que no cuentan para el límite de reservas vigentes de la vivienda: la ocupación de un
 * * servicio (maestro, técnico, empresa) que conserjería registra sin reserva. El límite lo aplica la
 * * app; el vecino no puede marcar sus propias reservas como exentas.
 */
alter table public.parking_reservations add column counts_toward_limit boolean not null default true;

alter policy "se reserva para la propia vivienda" on public.parking_reservations
  with check (
    community_id = (select public.current_community_id())
    and person_id = (select public.current_person_id())
    and (select public.is_unit_member(unit_id))
    and cancelled_at is null
    and counts_toward_limit
    and exists (
      select 1 from public.parking_spots s
      where s.community_id = parking_reservations.community_id and s.id = parking_reservations.spot_id and s.active
    )
  );

-- * Notas de conserjería sobre la visita (ej: "Mayordoma autoriza 2 h más"). La auditoría guarda cada cambio.
alter table public.visitor_entries add column notes text check (char_length(notes) <= 1000);

/**
 * * Horarios ocupados, ahora también con las visitas que siguen dentro pasado su plazo: su
 * * estacionamiento no se libera solo. Como no se sabe cuándo saldrán, se informa ocupado desde que
 * * venció hasta una hora más (OVERSTAY_HOLD_MINUTES en lib/visitors.ts), hasta que conserjería
 * * registre la salida o extienda el plazo.
 */
create or replace function public.parking_busy_slots(p_from timestamptz)
returns table (spot_id text, starts_at timestamptz, ends_at timestamptz)
language sql stable security definer
set search_path = ''
as $$
  select r.spot_id, r.starts_at, r.ends_at
  from public.parking_reservations r
  where r.community_id = public.current_community_id()
    and r.cancelled_at is null
    and r.ends_at > p_from
  union all
  select v.spot_id, r.ends_at, now() + interval '1 hour'
  from public.visitor_entries v
  join public.parking_reservations r on r.id = v.reservation_id
  where v.community_id = public.current_community_id()
    and v.exited_at is null
    and v.spot_id is not null
    and r.cancelled_at is null
    and r.ends_at <= now()
    and now() + interval '1 hour' > p_from
  order by starts_at;
$$;

/**
 * * Conserjería, administración o super administrador extienden el plazo de una visita que sigue
 * * dentro: la reserva que ocupa termina en p_until. Si choca con otra reserva de ese estacionamiento,
 * * la restricción de exclusión responde 23P01. La nota (opcional) se agrega a las de la visita.
 * * Devuelve false si la visita no existe, ya salió o no ocupa una reserva.
 */
create function public.extend_visitor_stay(p_id uuid, p_until timestamptz, p_note text default null) returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  v public.visitor_entries;
  note text := nullif(btrim(p_note), '');
begin
  if not public.has_any_role('{concierge,admin,superadmin}') then
    raise exception 'Sin permiso para extender el plazo de una visita.' using errcode = '42501';
  end if;
  if p_until <= now() then
    raise exception 'El nuevo plazo debe ser posterior a ahora.' using errcode = '22023';
  end if;
  select * into v from public.visitor_entries
  where id = p_id and community_id = public.current_community_id()
  for update;
  if not found or v.exited_at is not null or v.reservation_id is null then
    return false;
  end if;

  update public.parking_reservations set ends_at = p_until
  where id = v.reservation_id and cancelled_at is null;
  if not found then
    return false;
  end if;
  if note is not null then
    update public.visitor_entries set notes = concat_ws(E'\n', notes, note) where id = p_id;
  end if;
  return true;
end;
$$;

revoke execute on function public.extend_visitor_stay from public, anon;
grant execute on function public.extend_visitor_stay to authenticated;
