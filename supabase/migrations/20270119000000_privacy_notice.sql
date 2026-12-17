/**
 * * Aviso de privacidad (Ley 21.719): quién es el responsable de los datos y a qué correo se piden acceso,
 * * corrección o borrado (lo edita la administración en community_settings), y qué versión del aviso leyó cada persona
 * * al entrar (`privacy_notice_reads`), como constancia de que se le informó. No es un consentimiento.
 * * La página /privacidad es pública: la leen las visitas desde el QR de la caseta, sin sesión.
 */
alter table public.community_settings
  add column privacy_controller_name text
    check (privacy_controller_name is null or length(btrim(privacy_controller_name)) between 1 and 120),
  add column privacy_contact_email text
    check (privacy_contact_email is null or privacy_contact_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$');

-- * Una fila por persona: la última versión que leyó. Sin auditoría: la fila ya es la constancia.
create table public.privacy_notice_reads (
  person_id uuid primary key references public.people (id) on delete cascade,
  community_id text not null references public.communities (id) on delete cascade,
  version text not null check (length(version) between 1 and 20),
  read_at timestamptz not null default now()
);

alter table public.privacy_notice_reads enable row level security;

create policy "cada persona ve lo que leyó y la administración, el condominio" on public.privacy_notice_reads
  for select to authenticated
  using (
    community_id = (select public.current_community_id())
    and (person_id = (select public.current_person_id()) or (select public.has_any_role('{admin,superadmin}')))
  );

revoke all on public.privacy_notice_reads from anon, authenticated;
grant select on public.privacy_notice_reads to authenticated;

-- * La persona de la sesión deja constancia de que leyó esta versión.
create function public.read_privacy_notice(p_version text) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_person uuid := public.current_person_id();
begin
  if v_person is null then
    raise exception 'Inicia sesión para leer el aviso de privacidad.' using errcode = '42501';
  end if;
  insert into public.privacy_notice_reads (person_id, community_id, version)
  values (v_person, public.current_community_id(), p_version)
  on conflict (person_id) do update set version = excluded.version, read_at = now();
end;
$$;

/**
 * * Lo que muestra la página pública, también sin sesión: el responsable, su correo (la ley pide publicarlo) y los
 * * plazos de conservación. Nada más de la configuración.
 */
create function public.public_privacy_notice(p_community text)
returns table (
  controller_name text, contact_email text,
  reservation_months integer, visitor_months integer, frequent_visitor_months integer, audit_months integer,
  inactive_person_months integer, maintenance_photo_months integer, notification_months integer,
  pet_months integer, parcel_months integer, announcement_months integer, logbook_months integer
)
language sql stable security definer
set search_path = ''
as $$
  select s.privacy_controller_name, s.privacy_contact_email,
    s.reservation_retention_months, s.visitor_retention_months,
    s.frequent_visitor_retention_months, s.audit_retention_months,
    s.inactive_person_retention_months, s.maintenance_photo_retention_months,
    s.notification_retention_months, s.pet_retention_months, s.parcel_retention_months,
    s.announcement_retention_months, s.logbook_retention_months
  from public.community_settings s
  where s.community_id = p_community;
$$;

-- * Cuántas personas activas leyeron esta versión, de las que deben (la cuenta de la caseta no). Solo la gestión.
create function public.privacy_notice_summary(p_version text) returns table (read_count integer, total integer)
language sql stable security definer
set search_path = ''
as $$
  select
    count(*) filter (where r.version = p_version)::integer,
    count(*)::integer
  from public.people p
  left join public.privacy_notice_reads r on r.person_id = p.id
  where p.community_id = public.current_community_id()
    and p.active and p.role <> 'concierge'
    and public.has_any_role('{admin,superadmin}');
$$;

revoke execute on function public.read_privacy_notice, public.privacy_notice_summary from public, anon;
grant execute on function public.read_privacy_notice, public.privacy_notice_summary to authenticated;
grant execute on function public.public_privacy_notice to anon, authenticated;
