/**
 * * Directorio editable desde la app (Administración → Directorio).
 * * - La administración y el super administrador lo mantienen completo (antes también el comité).
 * * - Con la sección "El comité edita el directorio" (communityCommitteeEdits), que solo encienden la
 * *   administración y el super administrador, el comité cambia lo trivial: teléfonos, cargo y vivienda
 * *   de los contactos, el orden de los contactos y el texto de la información útil. Nunca la cuenta
 * *   bancaria, correos, enlaces ni quién está en cada grupo.
 * * - El correo del comité (copia de las solicitudes) vive ahora en el grupo del comité del directorio,
 * *   un solo lugar; community_settings.committee_email desaparece.
 */

-- * Clave estable de cada grupo (ej: 'committee'): el id es aleatorio y se regenera con db:directory.
alter table public.directory_groups
  add column key text check (key ~ '^[a-z0-9-]{1,40}$'),
  add constraint directory_groups_key_unique unique (community_id, key);

-- * Los grupos ya cargados no tienen clave: el del comité se reconoce por su título.
update public.directory_groups g
set key = 'committee'
where g.id in (
  select distinct on (community_id) id
  from public.directory_groups
  where title ilike 'comit%'
  order by community_id, sort_order, id
)
and not exists (
  select 1 from public.directory_groups o where o.community_id = g.community_id and o.key = 'committee'
);

-- * El correo guardado en Administración pasa al grupo del comité (si el grupo aún no tenía uno).
insert into public.directory_groups (community_id, key, title, email, sort_order)
select s.community_id, 'committee', 'Comité', s.committee_email::text, 0
from public.community_settings s
where s.committee_email is not null
  and not exists (
    select 1 from public.directory_groups g where g.community_id = s.community_id and g.key = 'committee'
  );

update public.directory_groups g
set email = s.committee_email::text
from public.community_settings s
where g.community_id = s.community_id
  and g.key = 'committee'
  and s.committee_email is not null
  and nullif(btrim(g.email), '') is null;

drop function public.set_committee_email(text);
alter table public.community_settings drop column committee_email;

/**
 * * Correo del comité: lo cambian el comité (decide si recibe la copia), la administración y el super
 * * administrador, siempre (no depende de communityCommitteeEdits). Si no hay grupo del comité, lo crea.
 */
create function public.set_committee_email(p_email text) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_email text := nullif(btrim(p_email), '');
  v_community text := public.current_community_id();
begin
  if not public.has_any_role('{committee,admin,superadmin}') then
    raise exception 'Sin permiso para cambiar el correo del comité.' using errcode = '42501';
  end if;
  if v_email is not null and (v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(v_email) > 120) then
    raise exception 'El correo no es válido.' using errcode = '22023';
  end if;
  update public.directory_groups set email = v_email where community_id = v_community and key = 'committee';
  if not found and v_email is not null then
    insert into public.directory_groups (community_id, key, title, email, sort_order)
    values (v_community, 'committee', 'Comité', v_email, 0);
  end if;
end;
$$;

revoke execute on function public.set_committee_email from public, anon;
grant execute on function public.set_committee_email to authenticated;

-- * Solo la administración y el super administrador escriben directo en el directorio.
do $$
declare
  t text;
begin
  foreach t in array array['directory_groups', 'directory_contacts', 'directory_bank_accounts', 'directory_links', 'directory_notes'] loop
    execute format('drop policy "comité y administración mantienen el directorio" on public.%I', t);
    -- ! with check repite el perfil: en `for all`, un insert solo evalúa with check.
    execute format(
      'create policy "administración mantiene el directorio" on public.%I
         for all to authenticated
         using (community_id = (select public.current_community_id()) and (select public.has_any_role(''{admin,superadmin}'')))
         with check (community_id = (select public.current_community_id()) and (select public.has_any_role(''{admin,superadmin}'')))',
      t
    );
  end loop;
end;
$$;

/**
 * * Secciones que parten apagadas y se encienden a propósito (ej: dar más permisos al comité). Las demás
 * * parten encendidas y se apagan con disabled_toggles.
 * ! La lista de estas claves vive también en optInFeatures (src/lib/features.ts): mantenerlas iguales.
 */
alter table public.community_settings add column enabled_toggles text[] not null default '{}';

