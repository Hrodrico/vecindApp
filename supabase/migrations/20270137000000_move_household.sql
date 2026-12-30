/**
 * * Casa arrendada: el dueño sigue registrado, pero no vive ahí (dueño y arrendatario no comparten la casa). La marca se
 * * conserva aunque la casa pase meses vacía entre un arrendatario y otro. La ponen la administración o la llegada del
 * * primer arrendatario; al ponerla salen los vehículos y las mascotas del dueño, y sus visitas frecuentes y autorizadas.
 * * Solo la administración, al marcarla, da de baja también a su familia: al llegar un arrendatario no se sabe de quién es
 * * cada uno (puede haberse agregado antes a un hijo suyo).
 */
alter table public.units add column rented boolean not null default false;
comment on column public.units.rented is 'Arrendada (aunque esté vacía entre un arrendatario y otro): el dueño no vive ahí.';
update public.units u set rented = true
where exists (
  select 1 from public.unit_members m join public.people p on p.id = m.person_id and p.active
  where m.unit_id = u.id and m.relation = 'tenant'
);

-- ! Solo para las funciones de abajo: vacía la casa sin preguntar.
create function public.clear_owner_household(p_unit_id uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  delete from public.vehicles where unit_id = p_unit_id;
  update public.pets set active = false where unit_id = p_unit_id and active;
  perform public.remove_frequent_visitors_of(person_id, unit_id), public.cancel_visitor_passes_of(person_id, unit_id)
  from public.unit_members where unit_id = p_unit_id and relation <> 'tenant';
end;
$$;
revoke execute on function public.clear_owner_household from public, anon, authenticated;

create function public.set_unit_rented(p_unit_id uuid, p_rented boolean) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_rented boolean;
begin
  if not public.has_any_role('{admin,superadmin}') then
    raise exception 'Solo la administración marca una vivienda como arrendada.' using errcode = '42501';
  end if;
  select rented into v_rented from public.units
  where id = p_unit_id and community_id = public.current_community_id() for update;
  if not found then
    raise exception 'La vivienda no existe.' using errcode = '42501';
  end if;
  if v_rented = p_rented then return; end if;
  if p_rented then
    perform public.clear_owner_household(p_unit_id);
    -- * La familia del dueño también se fue: de baja (se reactiva si vuelven) o, si vive en otra casa, solo sale de esta.
    delete from public.unit_members m
    where m.unit_id = p_unit_id and m.relation = 'other'
      and exists (select 1 from public.unit_members o where o.person_id = m.person_id and o.unit_id <> p_unit_id);
    update public.people p set active = false
    from public.unit_members m
    where m.person_id = p.id and m.unit_id = p_unit_id and m.relation = 'other' and p.active
      and p.id is distinct from public.current_person_id();
  elsif exists (
    select 1 from public.unit_members m join public.people p on p.id = m.person_id and p.active
    where m.unit_id = p_unit_id and m.relation = 'tenant'
  ) then
    raise exception 'En la casa vive un arrendatario.' using errcode = '22023';
  end if;
  update public.units set rented = p_rented where id = p_unit_id;
end;
$$;
revoke execute on function public.set_unit_rented from public, anon;
grant execute on function public.set_unit_rented to authenticated;

create function public.on_tenant_arrived() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.units where id = new.unit_id and rented) then return null; end if;
  -- * Corregir la relación de alguien que ya vivía ahí, o la carga inicial (sin sesión), solo pone la marca.
  if tg_op = 'INSERT' and (select auth.uid()) is not null then
    perform public.clear_owner_household(new.unit_id);
  end if;
  update public.units set rented = true where id = new.unit_id;
  return null;
end;
$$;
revoke execute on function public.on_tenant_arrived from public, anon, authenticated;
create trigger unit_members_tenant_arrived after insert or update on public.unit_members
  for each row when (new.relation = 'tenant') execute function public.on_tenant_arrived();

/**
 * * En una mudanza dentro del condominio se traslada todo lo vigente. Antes las mascotas quedaban en la vivienda
 * * anterior: quien llegaba ahí las veía como suyas, y al registrarlas de nuevo perdían sus avisos.
 * *
 * * - Lo de la persona va siempre con ella: sus visitas frecuentes, reservas futuras, visitas autorizadas y encomiendas.
 * * - Los vehículos y las mascotas son de la casa: se van los indicados. La app los manda todos, salvo que alguien se
 * *   quede y se elija (ej: una separación). Ver householdLeaving() en src/lib/residents.ts.
 * * - Con el último titular van las encomiendas a nombre de otro y lo que pidió alguien que ya no vive ahí.
 * * - Se quedan el historial, las solicitudes de mantención y los permisos por obra: son de esa vivienda.
 */
