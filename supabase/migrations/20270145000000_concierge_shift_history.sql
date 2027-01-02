/**
 * * Turnos de la caseta: quién cubrió cada turno, con su hora real de ingreso y de término, solo para la
 * * administración (Administración → Conserjes → Ver turnos).
 * ! Como indicator_concierges(), nunca se copia: se lee de concierge_shifts, así se va con los turnos cuando se borran
 * ! por su plazo (el de la auditoría). El comité no lo ve, aunque gestione a los conserjes: lo dice el aviso de
 * ! privacidad.
 */
create function public.concierge_shift_history(p_from timestamptz, p_to timestamptz)
returns table (
  id uuid,
  concierge_id uuid,
  first_name text,
  last_name text,
  kind text,
  started_at timestamptz,
  ends_at timestamptz,
  ended_at timestamptz
)
language sql stable security definer
set search_path = ''
as $$
  select sh.id, c.id, c.first_name, c.last_name, c.kind, sh.started_at, sh.ends_at, sh.ended_at
  from public.concierge_shifts sh
  join public.concierges c on c.id = sh.concierge_id
  where public.has_any_role('{admin,superadmin}')
    and sh.community_id = public.current_community_id()
    and sh.started_at >= p_from
    and sh.started_at < p_to
  order by sh.started_at, sh.id;
$$;

-- * El turno más antiguo que se conserva: antes de él no hay registro, así que nada se marca "sin identificar".
create function public.first_concierge_shift_at() returns timestamptz
language sql stable security definer
set search_path = ''
as $$
  select min(sh.started_at)
  from public.concierge_shifts sh
  where public.has_any_role('{admin,superadmin}')
    and sh.community_id = public.current_community_id();
$$;

revoke execute on function public.concierge_shift_history, public.first_concierge_shift_at from public, anon;
grant execute on function public.concierge_shift_history, public.first_concierge_shift_at to authenticated;
