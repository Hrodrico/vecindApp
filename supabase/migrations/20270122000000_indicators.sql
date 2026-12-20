/**
 * * Indicadores: totales del condominio por mes, para ver cómo se usa la app y cómo funciona la comunidad.
 * * indicator_months guarda solo totales (nunca de una vivienda o una persona): metric dice qué se cuenta
 * * (ej: 'parking.reservations') y dimension lo separa cuando hace falta (ej: la categoría de una solicitud).
 * * Una fila existe solo si el valor no es cero.
 * ! Cuadratura con el origen: cada mes se recalcula mientras la base conserve todos sus datos originales y se
 * ! congela recién cuando el borrado por plazo de conservación empieza a tocarlo (indicator_intact_from()).
 * ! Así el total coincide con los datos mientras existen y no baja cuando se borran.
 * ! El detalle por vivienda nunca se guarda: indicator_units() lo calcula desde los datos originales, solo en
 * ! los meses completos, y se va con ellos (no extiende los plazos que informa el aviso de privacidad).
 */
create table public.indicator_months (
  community_id text not null references public.communities (id) on delete cascade,
  -- * Primer día del mes, en la zona horaria del condominio.
  month date not null check (extract(day from month) = 1),
  metric text not null check (metric ~ '^[a-z]+\.[a-z_]+$'),
  dimension text not null default '' check (char_length(dimension) <= 60),
  value numeric not null,
  updated_at timestamptz not null default now(),
  primary key (community_id, month, metric, dimension)
);

/**
 * * Viviendas que ingresaron cada mes (para "Uso de la app"): solo el mes en curso y el anterior, que es lo que
 * * se recalcula; los meses cerrados quedan como un total en indicator_months y sus filas se borran.
 * ! Supabase guarda solo el último ingreso de cada cuenta: sin esta tabla no se sabe quién ingresó en el mes.
 */
create table public.indicator_unit_sign_ins (
  community_id text not null,
  month date not null,
  unit_id uuid not null,
  primary key (community_id, month, unit_id),
  foreign key (community_id, unit_id) references public.units (community_id, id) on delete cascade
);

alter table public.indicator_months enable row level security;
alter table public.indicator_unit_sign_ins enable row level security;
-- * Sin políticas ni permisos: nadie las lee por la API. Se leen con las funciones de abajo, que filtran por perfil.
revoke all on public.indicator_months, public.indicator_unit_sign_ins from anon, authenticated;

-- * Mes local (primer día) de un instante, en la zona del condominio.
create function public.local_month(p_at timestamptz, p_time_zone text) returns date
language sql stable
set search_path = ''
as $$
  select date_trunc('month', p_at at time zone p_time_zone)::date;
$$;

/**
 * * Primer mes que conserva todos sus datos con un plazo de conservación de p_months meses: el borrado elimina lo
 * * anterior a now() - plazo, así que el mes donde cae ese corte ya está incompleto y se toma el siguiente.
 * * Sin plazo (null), los datos no se borran y todo mes está completo.
 */
create function public.indicator_intact_from(p_months integer, p_time_zone text) returns date
language sql stable
set search_path = ''
as $$
  select case when p_months is null then date '1900-01-01'
    else (public.local_month(now() - make_interval(months => p_months), p_time_zone) + interval '1 month')::date
  end;
$$;

/**
 * * Recalcula los indicadores de un condominio. Con p_all recalcula toda la historia (al crear la tabla); si no,
 * * desde el primer mes completo de cada área, y nunca más de 24 meses atrás.
 */
create function public.refresh_indicators(p_community_id text, p_all boolean default false) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  s public.community_settings;
  tz text;
  cur date;
  v_floor date;
  v_from date;
