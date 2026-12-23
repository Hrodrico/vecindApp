-- * El comité del directorio sale de Vecinos: antes eran contactos escritos a mano en el grupo "committee" y no
-- * coincidían con quienes tienen el perfil Comité. Ahora el grupo muestra a las personas con ese perfil, con el
-- * cargo que elige la administración y su celular solo si la persona lo permite.

-- * Cargo en el comité: el id de un cargo de la config del condominio (ej: "president"), con ":f" si se muestra en
-- * femenino ("Presidenta"). Los cargos cambian entre comunidades, así que la base solo revisa el formato y la app
-- * valida que exista.
alter table public.people
  add column committee_position text
    check (committee_position ~ '^[a-z][a-z0-9-]{0,39}(:f)?$');
comment on column public.people.committee_position is
  'Cargo en el comité (id de la config del condominio, con ":f" en femenino). Lo elige la administración.';

-- * La persona decide si su celular sale en el directorio (Mi Perfil); por defecto, no.
alter table public.people add column directory_phone boolean not null default false;
comment on column public.people.directory_phone is
  'Si es del comité, su celular se muestra en el directorio. Lo decide la propia persona.';

-- * Quien deja el comité pierde también su cargo: si vuelve, la administración lo elige de nuevo.
create or replace function public.clear_committee_responsible()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.role <> 'committee' then
    new.committee_responsible := false;
    new.committee_position := null;
  end if;
  return new;
end;
$$;
drop trigger clear_committee_responsible on public.people;
create trigger clear_committee_responsible
  before insert or update of role, committee_responsible, committee_position on public.people
  for each row execute function public.clear_committee_responsible();

/**
 * * Cada persona muestra u oculta su celular en el directorio. No puede editar su fila de people (como en
 * * update_own_phone()), así que lo hace esta función.
 */
create function public.set_own_directory_phone(p_visible boolean) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  actor uuid := public.current_person_id();
begin
  if actor is null then
    raise exception 'Inicia sesión para cambiar tu celular en el directorio.' using errcode = '42501';
  end if;
  update public.people set directory_phone = coalesce(p_visible, false) where id = actor and active;
end;
$$;
revoke execute on function public.set_own_directory_phone from public, anon;
grant execute on function public.set_own_directory_phone to authenticated;

/**
 * * Integrantes del comité para el directorio que ve todo el condominio: nombre corto, cargo, viviendas y el
 * * celular solo si la persona lo permitió. Los vecinos no leen people, por eso una función.
 * ! Sin los bloqueados: valen como vecinos y no representan al comité.
 */
create function public.committee_directory()
returns table (person_id uuid, name text, committee_position text, unit_label text, phone text)
language sql stable security definer
set search_path = ''
as $$
  select
    p.id,
    public.short_name(p.full_name),
    p.committee_position,
    (
      select string_agg(u.label, ', ' order by u.label)
      from public.unit_members m
      join public.units u on u.id = m.unit_id
      where m.person_id = p.id
    ),
    case when p.directory_phone then p.phone end
  from public.people p
  where p.community_id = public.current_community_id()
    and p.role = 'committee'
    and p.active
    and not exists (select 1 from public.blocked_people b where b.person_id = p.id)
  order by p.full_name;
$$;
revoke execute on function public.committee_directory from public, anon;
grant execute on function public.committee_directory to authenticated;

-- * Los contactos escritos a mano del grupo del comité se van: ahora salen de Vecinos. El correo del grupo queda.
delete from public.directory_contacts c
using public.directory_groups g
where c.group_id = g.id and g.key = 'committee';

/** ! Nadie vuelve a escribir integrantes a mano en el grupo del comité (ni la app ni el SQL del directorio). */
create function public.reject_committee_contacts()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (select 1 from public.directory_groups g where g.id = new.group_id and g.key = 'committee') then
    raise exception 'Los integrantes del comité salen de Vecinos: asígnales el perfil Comité.' using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger reject_committee_contacts
  before insert or update of group_id on public.directory_contacts
  for each row execute function public.reject_committee_contacts();
