/**
 * * Cada conserje lee el aviso de privacidad en su primer turno. La cuenta de la caseta es compartida: la constancia
 * * va por conserje (con su PIN o su huella ya puestos) y no por persona (`privacy_notice_reads`).
 */
create table public.concierge_privacy_reads (
  concierge_id uuid primary key references public.concierges (id) on delete cascade,
  community_id text not null references public.communities (id) on delete cascade,
  version text not null check (length(version) between 1 and 20),
  read_at timestamptz not null default now()
);

create index concierge_privacy_reads_community_idx on public.concierge_privacy_reads (community_id);

-- ! Como los turnos: nadie la lee ni escribe desde la API, solo con las funciones de abajo.
alter table public.concierge_privacy_reads enable row level security;
revoke all on public.concierge_privacy_reads from anon, authenticated;

-- * El conserje con el turno abierto en este equipo deja constancia de que leyó esta versión.
create function public.read_concierge_privacy_notice(p_version text) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_concierge uuid;
begin
  perform public.assert_concierge_booth();
  v_concierge := public.current_concierge_id();
  if v_concierge is null then
    raise exception 'Tu turno se cerró. Identifícate de nuevo.' using errcode = '42501';
  end if;
  insert into public.concierge_privacy_reads (concierge_id, community_id, version)
  values (v_concierge, public.current_community_id(), p_version)
  on conflict (concierge_id) do update set version = excluded.version, read_at = now();
end;
$$;

-- * El turno y la lista de la caseta dicen además qué versión leyó cada uno (cambia el tipo: se recrean).
drop function public.current_concierge_shift();
create function public.current_concierge_shift()
returns table (id uuid, concierge_id uuid, name text, pending boolean, ends_at timestamptz, privacy_version text)
language sql stable security definer
set search_path = ''
as $$
  select s.id, c.id, public.concierge_name(c), c.status = 'pending', s.ends_at, r.version
  from public.concierge_shifts s
  join public.concierges c on c.id = s.concierge_id
  left join public.concierge_privacy_reads r on r.concierge_id = c.id
  where s.id = public.current_concierge_shift_id();
$$;

drop function public.concierge_roster();
create function public.concierge_roster()
returns table (
  id uuid, name text, pending boolean, has_pin boolean, locked_until timestamptz, has_passkey boolean,
  privacy_version text
)
language sql stable security definer
set search_path = ''
as $$
  select c.id, public.concierge_name(c), c.status = 'pending', p.concierge_id is not null,
    case when p.locked_until > now() then p.locked_until end,
    exists (select 1 from public.concierge_passkeys k where k.concierge_id = c.id),
    r.version
  from public.concierges c
  left join public.concierge_pins p on p.concierge_id = c.id
  left join public.concierge_privacy_reads r on r.concierge_id = c.id
  where c.community_id = public.current_community_id()
    and c.status in ('approved', 'pending')
    and public.has_any_role('{concierge}')
    and public.concierge_shift_enabled(c.community_id)
  order by c.first_name, c.last_name;
$$;

-- * El resumen de la gestión cuenta aparte a los conserjes (0 con el conserje de turno apagado: no se identifican).
drop function public.privacy_notice_summary(text);
create function public.privacy_notice_summary(p_version text)
returns table (read_count integer, total integer, concierge_read_count integer, concierge_total integer)
language sql stable security definer
set search_path = ''
as $$
  select p.read_count, p.total, c.read_count, c.total
  from (
    select count(*) filter (where r.version = p_version)::integer as read_count, count(*)::integer as total
    from public.people p
    left join public.privacy_notice_reads r on r.person_id = p.id
    where p.community_id = public.current_community_id()
      and p.active and p.role <> 'concierge'
      and public.has_any_role('{admin,superadmin}')
  ) p
  cross join (
    select count(*) filter (where r.version = p_version)::integer as read_count, count(*)::integer as total
    from public.concierges c
    left join public.concierge_privacy_reads r on r.concierge_id = c.id
    where c.community_id = public.current_community_id()
      and c.status in ('approved', 'pending')
      and public.concierge_shift_enabled(c.community_id)
      and public.has_any_role('{admin,superadmin}')
  ) c;
$$;

revoke execute on function public.read_concierge_privacy_notice, public.current_concierge_shift,
  public.concierge_roster, public.privacy_notice_summary from public, anon;
grant execute on function public.read_concierge_privacy_notice, public.current_concierge_shift,
  public.concierge_roster, public.privacy_notice_summary to authenticated;
