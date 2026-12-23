/**
 * * Rendimiento con un año de uso (carga de prueba de 88 viviendas, scripts/carga-de-prueba).
 * ! Una función security definer dentro de una política no se expande: se llama una vez por fila. Con miles de
 * ! filas, las listas de solicitudes, avisos y el inicio tardaban cientos de milisegundos. Las políticas preguntan
 * ! ahora con funciones sin parámetros de la fila (se calculan una vez por consulta: `(select …)`) y con las
 * ! viviendas de la persona como lista (`unit_id in (select unnest(…))`).
 */

-- * Las viviendas de la persona de la sesión: la misma regla de is_unit_member(), de una vez.
create function public.current_unit_ids()
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(um.unit_id), '{}')
  from public.unit_members um
  join public.people p on p.id = um.person_id
  where public.session_verified() and p.auth_user_id = (select auth.uid()) and p.active;
$$;

revoke all on function public.current_unit_ids() from public, anon;
grant execute on function public.current_unit_ids() to authenticated;

-- ! Repite can_see_maintenance(), que siguen usando las funciones: al cambiar una, cambiar la otra.
alter policy "el condominio ve las comunes; la vivienda, las suyas" on public.maintenance_requests
  using (
    community_id = (select public.current_community_id())
    and (
      scope = 'common'
      or unit_id in (select unnest(public.current_unit_ids()))
      or reporter_id = (select public.current_person_id())
      or (select public.can_manage_maintenance())
    )
  );

alter policy "la vivienda y el personal ven sus vehículos" on public.vehicles
  using (
    unit_id in (select unnest(public.current_unit_ids()))
    or (
      community_id = (select public.current_community_id())
      and (select public.has_any_role('{concierge,admin,superadmin}'::public.app_role[]))
    )
  );

alter policy "quien publica ve las viviendas de un aviso; cada vecino, las su" on public.announcement_units
  using ((select public.can_publish_announcements()) or unit_id in (select unnest(public.current_unit_ids())));

alter policy "cada persona ve los avisos que le llegan" on public.announcements
  using (
    community_id = (select public.current_community_id())
    and (
      (published_at is null and author_id = (select public.current_person_id()))
      or (
        published_at is not null
        and (
          (select public.can_publish_announcements())
          or (
            (
              all_units
              or exists (
                select 1
                from public.announcement_units u
                where u.announcement_id = announcements.id and u.unit_id in (select unnest(public.current_unit_ids()))
              )
            )
            and (kind <> 'lost_found' or (resolved_at is null and visible_until >= (select public.community_today())))
          )
        )
      )
    )
  );

/**
 * * can_view_indicator() revisa el perfil varias veces: se pregunta una vez por métrica (unas 24) y no por cada
 * * fila. Las métricas van aparte y materializadas: si no, Postgres empuja el filtro a cada fila de la tabla.
 */
create or replace function public.indicators(p_months integer default 12)
returns table (month date, metric text, dimension text, value numeric)
language sql
stable
security definer
set search_path = ''
as $$
  with scope as (
    select c.id,
      public.local_month(now(), c.time_zone) - make_interval(months => least(greatest(p_months, 1), 24)) as since
    from public.communities c
    where c.id = public.current_community_id()
  ), metrics as materialized (
    select distinct i.metric
    from public.indicator_months i
    join scope s on s.id = i.community_id
  ), allowed as materialized (
    select m.metric from metrics m where public.can_view_indicator(m.metric)
  )
  select i.month, i.metric, i.dimension, i.value
  from public.indicator_months i
  join scope s on s.id = i.community_id
  where i.month > s.since and i.metric in (select a.metric from allowed a)
  order by i.month, i.metric, i.dimension;
$$;