begin
  select * into s from public.community_settings where community_id = p_community_id;
  select time_zone into tz from public.communities where id = p_community_id;
  if s is null or tz is null then
    return;
  end if;
  cur := public.local_month(now(), tz);
  v_floor := case when p_all then date '1900-01-01' else (cur - interval '24 months')::date end;

  -- * Estacionamientos (reservas de los vecinos, visitas y servicios; sin las canceladas).
  v_from := case when p_all then v_floor else greatest(v_floor, public.indicator_intact_from(s.reservation_retention_months, tz)) end;
  delete from public.indicator_months
  where community_id = p_community_id and metric like 'parking.%' and month >= v_from;
  insert into public.indicator_months (community_id, month, metric, dimension, value)
  select p_community_id, m, metric, dimension, value from (
    select public.local_month(r.starts_at, tz) m, 'parking.reservations' metric, '' dimension, count(*)::numeric value
    from public.parking_reservations r
    where r.community_id = p_community_id and r.cancelled_at is null
    group by 1
    union all
    select public.local_month(r.starts_at, tz), 'parking.minutes', '',
      sum(extract(epoch from (r.ends_at - r.starts_at)) / 60)::integer
    from public.parking_reservations r
    where r.community_id = p_community_id and r.cancelled_at is null
    group by 1
    union all
    select public.local_month(r.starts_at, tz), 'parking.by_weekday',
      extract(isodow from r.starts_at at time zone tz)::text, count(*)
    from public.parking_reservations r
    where r.community_id = p_community_id and r.cancelled_at is null
    group by 1, 3
    union all
    select public.local_month(r.starts_at, tz), 'parking.by_hour',
      extract(hour from r.starts_at at time zone tz)::text, count(*)
    from public.parking_reservations r
    where r.community_id = p_community_id and r.cancelled_at is null
    group by 1, 3
    union all
    -- * Las que la caseta o la administración cancelaron a otra vivienda.
    select public.local_month(r.starts_at, tz), 'parking.staff_cancelled', '', count(*)
    from public.parking_reservations r
    join public.people p on p.id = r.cancelled_by
    where r.community_id = p_community_id and r.cancelled_at is not null
      and p.role in ('concierge', 'admin', 'superadmin') and r.cancelled_by is distinct from r.person_id
    group by 1
  ) x
  where m >= v_from;

  -- * Visitas (con el plazo de las visitas).
  v_from := case when p_all then v_floor else greatest(v_floor, public.indicator_intact_from(s.visitor_retention_months, tz)) end;
  delete from public.indicator_months
  where community_id = p_community_id and metric like 'visitors.%' and month >= v_from;
  insert into public.indicator_months (community_id, month, metric, dimension, value)
  select p_community_id, m, metric, dimension, value from (
    select public.local_month(v.entered_at, tz) m, 'visitors.entries' metric, v.kind::text dimension,
      count(*)::numeric value
    from public.visitor_entries v
    where v.community_id = p_community_id
    group by 1, 3
    union all
    select public.local_month(v.entered_at, tz), 'visitors.by_hour',
      extract(hour from v.entered_at at time zone tz)::text, count(*)
    from public.visitor_entries v
    where v.community_id = p_community_id
    group by 1, 3
    union all
    select public.local_month(v.entered_at, tz), 'visitors.unidentified', '', count(*)
    from public.visitor_entries v
    where v.community_id = p_community_id and v.unidentified
    group by 1
    union all
    -- * Se pasó del plazo: salió después del término de su estacionamiento, o sigue dentro con el plazo vencido.
    select public.local_month(v.entered_at, tz), 'visitors.overstays', '', count(*)
    from public.visitor_entries v
    join public.parking_reservations r on r.id = v.reservation_id
    where v.community_id = p_community_id and coalesce(v.exited_at, now()) > r.ends_at
    group by 1
  ) x
  where m >= v_from;

  -- * Encomiendas (por el mes en que llegaron).
  v_from := case when p_all then v_floor else greatest(v_floor, public.indicator_intact_from(s.parcel_retention_months, tz)) end;
  delete from public.indicator_months
  where community_id = p_community_id and metric like 'parcels.%' and month >= v_from;
  insert into public.indicator_months (community_id, month, metric, dimension, value)
  select p_community_id, m, metric, dimension, value from (
    select public.local_month(p.received_at, tz) m, 'parcels.received' metric, '' dimension, count(*)::numeric value
    from public.parcels p
    where p.community_id = p_community_id
    group by 1
    union all
    select public.local_month(p.received_at, tz), 'parcels.delivered', '', count(*)
    from public.parcels p
    where p.community_id = p_community_id and p.delivered_at is not null
    group by 1
    union all
    -- * Horas hasta retirarla, sumadas: el promedio es delivery_hours / delivered.
    select public.local_month(p.received_at, tz), 'parcels.delivery_hours', '',
      round(sum(extract(epoch from (p.delivered_at - p.received_at)) / 3600)::numeric, 1)
    from public.parcels p
    where p.community_id = p_community_id and p.delivered_at is not null
    group by 1
  ) x
  where m >= v_from;

  -- * Libro de novedades.
  v_from := case when p_all then v_floor else greatest(v_floor, public.indicator_intact_from(s.logbook_retention_months, tz)) end;
  delete from public.indicator_months
  where community_id = p_community_id and metric like 'logbook.%' and month >= v_from;
  insert into public.indicator_months (community_id, month, metric, dimension, value)
  select p_community_id, m, metric, dimension, value from (
    select public.local_month(e.occurred_at, tz) m, 'logbook.novelties' metric, '' dimension, count(*)::numeric value
    from public.logbook_entries e
    where e.community_id = p_community_id and e.kind = 'novelty'
    group by 1
    union all
    select public.local_month(e.occurred_at, tz), 'logbook.complaints', '', count(*)
    from public.logbook_entries e
    where e.community_id = p_community_id and e.kind = 'complaint'
    group by 1
    union all
    select public.local_month(e.occurred_at, tz), 'logbook.complaints_answered', '', count(*)
    from public.logbook_entries e
    where e.community_id = p_community_id and e.kind = 'complaint' and e.responded_at is not null
    group by 1
    union all
    select public.local_month(e.occurred_at, tz), 'logbook.response_hours', '',
      round(sum(extract(epoch from (e.responded_at - e.occurred_at)) / 3600)::numeric, 1)
    from public.logbook_entries e
    where e.community_id = p_community_id and e.kind = 'complaint' and e.responded_at is not null
    group by 1
  ) x
  where m >= v_from;

  -- * Avisos publicados y viviendas que los leyeron (cada aviso cuenta sus viviendas destinatarias).
  v_from := case when p_all then v_floor else greatest(v_floor, public.indicator_intact_from(s.announcement_retention_months, tz)) end;
  delete from public.indicator_months
  where community_id = p_community_id and metric like 'announcements.%' and month >= v_from;
  insert into public.indicator_months (community_id, month, metric, dimension, value)
  select p_community_id, m, metric, dimension, value from (
    select public.local_month(a.published_at, tz) m, 'announcements.published' metric, a.kind dimension,
      count(*)::numeric value
    from public.announcements a
    where a.community_id = p_community_id and a.published_at is not null
    group by 1, 3
    union all
    select public.local_month(a.published_at, tz), 'announcements.target_units', '',
      sum(case when a.all_units
        then (select count(*) from public.units u where u.community_id = a.community_id)
        else (select count(*) from public.announcement_units au where au.announcement_id = a.id)
      end)
    from public.announcements a
    where a.community_id = p_community_id and a.published_at is not null
    group by 1
    union all
    select public.local_month(a.published_at, tz), 'announcements.read_units', '',
      sum((
        select count(distinct um.unit_id)
        from public.announcement_reads ar
        join public.unit_members um on um.person_id = ar.person_id
        where ar.announcement_id = a.id
          and (a.all_units or um.unit_id in (select au.unit_id from public.announcement_units au where au.announcement_id = a.id))
      ))
    from public.announcements a
    where a.community_id = p_community_id and a.published_at is not null
    group by 1
  ) x
  where m >= v_from and value > 0;

  -- * Caseta sin identificar: acciones de la cuenta de conserjería, con el plazo de la auditoría. Cuenta desde que
  -- * existe el conserje de turno, como unidentified_concierge_actions().
  v_from := case when p_all then v_floor else greatest(v_floor, public.indicator_intact_from(s.audit_retention_months, tz)) end;
  delete from public.indicator_months
  where community_id = p_community_id and metric like 'concierge.%' and month >= v_from;
  insert into public.indicator_months (community_id, month, metric, dimension, value)
  select p_community_id, public.local_month(a.created_at, tz), x.metric, '', count(*)
  from public.audit_log a
  join public.people p on p.id = a.actor_person_id
  cross join lateral (
    select 'concierge.actions' metric
    union all
    select 'concierge.unidentified' where a.actor_concierge_id is null
  ) x
  where a.community_id = p_community_id
    and p.role = 'concierge'
    and a.table_name <> 'concierges'
    and a.created_at >= (select min(cs.started_at) from public.concierge_shifts cs where cs.community_id = p_community_id)
    and public.local_month(a.created_at, tz) >= v_from
  group by 2, 3;

  -- * Solicitudes de mantención y muro: no se borran por plazo, así que solo pesa el tope de 24 meses.
  v_from := v_floor;
  delete from public.indicator_months
  where community_id = p_community_id and (metric like 'maintenance.%' or metric like 'wall.%') and month >= v_from;
  insert into public.indicator_months (community_id, month, metric, dimension, value)
  select p_community_id, m, metric, dimension, value from (
    select public.local_month(q.created_at, tz) m, 'maintenance.reported' metric, q.category dimension,
      count(*)::numeric value
    from public.maintenance_requests q
    where q.community_id = p_community_id
    group by 1, 3
    union all
    select public.local_month(q.created_at, tz), 'maintenance.reported_scope', q.scope::text, count(*)
    from public.maintenance_requests q
    where q.community_id = p_community_id
    group by 1, 3
    union all
    select public.local_month(q.resolved_at, tz), 'maintenance.resolved', '', count(*)
    from public.maintenance_requests q
    where q.community_id = p_community_id and q.status = 'resolved' and q.resolved_at is not null
    group by 1
    union all
    /**
     * * Cuántas se resolvieron en cada cantidad de horas, por prioridad ('urgent:37'): el plazo de cada prioridad
     * * vive en la config de la app (config.maintenance.dueHours), que calcula el % dentro del plazo y el promedio.
     */
    select public.local_month(q.resolved_at, tz), 'maintenance.resolved_hours',
      q.priority::text || ':' || ceil(extract(epoch from (q.resolved_at - q.created_at)) / 3600)::integer, count(*)
    from public.maintenance_requests q
    where q.community_id = p_community_id and q.status = 'resolved' and q.resolved_at is not null
    group by 1, 3
    union all
    select public.local_month(q.resolved_at, tz), 'maintenance.cost', '', sum(c.amount)
    from public.maintenance_requests q
    join public.maintenance_costs c on c.request_id = q.id
    where q.community_id = p_community_id and q.resolved_at is not null and c.amount is not null
    group by 1
    union all
    select public.local_month(w.published_at, tz), 'wall.posts', '', count(*)
    from public.wall_posts w
    where w.community_id = p_community_id and w.published_at is not null
    group by 1
    union all
    select public.local_month(l.created_at, tz), 'wall.likes', '', count(*)
    from public.wall_likes l
    where l.community_id = p_community_id
    group by 1
    union all
    select public.local_month(c.created_at, tz), 'wall.comments', '', count(*)
    from public.wall_comments c
    where c.community_id = p_community_id
    group by 1
  ) x
  where m >= v_from and value > 0;

  -- * Uso de la app: el mes en curso y el anterior salen del registro de ingresos; los anteriores quedan congelados.
  delete from public.indicator_months
  where community_id = p_community_id and metric = 'app.active_units' and month >= (cur - interval '1 month')::date;
  insert into public.indicator_months (community_id, month, metric, dimension, value)
  select p_community_id, i.month, 'app.active_units', '', count(*)
  from public.indicator_unit_sign_ins i
  where i.community_id = p_community_id and i.month >= (cur - interval '1 month')::date
  group by i.month;
  delete from public.indicator_unit_sign_ins
  where community_id = p_community_id and month < (cur - interval '1 month')::date;
