/**
 * ! Corrección de seguridad: en una política `for all`, un INSERT solo evalúa `with check`, y en
 * ! estas tablas solo revisaba el condominio. Un vecino con sesión podía crear viviendas, personas
 * ! (habilitar correos), vínculos o estacionamientos, o patentes de otra vivienda. Ahora `with check`
 * ! exige lo mismo que `using`.
 */

drop policy "administración gestiona viviendas" on public.units;
create policy "administración gestiona viviendas" on public.units
  for all to authenticated
  using (community_id = (select public.current_community_id()) and (select public.has_any_role('{admin,superadmin}')))
  with check (community_id = (select public.current_community_id()) and (select public.has_any_role('{admin,superadmin}')));

drop policy "administración gestiona personas" on public.people;
create policy "administración gestiona personas" on public.people
  for all to authenticated
  using (community_id = (select public.current_community_id()) and (select public.has_any_role('{admin,superadmin}')))
  with check (community_id = (select public.current_community_id()) and (select public.has_any_role('{admin,superadmin}')));

drop policy "administración gestiona vínculos" on public.unit_members;
create policy "administración gestiona vínculos" on public.unit_members
  for all to authenticated
  using (community_id = (select public.current_community_id()) and (select public.has_any_role('{admin,superadmin}')))
  with check (community_id = (select public.current_community_id()) and (select public.has_any_role('{admin,superadmin}')));

drop policy "administración gestiona estacionamientos" on public.parking_spots;
create policy "administración gestiona estacionamientos" on public.parking_spots
  for all to authenticated
  using (community_id = (select public.current_community_id()) and (select public.has_any_role('{admin,superadmin}')))
  with check (community_id = (select public.current_community_id()) and (select public.has_any_role('{admin,superadmin}')));

drop policy "la vivienda gestiona sus vehículos" on public.vehicles;
create policy "la vivienda gestiona sus vehículos" on public.vehicles
  for all to authenticated
  using (
    (select public.is_unit_member(unit_id))
    or (community_id = (select public.current_community_id()) and (select public.has_any_role('{admin,superadmin}')))
  )
  with check (
    community_id = (select public.current_community_id())
    and (
      (select public.is_unit_member(unit_id))
      or (select public.has_any_role('{admin,superadmin}'))
    )
  );
