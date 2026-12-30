/**
 * * En una mudanza dentro del condominio, las mascotas elegidas se van con la persona. Antes quedaban en la vivienda
 * * anterior: quien llegaba ahí las veía como suyas, y al registrarlas de nuevo perdían sus avisos anteriores.
 */
-- * La vivienda de una mascota no se edita desde la API (sin grant sobre unit_id): solo cambia por aquí.
create function public.move_pets(p_pet_ids uuid[], p_from_unit uuid, p_to_unit uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not public.has_any_role('{admin,superadmin}') then
    raise exception 'Solo la administración cambia una mascota de vivienda.' using errcode = '42501';
  end if;
  -- * Solo las que siguen en el censo; sus fotos y sus avisos van con ellas, porque cuelgan de la mascota.
  update public.pets set unit_id = p_to_unit
  where id = any (p_pet_ids) and unit_id = p_from_unit and active
    and community_id = public.current_community_id();
end;
$$;
revoke execute on function public.move_pets from public, anon;
grant execute on function public.move_pets to authenticated;

drop function public.move_person(uuid, uuid, uuid, uuid[], public.unit_relation, uuid[]);

create function public.move_person(
  p_person_id uuid,
  p_from_unit uuid,
  p_to_unit uuid,
  p_vehicle_ids uuid[] default '{}',
  p_relation public.unit_relation default null,
  p_frequent_visitor_ids uuid[] default '{}',
  p_pet_ids uuid[] default '{}'
) returns void
language plpgsql security invoker
set search_path = ''
as $$
declare
  v_moving integer;
begin
  if p_from_unit = p_to_unit then
    raise exception 'Elige una vivienda distinta.' using errcode = '22023';
  end if;

  update public.frequent_visitors set unit_id = p_to_unit
  where id = any (p_frequent_visitor_ids)
    and unit_id = p_from_unit
    and requested_by = p_person_id
    and status in ('pending', 'approved');
  get diagnostics v_moving = row_count;
  if v_moving > 0 then
    -- * Ya están en la vivienda nueva: el límite se revisa contando también las que llegan.
    perform public.check_frequent_visitor_limit(p_to_unit, 0);
  end if;

  update public.unit_members
  set unit_id = p_to_unit, relation = coalesce(p_relation, relation)
  where person_id = p_person_id and unit_id = p_from_unit;
  if not found then
    raise exception 'La persona no está en esa vivienda o no tienes permiso.' using errcode = '42501';
  end if;

  update public.vehicles set unit_id = p_to_unit
  where id = any (p_vehicle_ids) and unit_id = p_from_unit;

  if cardinality(p_pet_ids) > 0 then
    perform public.move_pets(p_pet_ids, p_from_unit, p_to_unit);
  end if;
end;
$$;

revoke execute on function public.move_person from public, anon;
grant execute on function public.move_person to authenticated;