end;
$$;

create function public.refresh_all_indicators() returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  c record;
begin
  for c in select id from public.communities loop
    perform public.refresh_indicators(c.id);
  end loop;
end;
$$;

revoke execute on function public.refresh_indicators, public.refresh_all_indicators from public, anon, authenticated;

-- * Cada ingreso marca las viviendas de la persona en el mes (la cuenta de la caseta y el equipo no tienen).
create function public.record_indicator_sign_in() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.last_sign_in_at is null or new.last_sign_in_at is not distinct from old.last_sign_in_at then
    return new;
  end if;
  insert into public.indicator_unit_sign_ins (community_id, month, unit_id)
  select um.community_id, public.local_month(new.last_sign_in_at, c.time_zone), um.unit_id
  from public.people p
  join public.unit_members um on um.person_id = p.id
  join public.communities c on c.id = um.community_id
  where p.auth_user_id = new.id and p.active
  on conflict do nothing;
  return new;
end;
$$;
revoke execute on function public.record_indicator_sign_in from public, anon, authenticated;

create trigger on_auth_user_signed_in_indicators after update of last_sign_in_at on auth.users
  for each row execute function public.record_indicator_sign_in();

/**
 * * Qué puede ver cada perfil (un solo lugar, para indicators() e indicator_snapshot()):
 * * - Vecinos (y el encargado de eventos): solo estacionamientos y solicitudes, sin costos.
 * * - Comité: todo en totales; los costos solo si gestiona la mantención y los reclamos solo si lee el libro.
 * *   Nada de lo que es de la administración: la caseta sin identificar, las visitas que se pasaron del plazo y
 * *   las reservas que la caseta canceló.
 * * - Administración y super administrador: todo.
 * * - Conserjería: nada.
 */
