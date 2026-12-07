/**
 * * Mi Perfil: cada persona cambia su celular (cambia seguido por robo o extravío) y el propietario, su
 * * cónyuge o el arrendatario mantienen las patentes de su vivienda. El resto de los datos lo sigue
 * * cambiando la administración. Cada cambio queda en la auditoría (los triggers de people y vehicles).
 */

-- * Celular propio. La persona no tiene permiso para editar su fila (solo la administración): esta
-- * función cambia solo el teléfono de quien la llama. Formato de la app: "9 1234 5678" (normalizePhone).
create function public.update_own_phone(p_phone text) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  actor uuid := public.current_person_id();
begin
  if actor is null then
    raise exception 'Inicia sesión para cambiar tu celular.' using errcode = '42501';
  end if;
  if p_phone is null or p_phone !~ '^\d \d{4} \d{4}$' then
    raise exception 'Escribe un celular de 9 dígitos (ej: 9 1234 5678).' using errcode = '22023';
  end if;
  update public.people set phone = p_phone where id = actor and active;
end;
$$;

revoke execute on function public.update_own_phone from public, anon;
grant execute on function public.update_own_phone to authenticated;

-- ! Antes, cualquier integrante de la vivienda mantenía sus patentes; una patente abre el acceso al
-- ! condominio, así que ahora solo el propietario, su cónyuge o el arrendatario (como las visitas
-- ! frecuentes). El resto de la vivienda las sigue viendo.
drop policy "la vivienda gestiona sus vehículos" on public.vehicles;
create policy "la vivienda gestiona sus vehículos" on public.vehicles
  for all to authenticated
  using (
    (select public.is_unit_holder(unit_id))
    or (community_id = (select public.current_community_id()) and (select public.has_any_role('{admin,superadmin}')))
  )
  with check (
    community_id = (select public.current_community_id())
    and (
      (select public.is_unit_holder(unit_id))
      or (select public.has_any_role('{admin,superadmin}'))
    )
  );