create function public.move_belongings(
  p_person_id uuid,
  p_from_unit uuid,
  p_to_unit uuid,
  p_vehicle_ids uuid[],
  p_pet_ids uuid[]
) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_community text := public.current_community_id();
  v_relation public.unit_relation;
  v_rented boolean;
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
  select rented into v_rented from public.units where id = p_from_unit;
  -- ! El dueño de una casa arrendada no vive ahí: nada de la casa es suyo.
  if v_rented and v_relation in ('owner', 'owner_spouse') and cardinality(p_vehicle_ids || p_pet_ids) > 0 then
    raise exception 'La casa está arrendada: los vehículos y las mascotas no son del dueño.' using errcode = '22023';
  end if;
  v_household := (v_relation = 'tenant' or (v_relation in ('owner', 'owner_spouse') and not v_rented))
    and not exists (
      select 1 from public.unit_members m
      where m.unit_id = p_from_unit and m.person_id = any (v_staying)
        and (m.relation = 'tenant' or (m.relation in ('owner', 'owner_spouse') and not v_rented))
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

  update public.vehicles set unit_id = p_to_unit
  where id = any (p_vehicle_ids) and unit_id = p_from_unit and community_id = v_community;
  -- * Sus fotos y sus avisos van con ellas, porque cuelgan de la mascota.
  update public.pets set unit_id = p_to_unit
  where id = any (p_pet_ids) and unit_id = p_from_unit and community_id = v_community and active;
end;
$$;
revoke execute on function public.move_belongings from public, anon;
grant execute on function public.move_belongings to authenticated;

drop function public.move_person(uuid, uuid, uuid, uuid[], public.unit_relation, uuid[]);

create function public.move_person(
  p_person_id uuid,
  p_from_unit uuid,
  p_to_unit uuid,
  p_relation public.unit_relation default null,
  p_vehicle_ids uuid[] default '{}',
  p_pet_ids uuid[] default '{}'
) returns void
language plpgsql security invoker
set search_path = ''
as $$
declare
  v_relation public.unit_relation;
begin
  if p_from_unit = p_to_unit then
    raise exception 'Elige una vivienda distinta.' using errcode = '22023';
  end if;

  select coalesce(p_relation, relation) into v_relation from public.unit_members
  where person_id = p_person_id and unit_id = p_from_unit;
  -- ! Si llega a arrendar, la casa nueva se vacía antes de que entre lo suyo.
  if v_relation = 'tenant' then
    perform public.set_unit_rented(p_to_unit, true);
  end if;
  -- ! Antes de cambiar a la persona: al salir, el trigger da de baja lo que siga en la vivienda anterior.
  perform public.move_belongings(p_person_id, p_from_unit, p_to_unit, p_vehicle_ids, p_pet_ids);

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
 * * Alguien se fue del condominio: además de darlo de baja, salen los vehículos y las mascotas indicados. Antes quedaban
 * * en la casa y quien llegaba los veía como suyos. Todo o nada. Con security invoker, el RLS solo deja a la
 * * administración.
 */
create function public.retire_person(
  p_person_id uuid,
  p_unit_id uuid,
  p_vehicle_ids uuid[] default '{}',
  p_pet_ids uuid[] default '{}'
) returns void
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
  if v_relation in ('owner', 'owner_spouse') and cardinality(p_vehicle_ids || p_pet_ids) > 0
    and exists (select 1 from public.units where id = p_unit_id and rented) then
    raise exception 'La casa está arrendada: los vehículos y las mascotas no son del dueño.' using errcode = '22023';
  end if;
  delete from public.vehicles where id = any (p_vehicle_ids) and unit_id = p_unit_id;
  update public.pets set active = false where id = any (p_pet_ids) and unit_id = p_unit_id and active;
  update public.people set active = false where id = p_person_id;
  if not found then
    raise exception 'No tienes permiso para dar de baja a esa persona.' using errcode = '42501';
  end if;
end;
$$;
revoke execute on function public.retire_person from public, anon;
grant execute on function public.retire_person to authenticated;