create function public.can_view_indicator(p_metric text) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select case
    when public.has_any_role('{admin,superadmin}') then true
    when public.has_any_role('{committee}') then
      p_metric not in ('concierge.actions', 'concierge.unidentified', 'visitors.overstays', 'parking.staff_cancelled')
      and (p_metric <> 'maintenance.cost' or public.can_manage_maintenance())
      and (p_metric not in ('logbook.complaints', 'logbook.complaints_answered', 'logbook.response_hours')
        or public.can_read_logbook())
    when public.has_any_role('{resident,events}') then
      (p_metric like 'parking.%' and p_metric <> 'parking.staff_cancelled')
      or (p_metric like 'maintenance.%' and p_metric <> 'maintenance.cost')
    else false
  end;
$$;

-- * Los últimos p_months meses (con el en curso) que el perfil puede ver.
create function public.indicators(p_months integer default 12)
returns table (month date, metric text, dimension text, value numeric)
language sql stable security definer
set search_path = ''
as $$
  select i.month, i.metric, i.dimension, i.value
  from public.indicator_months i
  join public.communities c on c.id = i.community_id
  where i.community_id = public.current_community_id()
    and i.month > (public.local_month(now(), c.time_zone) - make_interval(months => least(greatest(p_months, 1), 24)))
    and public.can_view_indicator(i.metric)
  order by i.month, i.metric, i.dimension;