create or replace function public.set_toggle_enabled(p_key text, p_enabled boolean) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if p_key = any ('{communityCommitteeEdits}'::text[]) then
    -- * Dar permisos al comité lo decide la administración, no el propio comité.
    if not public.has_any_role('{admin,superadmin}') then
      raise exception 'Solo la administración enciende o apaga esta opción.' using errcode = '42501';
    end if;
    update public.community_settings
    set enabled_toggles = case
      when not p_enabled then array_remove(enabled_toggles, p_key)
      when p_key = any (enabled_toggles) then enabled_toggles
      else array_append(enabled_toggles, p_key)
    end
    where community_id = public.current_community_id();
    return;
  end if;

  if not public.has_any_role('{committee,admin,superadmin}') then
    raise exception 'Sin permiso para encender o apagar módulos.' using errcode = '42501';
  end if;
  update public.community_settings
  set disabled_toggles = case
    when p_enabled then array_remove(disabled_toggles, p_key)
    when p_key = any (disabled_toggles) then disabled_toggles
    else array_append(disabled_toggles, p_key)
  end
  where community_id = public.current_community_id();
end;
$$;

-- * Puede hacer los cambios simples del directorio: la administración siempre; el comité si se lo habilitaron.
create function public.can_edit_directory_basics() returns boolean
language sql stable security definer
set search_path = ''
as $$
  select public.has_any_role('{admin,superadmin}')
    or (
      public.has_any_role('{committee}')
      and exists (
        select 1 from public.community_settings s
        where s.community_id = public.current_community_id()
          and 'communityCommitteeEdits' = any (s.enabled_toggles)
          and not ('community' = any (s.disabled_toggles))
      )
    );
$$;

revoke execute on function public.can_edit_directory_basics from public, anon;
grant execute on function public.can_edit_directory_basics to authenticated;

-- * Cargo, vivienda y teléfono de un contacto (no su nombre ni su correo).
create function public.update_directory_contact_basics(p_id uuid, p_role_title text, p_unit_label text, p_phone text)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not public.can_edit_directory_basics() then
    raise exception 'Sin permiso para editar el directorio.' using errcode = '42501';
  end if;
  update public.directory_contacts
  set role_title = nullif(btrim(p_role_title), ''),
      unit_label = nullif(btrim(p_unit_label), ''),
      phone = nullif(btrim(p_phone), '')
  where id = p_id and community_id = public.current_community_id();
  if not found then
    raise exception 'El contacto no existe.' using errcode = 'P0002';
  end if;
end;
$$;

-- * Teléfono de un grupo (ej: conserjería).
create function public.update_directory_group_phone(p_id uuid, p_phone text) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not public.can_edit_directory_basics() then
    raise exception 'Sin permiso para editar el directorio.' using errcode = '42501';
  end if;
  update public.directory_groups
  set phone = nullif(btrim(p_phone), '')
  where id = p_id and community_id = public.current_community_id();
  if not found then
    raise exception 'El grupo no existe.' using errcode = 'P0002';
  end if;
end;
$$;

-- * Texto de una información útil (no su título).
create function public.update_directory_note_text(p_id uuid, p_body text) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not public.can_edit_directory_basics() then
    raise exception 'Sin permiso para editar el directorio.' using errcode = '42501';
  end if;
  update public.directory_notes
  set body = btrim(p_body)
  where id = p_id and community_id = public.current_community_id();
  if not found then
    raise exception 'La información no existe.' using errcode = 'P0002';
  end if;
end;
$$;

/**
 * * Sube (-1) o baja (+1) un contacto dentro de su grupo. Numera el grupo de nuevo (0, 1, 2…) y luego
 * * intercambia con el vecino, así funciona aunque el orden tuviera empates.
 */
create function public.move_directory_contact(p_id uuid, p_offset integer) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_group uuid;
  v_ids uuid[];
  v_pos integer;
  v_target integer;
begin
  if not public.can_edit_directory_basics() then
    raise exception 'Sin permiso para editar el directorio.' using errcode = '42501';
  end if;
  if p_offset not in (-1, 1) then
    raise exception 'Solo se mueve de a una posición.' using errcode = '22023';
  end if;
  select group_id into v_group
  from public.directory_contacts
  where id = p_id and community_id = public.current_community_id();
  if v_group is null then
    raise exception 'El contacto no existe.' using errcode = 'P0002';
  end if;

  select array_agg(id order by sort_order, name, id) into v_ids
  from public.directory_contacts where group_id = v_group;
  v_pos := array_position(v_ids, p_id);
  v_target := v_pos + p_offset;
  if v_target < 1 or v_target > array_length(v_ids, 1) then
    return;
  end if;
  v_ids[v_pos] := v_ids[v_target];
  v_ids[v_target] := p_id;

  update public.directory_contacts c
  set sort_order = o.position - 1
  from unnest(v_ids) with ordinality as o (id, position)
  where c.id = o.id and c.sort_order is distinct from o.position - 1;
end;
$$;

revoke execute on function public.update_directory_contact_basics, public.update_directory_group_phone,
  public.update_directory_note_text, public.move_directory_contact from public, anon;
grant execute on function public.update_directory_contact_basics, public.update_directory_group_phone,
  public.update_directory_note_text, public.move_directory_contact to authenticated;
