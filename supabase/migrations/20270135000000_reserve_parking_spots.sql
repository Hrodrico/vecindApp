/**
 * * Reservar varios estacionamientos en el mismo horario, en una sola petición (ej: tres visitas que llegan juntas).
 * * Cada uno pasa por reserve_parking_spot(), con sus reglas y el máximo de la vivienda (un permiso por obra descuenta
 * * una): si uno falla, no queda ninguno.
 * * En orden, para que dos viviendas que piden los mismos a la vez no se bloqueen entre sí.
 */
create function public.reserve_parking_spots(
  p_unit_id uuid,
  p_spot_ids text[],
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_accepts_accessible boolean default false
)
returns setof public.parking_reservations
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_spot text;
begin
  if coalesce(cardinality(p_spot_ids), 0) = 0 then
    raise exception 'Elige al menos un estacionamiento.' using errcode = '23514';
  end if;
  for v_spot in select distinct spot from unnest(p_spot_ids) as spot order by spot loop
    return next public.reserve_parking_spot(p_unit_id, v_spot, p_starts_at, p_ends_at, p_accepts_accessible);
  end loop;
end;
$$;

revoke all on function public.reserve_parking_spots(uuid, text[], timestamptz, timestamptz, boolean) from public, anon;
grant execute on function public.reserve_parking_spots(uuid, text[], timestamptz, timestamptz, boolean) to authenticated;