$$;

/**
 * * Lo que no es por mes sino de hoy: el censo de mascotas por tipo y las viviendas que nunca han ingresado
 * * (alguna persona de la casa con una cuenta que ya ingresó).
 */
create function public.indicator_snapshot()
returns table (metric text, dimension text, value numeric)
language sql stable security definer
set search_path = ''
as $$
  select x.metric, x.dimension, x.value from (
    select 'pets.by_species' metric, p.species dimension, count(*)::numeric value
    from public.pets p
    where p.community_id = public.current_community_id() and p.active
    group by p.species
    union all
    select 'app.units', '', count(*) from public.units u where u.community_id = public.current_community_id()
    union all
    select 'app.never_units', '', count(*)
    from public.units u
    where u.community_id = public.current_community_id()
      and not exists (
        select 1
        from public.unit_members um
        join public.people p on p.id = um.person_id
        join auth.users au on au.id = p.auth_user_id
        where um.unit_id = u.id and p.active and au.last_sign_in_at is not null
      )
  ) x
  where public.has_any_role('{committee,admin,superadmin}');
$$;

/**
 * * Desde qué mes hay detalle por vivienda en cada área: el primer mes que conserva todos sus datos.
 * * Solo para la administración, que es la única que ve el detalle.
 */
create function public.indicator_detail_from()
returns table (area text, from_month date)
language sql stable security definer
set search_path = ''
as $$
  select x.area, x.from_month
  from public.community_settings s
  join public.communities c on c.id = s.community_id
  cross join lateral (values
    ('parking', public.indicator_intact_from(s.reservation_retention_months, c.time_zone)),
    ('visitors', public.indicator_intact_from(s.visitor_retention_months, c.time_zone)),
    ('parcels', public.indicator_intact_from(s.parcel_retention_months, c.time_zone)),
    ('maintenance', public.indicator_intact_from(null, c.time_zone))
  ) x (area, from_month)
  where s.community_id = public.current_community_id() and public.has_any_role('{admin,superadmin}');
