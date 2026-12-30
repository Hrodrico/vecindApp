/**
 * * En una mudanza dentro del condominio se traslada todo lo vigente, sin elegirlo uno por uno. Antes las mascotas
 * * quedaban en la vivienda anterior: quien llegaba ahí las veía como suyas, y al registrarlas de nuevo perdían sus
 * * avisos. Si algo ya no corresponde, el titular o la administración lo da de baja después.
 * *
 * * - Lo de la persona va siempre con ella: sus visitas frecuentes, reservas futuras, visitas autorizadas y encomiendas.
 * * - Lo de la casa (vehículos, mascotas, encomiendas a nombre de otro y lo que pidió alguien que ya no vive ahí) va con
 * *   el titular que se muda. Debe coincidir con movesHousehold() en src/lib/residents.ts.
 * * - Se quedan el historial, las solicitudes de mantención y los permisos por obra: son de esa vivienda.
 */
create function public.move_belongings(p_person_id uuid, p_from_unit uuid, p_to_unit uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_community text := public.current_community_id();
  v_relation public.unit_relation;
  v_household boolean;
  -- * Quienes siguen en la vivienda: lo que pidieron ellos no se toca.
  v_staying uuid[];
  v_moving integer;
begin
  if not public.has_any_role('{admin,superadmin}') then
    raise exception 'Solo la administración cambia a una persona de vivienda.' using errcode = '42501';
  end if;
  select relation into v_relation from public.unit_members
  where person_id = p_person_id and unit_id = p_from_unit and community_id = v_community;
  if not found then
    raise exception 'La persona no está en esa vivienda o no tienes permiso.' using errcode = '42501';
  end if;
  select coalesce(array_agg(m.person_id), '{}') into v_staying
  from public.unit_members m join public.people p on p.id = m.person_id and p.active
  where m.unit_id = p_from_unit and m.person_id <> p_person_id;
  -- ! El dueño de una casa arrendada no se lleva lo del arrendatario que sigue ahí.
  v_household := v_relation = 'tenant' or (
    v_relation in ('owner', 'owner_spouse')
    and not exists (
      select 1 from public.unit_members m
      where m.unit_id = p_from_unit and m.relation = 'tenant' and m.person_id = any (v_staying)
    )
  );

  -- * Sin un nuevo visto bueno: la mudanza la hace la misma administración que las aprueba. Una que la vivienda nueva
  -- * ya tiene no se traslada: se da de baja con la salida (trigger de unit_members).
  update public.frequent_visitors f set unit_id = p_to_unit
  where f.unit_id = p_from_unit and f.community_id = v_community and f.status in ('pending', 'approved')
    and (f.requested_by = p_person_id
      or (v_household and (f.requested_by is null or not f.requested_by = any (v_staying))))
    and not exists (
      select 1 from public.frequent_visitors o
      where o.unit_id = p_to_unit and o.status in ('pending', 'approved')
        and (o.rut = f.rut or o.foreign_id = f.foreign_id)
    );
  get diagnostics v_moving = row_count;
  if v_moving > 0 then
    -- * Ya están en la vivienda nueva: el límite se revisa contando también las que llegan.
    perform public.check_frequent_visitor_limit(p_to_unit, 0);
  end if;

  -- * Las que aún no empiezan; una en curso termina donde partió. Las de un permiso por obra se cierran con él.
  update public.parking_reservations r set unit_id = p_to_unit
  where r.unit_id = p_from_unit and r.community_id = v_community
    and r.starts_at > now() and r.cancelled_at is null and r.permit_id is null
    and (r.person_id = p_person_id
      or (v_household and (r.person_id is null or not r.person_id = any (v_staying))));

  update public.visitor_passes v set unit_id = p_to_unit
  where v.unit_id = p_from_unit and v.community_id = v_community
    and v.authorized_by = p_person_id and v.used_at is null and v.cancelled_at is null
    and not exists (
      select 1 from public.visitor_passes o
      where o.unit_id = p_to_unit and o.visit_on = v.visit_on and o.used_at is null and o.cancelled_at is null
        and (o.rut = v.rut or o.foreign_id = v.foreign_id)
    );

  update public.parcels set unit_id = p_to_unit
  where unit_id = p_from_unit and community_id = v_community and status = 'pending'
    and (recipient_id = p_person_id or (v_household and for_holders));
  update public.expected_parcels set unit_id = p_to_unit
  where unit_id = p_from_unit and community_id = v_community and person_id = p_person_id;

  if v_household then
    update public.vehicles set unit_id = p_to_unit where unit_id = p_from_unit and community_id = v_community;
    -- * Sus fotos y sus avisos van con ellas, porque cuelgan de la mascota.
    update public.pets set unit_id = p_to_unit
    where unit_id = p_from_unit and community_id = v_community and active;
  end if;
end;
$$;
revoke execute on function public.move_belongings from public, anon;
grant execute on function public.move_belongings to authenticated;

drop function public.move_person(uuid, uuid, uuid, uuid[], public.unit_relation, uuid[]);

create function public.move_person(
  p_person_id uuid,
  p_from_unit uuid,
  p_to_unit uuid,
  p_relation public.unit_relation default null
) returns void
language plpgsql security invoker
set search_path = ''
as $$
begin
  if p_from_unit = p_to_unit then
    raise exception 'Elige una vivienda distinta.' using errcode = '22023';
  end if;

  -- ! Antes de cambiar a la persona: al salir, el trigger da de baja lo que siga en la vivienda anterior.
  perform public.move_belongings(p_person_id, p_from_unit, p_to_unit);

  update public.unit_members
  set unit_id = p_to_unit, relation = coalesce(p_relation, relation)
  where person_id = p_person_id and unit_id = p_from_unit;
  if not found then
    raise exception 'La persona no está en esa vivienda o no tienes permiso.' using errcode = '42501';
  end if;
end;
$$;

revoke execute on function public.move_person from public, anon;
grant execute on function public.move_person to authenticated;

/**
 * * Alguien se fue del condominio: además de darlo de baja, con `p_household` salen los vehículos y las mascotas de la
 * * casa. Antes quedaban ahí (a veces meses, con la casa vacía) y quien llegaba los veía como suyos. Todo o nada.
 * * Cuándo corresponde lo decide householdDeparture() en src/lib/residents.ts. Con security invoker, el RLS solo deja a
 * * la administración.
 */
create function public.retire_person(p_person_id uuid, p_unit_id uuid, p_household boolean default false) returns void
language plpgsql security invoker
set search_path = ''
as $$
declare
  v_relation public.unit_relation;
begin
  select relation into v_relation from public.unit_members where person_id = p_person_id and unit_id = p_unit_id;
  if not found then
    raise exception 'La persona no está en esa vivienda o no tienes permiso.' using errcode = '42501';
  end if;
  if p_household then
    -- ! El dueño de una casa arrendada no se lleva lo del arrendatario que sigue ahí.
    if v_relation <> 'tenant' and exists (
      select 1 from public.unit_members m join public.people p on p.id = m.person_id and p.active
      where m.unit_id = p_unit_id and m.relation = 'tenant' and m.person_id <> p_person_id
    ) then
      raise exception 'Los vehículos y las mascotas son del arrendatario, que sigue en la casa.' using errcode = '22023';
    end if;
    delete from public.vehicles where unit_id = p_unit_id;
    update public.pets set active = false where unit_id = p_unit_id and active;
  end if;
  update public.people set active = false where id = p_person_id;
  if not found then
    raise exception 'No tienes permiso para dar de baja a esa persona.' using errcode = '42501';
  end if;
end;
$$;
revoke execute on function public.retire_person from public, anon;
grant execute on function public.retire_person to authenticated;
