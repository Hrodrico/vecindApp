/**
 * * Indicadores: horas y turnos de cada conserje en el último mes cerrado y en el mes en curso, solo para la
 * * administración (área "Caseta sin identificar").
 * ! Como el detalle por vivienda, nunca se guarda: se calcula al leer desde concierge_shifts, así se va con los turnos
 * ! cuando se borran por su plazo (el de la auditoría, de al menos 12 meses: los dos meses siempre están completos).
 */

/**
 * * Un turno cuenta en el mes en que empezó (el de noche del 31 queda en ese mes) y dura hasta que se cerró
 * * ("Cambiar de conserje"), hasta el cambio de turno o, si sigue abierto, hasta ahora. Solo cuenta el tiempo en que
 * * el conserje se identificó: lo que la caseta trabajó sin identificarse no es de nadie.
 */
create function public.indicator_concierges()
returns table (month date, concierge_id uuid, first_name text, last_name text, shifts integer, minutes integer)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  tz text;
  v_since date;
begin
  if not public.has_any_role('{admin,superadmin}') then
    return;
  end if;
  select time_zone into tz from public.communities where id = public.current_community_id();
  v_since := (public.local_month(now(), tz) - interval '1 month')::date;

  return query
  select public.local_month(sh.started_at, tz), c.id, c.first_name, c.last_name, count(*)::integer,
    sum(greatest(0, extract(epoch from (least(coalesce(sh.ended_at, sh.ends_at), sh.ends_at, now()) - sh.started_at)) / 60))::integer
  from public.concierge_shifts sh
  join public.concierges c on c.id = sh.concierge_id
  where sh.community_id = public.current_community_id()
    and sh.started_at <= now()
    and public.local_month(sh.started_at, tz) >= v_since
  group by 1, 2, 3, 4
  order by 1, 6 desc, 3, 4;
end;
$$;

revoke execute on function public.indicator_concierges from public, anon;
grant execute on function public.indicator_concierges to authenticated;