$$;

/**
 * * Detalle por vivienda, calculado desde los datos originales y solo en los meses completos (mismas reglas que
 * * refresh_indicators(), así la suma de las viviendas cuadra con el total). Solo la administración.
 */
create function public.indicator_units(p_months integer default 12)
returns table (month date, unit_id uuid, metric text, value numeric)
language plpgsql stable security definer
set search_path = ''
as $$
declare
  s public.community_settings;
  tz text;
  v_since date;
begin
  if not public.has_any_role('{admin,superadmin}') then
    return;
  end if;
  select * into s from public.community_settings where community_id = public.current_community_id();
  select time_zone into tz from public.communities where id = public.current_community_id();
  v_since := (public.local_month(now(), tz) - make_interval(months => least(greatest(p_months, 1), 24) - 1))::date;

  return query
  select x.m, x.unit_id, x.metric, x.value from (
    select public.local_month(r.starts_at, tz) m, r.unit_id, 'parking.reservations' metric, count(*)::numeric value
    from public.parking_reservations r
    where r.community_id = s.community_id and r.cancelled_at is null
      and public.local_month(r.starts_at, tz) >= public.indicator_intact_from(s.reservation_retention_months, tz)
    group by 1, 2
    union all
    select public.local_month(r.starts_at, tz), r.unit_id, 'parking.minutes',
      sum(extract(epoch from (r.ends_at - r.starts_at)) / 60)::integer
    from public.parking_reservations r
    where r.community_id = s.community_id and r.cancelled_at is null
      and public.local_month(r.starts_at, tz) >= public.indicator_intact_from(s.reservation_retention_months, tz)
    group by 1, 2
    union all
    select public.local_month(v.entered_at, tz), v.unit_id, 'visitors.entries', count(*)
    from public.visitor_entries v
    where v.community_id = s.community_id
      and public.local_month(v.entered_at, tz) >= public.indicator_intact_from(s.visitor_retention_months, tz)
    group by 1, 2
    union all
    select public.local_month(v.entered_at, tz), v.unit_id, 'visitors.overstays', count(*)
    from public.visitor_entries v
    join public.parking_reservations r on r.id = v.reservation_id
    where v.community_id = s.community_id and coalesce(v.exited_at, now()) > r.ends_at
      and public.local_month(v.entered_at, tz) >= public.indicator_intact_from(s.visitor_retention_months, tz)
    group by 1, 2
    union all
    select public.local_month(p.received_at, tz), p.unit_id, 'parcels.received', count(*)
    from public.parcels p
    where p.community_id = s.community_id
      and public.local_month(p.received_at, tz) >= public.indicator_intact_from(s.parcel_retention_months, tz)
    group by 1, 2
    union all
    select public.local_month(q.created_at, tz), q.unit_id, 'maintenance.reported', count(*)
    from public.maintenance_requests q
    where q.community_id = s.community_id and q.unit_id is not null
    group by 1, 2
  ) x
  where x.m >= v_since
  order by 1, 3, 2;
end;
$$;

revoke execute on function public.can_view_indicator, public.indicators, public.indicator_snapshot,
  public.indicator_detail_from, public.indicator_units from public, anon;
grant execute on function public.can_view_indicator, public.indicators, public.indicator_snapshot,
  public.indicator_detail_from, public.indicator_units to authenticated;

-- * Cada hora: el mes en curso cambia con cada reserva, visita o solicitud.
select cron.schedule('refresh-indicators', '20 * * * *', $$select public.refresh_all_indicators()$$);

-- * La historia que ya existe, de una vez.
select public.refresh_indicators(id, true) from public.communities;
