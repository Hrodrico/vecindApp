/**
 * * El comité agrega y quita patentes de cualquier vivienda, si la administración enciende "El comité
 * * edita patentes" (committeeVehicles, parte apagada). Ve solo la vivienda, el nombre corto de quienes
 * * viven ahí y sus patentes: nunca RUT, correo ni teléfono (people sigue sin leerse directamente).
 */

-- * Lo que da permisos al comité lo enciende la administración (ver también communityCommitteeEdits).
-- ! La lista de claves que parten apagadas vive también en optInFeatures (src/lib/features.ts).
create or replace function public.set_toggle_enabled(p_key text, p_enabled boolean) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if p_key = any ('{communityCommitteeEdits,committeeVehicles}'::text[]) then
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

-- * El comité con "El comité edita patentes" encendido. No depende de ningún módulo.
create function public.committee_edits_vehicles() returns boolean
language sql stable security definer
set search_path = ''
as $$
  select public.has_any_role('{committee}')
    and exists (
      select 1 from public.community_settings s
      where s.community_id = public.current_community_id()
        and 'committeeVehicles' = any (s.enabled_toggles)
    );
$$;

revoke execute on function public.committee_edits_vehicles from public, anon;
grant execute on function public.committee_edits_vehicles to authenticated;

-- ! with check repite la condición: en `for all`, un insert solo evalúa with check.
create policy "el comité habilitado mantiene las patentes" on public.vehicles
  for all to authenticated
  using (community_id = (select public.current_community_id()) and (select public.committee_edits_vehicles()))
  with check (community_id = (select public.current_community_id()) and (select public.committee_edits_vehicles()));

/**
 * * Nombre corto (primer nombre y primer apellido), como shortName() en src/lib/wall.ts: con 3 palabras,
 * * la segunda; con 4 o más, la penúltima (ej: "Ana María Pérez Soto" → "Ana Pérez").
 */
create function public.short_name(p_full_name text) returns text
language sql immutable
set search_path = ''
as $$
  select case
    when array_length(w, 1) <= 2 then array_to_string(w, ' ')
    when array_length(w, 1) = 3 then w[1] || ' ' || w[2]
    else w[1] || ' ' || w[array_length(w, 1) - 1]
  end
  from (select regexp_split_to_array(btrim(p_full_name), '\s+') as w) as words;
$$;

-- * Quiénes viven en cada vivienda, solo con su nombre corto: para que el comité sepa de quién es cada patente.
create function public.unit_short_names()
returns table (unit_id uuid, short_name text)
language sql stable security definer
set search_path = ''
as $$
  select m.unit_id, public.short_name(p.full_name)
  from public.unit_members m
  join public.people p on p.id = m.person_id and p.active
  where m.community_id = public.current_community_id()
    and (public.committee_edits_vehicles() or public.has_any_role('{admin,superadmin}'))
  order by m.unit_id, p.full_name;
$$;

revoke execute on function public.unit_short_names from public, anon;
grant execute on function public.unit_short_names to authenticated;
