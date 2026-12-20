/**
 * * Indicadores: "Tu vivienda", lo de quien mira en el mes en curso y en el anterior. Las visitas y las reservas
 * * son de la vivienda (las ve igual toda la casa, y solo desde que la persona vive ahí); las encomiendas y las
 * * solicitudes, solo las suyas: las encomiendas en que es destinataria (como parcel_recipients(), nunca las del resto
 * * de la casa) y las solicitudes que reportó.
 * ! Solo totales por mes y solo de quien llama: nunca se guarda y nadie ve los de otra persona.
 */
create function public.indicator_mine(p_unit_id uuid default null)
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
  select min(m.created_at) into v_joined
  from public.unit_members m
  where m.unit_id = p_unit_id and m.person_id = v_me and m.community_id = v_community;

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

revoke execute on function public.indicator_mine from public, anon;
grant execute on function public.indicator_mine to authenticated;
