/**
 * * Mantención de vecinos desde la app (administración y super administrador).
 *
 * ! Antes, la política "administración gestiona personas" dejaba que administración se diera a sí
 * ! misma (o a cualquiera) el perfil de super administrador, o diera de baja a quien mantiene la app.
 * ! Este trigger lo impide en la base, aunque alguien salte la app.
 */
create function public.guard_people_changes() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  actor uuid;
  staff constant public.app_role[] := '{concierge,admin,superadmin}';
begin
  -- * Si cambia el correo, la cuenta del correo anterior deja de entrar: el nuevo crea la suya al ingresar.
  if tg_op = 'UPDATE' and new.email is distinct from old.email then
    new.auth_user_id := null;
  end if;

  -- * Sin sesión (SQL Editor, seed, migraciones, vínculo de la cuenta al crearla): sin restricciones.
  if (select auth.uid()) is null then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  actor := public.current_person_id();

  -- * Cuentas de personal: solo las toca el super administrador (crear, editar, dar de baja o borrar).
  if not public.has_any_role('{superadmin}')
    and ((tg_op <> 'INSERT' and old.role = any (staff)) or (tg_op <> 'DELETE' and new.role = any (staff)))
  then
    raise exception 'Solo el super administrador maneja cuentas de personal.' using errcode = '42501';
  end if;

  if tg_op = 'UPDATE' and old.id = actor and (new.role <> old.role or not new.active) then
    raise exception 'No puedes cambiar tu propio perfil ni darte de baja.' using errcode = '42501';
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

revoke execute on function public.guard_people_changes from public, anon, authenticated;

create trigger guard_people_changes before insert or update or delete on public.people
  for each row execute function public.guard_people_changes();

/**
 * * Mudanza dentro del condominio (ej: de la Casa 77 a la 14): mueve a la persona y las patentes
 * * elegidas en un solo paso, conservando su cuenta e historial. Con p_relation cambia además su
 * * relación con la vivienda (ej: era arrendatario y ahora es propietario).
 * * Security invoker: deciden las políticas de unit_members y vehicles (administración).
 */
create function public.move_person(
  p_person_id uuid,
  p_from_unit uuid,
  p_to_unit uuid,
  p_vehicle_ids uuid[] default '{}',
  p_relation public.unit_relation default null
) returns void
language plpgsql security invoker
set search_path = ''
as $$
begin
  if p_from_unit = p_to_unit then
    raise exception 'Elige una vivienda distinta.' using errcode = '22023';
  end if;

  update public.unit_members
  set unit_id = p_to_unit, relation = coalesce(p_relation, relation)
  where person_id = p_person_id and unit_id = p_from_unit;
  if not found then
    raise exception 'La persona no está en esa vivienda o no tienes permiso.' using errcode = '42501';
  end if;

  update public.vehicles set unit_id = p_to_unit
  where id = any (p_vehicle_ids) and unit_id = p_from_unit;
end;
$$;

revoke execute on function public.move_person from public, anon;
grant execute on function public.move_person to authenticated;
