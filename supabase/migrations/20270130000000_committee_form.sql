-- * La forma del cargo del comité ("Presidente" o "Presidenta") la elige cada integrante en Mi Perfil, no la
-- * administración: la app no adivina por el nombre ni guarda el sexo de nadie. La administración elige solo el cargo
-- * y, mientras la persona no elija, el directorio muestra el nombre neutro ("Presidente/a").

alter table public.people
  add column committee_form text check (committee_form in ('male', 'female'));
comment on column public.people.committee_form is
  'Cómo aparece su cargo del comité: male o female; sin valor, el nombre neutro. Lo elige la propia persona.';

-- * Lo que ya eligió la administración se conserva: ":f" pasa a la forma femenina y el resto a la masculina.
update public.people
set committee_form = case when committee_position like '%:f' then 'female' else 'male' end,
    committee_position = regexp_replace(committee_position, ':f$', '')
where committee_position is not null;

-- * Desde ahora el cargo es solo el id de la config.
alter table public.people drop constraint people_committee_position_check;
alter table public.people
  add constraint people_committee_position_check check (committee_position ~ '^[a-z][a-z0-9-]{0,39}$');
comment on column public.people.committee_position is
  'Cargo en el comité (id de la config del condominio). Lo elige la administración.';

-- * Quien deja el comité pierde su cargo y su forma: si vuelve, se eligen de nuevo.
create or replace function public.clear_committee_responsible()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.role <> 'committee' then
    new.committee_responsible := false;
    new.committee_position := null;
    new.committee_form := null;
  end if;
  return new;
end;
$$;
drop trigger clear_committee_responsible on public.people;
create trigger clear_committee_responsible
  before insert or update of role, committee_responsible, committee_position, committee_form on public.people
  for each row execute function public.clear_committee_responsible();

/**
 * * Cada integrante del comité elige cómo aparece su cargo. No puede editar su fila de people (como en
 * * set_own_directory_phone()), así que lo hace esta función. Vacío vuelve al nombre neutro.
 */
create function public.set_own_committee_form(p_form text) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  actor uuid := public.current_person_id();
  form text := nullif(trim(coalesce(p_form, '')), '');
begin
  if actor is null then
    raise exception 'Inicia sesión para elegir cómo apareces en el directorio.' using errcode = '42501';
  end if;
  if form is not null and form not in ('male', 'female') then
    raise exception 'Elige una de las opciones.' using errcode = '22023';
  end if;
  update public.people set committee_form = form where id = actor and active and role = 'committee';
  if not found then
    raise exception 'Solo los integrantes del comité salen en el directorio.' using errcode = '42501';
  end if;
end;
$$;
revoke execute on function public.set_own_committee_form from public, anon;
grant execute on function public.set_own_committee_form to authenticated;

-- * El directorio entrega también la forma, para mostrar "Presidenta" en vez de "Presidente/a".
drop function public.committee_directory();
create function public.committee_directory()
returns table (person_id uuid, name text, committee_position text, committee_form text, unit_label text, phone text)
language sql stable security definer
set search_path = ''
as $$
  select
    p.id,
    public.short_name(p.full_name),
    p.committee_position,
    p.committee_form,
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
