/**
 * * Quien llega a una casa ve lo suyo y lo nuevo, no lo que dejó quien vivió antes (reservas, visitas con nombre y RUT,
 * * encomiendas, solicitudes, certificados). Es la misma fecha que ya usaba el dueño que vuelve: unit_members.living_since.
 * *
 * * - Casa vacía: cuenta desde que llega. Con familia viviendo ahí: desde la misma fecha que ella.
 * * - Quienes ya viven hoy no cambian: su fecha sigue nula. La carga inicial (sin sesión) tampoco la pone.
 * * - Al quedar vacía, se cancela lo que seguía vigente: nadie de la casa lo vería y contaría en los máximos de quien llegue.
 */
comment on column public.unit_members.living_since is 'Desde cuándo ve lo de la casa: cuando llegó su hogar o volvió el dueño que la arrendaba. infinity mientras la familia del dueño no vuelve; nula: todo.';

create function public.household_since(p_unit_id uuid, p_person_id uuid, p_relation public.unit_relation)
returns timestamptz
language sql stable security definer
set search_path = ''
as $$
  -- * Un arrendatario no es del hogar del dueño ni de su familia: solo cuenta otro arrendatario.
  with living as (
    select coalesce(m.living_since, '-infinity') as since, m.relation <> 'other' as holder
    from public.unit_members m
    join public.people p on p.id = m.person_id and p.active
    where m.unit_id = p_unit_id and m.person_id <> p_person_id
      and public.lives_in_unit(m.relation, m.unit_id)
      and (p_relation <> 'tenant' or m.relation = 'tenant')
      and m.living_since is distinct from 'infinity'
  )
  select nullif(
    coalesce((select min(since) from living where holder), (select min(since) from living), now()),
    '-infinity'
  );
$$;
revoke execute on function public.household_since from public, anon, authenticated;

-- * Cuándo llegó el último hogar a cada casa. No se deduce de unit_members: ese hogar pudo mudarse o borrarse.
-- ! Interna: sin políticas ni permisos, porque diría cuándo cambia de gente una casa.
create table public.unit_arrivals (
  unit_id uuid primary key references public.units (id) on delete cascade,
  arrived_at timestamptz not null default now()
);
alter table public.unit_arrivals enable row level security;
revoke all on public.unit_arrivals from public, anon, authenticated;
-- * Lo ocurrido antes de esta migración: a quien agregó la administración (no la carga inicial, que no tiene autor) y los
-- * dueños que ya volvieron. De una mudanza o un vínculo borrado antes no queda fecha en unit_members.
insert into public.unit_arrivals (unit_id, arrived_at)
  select unit_id, max(greatest(case when created_by is not null then created_at end, nullif(living_since, 'infinity')))
  from public.unit_members
  where created_by is not null or (living_since is not null and living_since <> 'infinity')
  group by unit_id;

-- ! Un solo lugar para todos los caminos: agregar, mudar, reactivar o el dueño que vuelve. Una fecha igual a la de ahora,
-- ! y no la de su familia, es un hogar que llega.
create function public.track_unit_arrival() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.unit_arrivals (unit_id) values (new.unit_id)
  on conflict (unit_id) do update set arrived_at = excluded.arrived_at;
  return null;
end;
$$;
revoke execute on function public.track_unit_arrival from public, anon, authenticated;
create trigger unit_members_track_arrival after insert or update on public.unit_members
  for each row when (new.living_since = now()) execute function public.track_unit_arrival();

-- * Al llegar o al mudarse. Reemplaza a reset_living_since(), que en una mudanza la dejaba nula.
create function public.set_living_since() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  new.living_since := case
    when (select auth.uid()) is null then null
    else public.household_since(new.unit_id, new.person_id, new.relation)
  end;
  return new;
end;
$$;
revoke execute on function public.set_living_since from public, anon, authenticated;
drop trigger unit_members_reset_living_since on public.unit_members;
drop function public.reset_living_since();
create trigger unit_members_arrived before insert on public.unit_members
  for each row execute function public.set_living_since();
create trigger unit_members_moved before update on public.unit_members
  for each row when (new.unit_id is distinct from old.unit_id) execute function public.set_living_since();

-- ! Solo al cambiar la casa o la relación: poner la fecha a un arrendatario no marca la casa como arrendada.
drop trigger unit_members_tenant_arrived on public.unit_members;
create trigger unit_members_tenant_arrived after insert or update of unit_id, relation on public.unit_members
  for each row when (new.relation = 'tenant') execute function public.on_tenant_arrived();

-- * Alguien que se reactiva y, mientras no estaba, llegó otro hogar: no ve lo de en medio con su fecha antigua.
create function public.on_person_reactivated() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then return null; end if;
  update public.unit_members m set living_since = public.household_since(m.unit_id, m.person_id, m.relation)
  where m.person_id = new.id
    and m.living_since is distinct from 'infinity'
    and exists (
      select 1 from public.unit_arrivals a where a.unit_id = m.unit_id and a.arrived_at > old.deactivated_at
    );
  return null;
end;
$$;
revoke execute on function public.on_person_reactivated from public, anon, authenticated;
create trigger people_reactivated after update of active on public.people
  for each row when (new.active and not old.active) execute function public.on_person_reactivated();

-- * Lo que se traslada en una mudanza es más antiguo que la llegada a la casa nueva: cuenta desde que se trasladó.
create function public.set_moved_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.moved_at := now();
  return new;
end;
$$;
revoke execute on function public.set_moved_at from public, anon, authenticated;

do $$
declare
  t text;
begin
  foreach t in array array['parking_reservations', 'visitor_passes', 'frequent_visitors', 'parcels'] loop
    execute format('alter table public.%I add column moved_at timestamptz', t);
    execute format('comment on column public.%I.moved_at is %L', t, 'Cuándo llegó a esta vivienda en una mudanza; nula si nació en ella.');
    execute format(
      'create trigger %I before update on public.%I for each row when (new.unit_id is distinct from old.unit_id) execute function public.set_moved_at()',
      t || '_moved_at', t
    );
    execute format('drop policy "quien vuelve no ve lo de quien arrendó" on public.%I', t);
  end loop;
end;
$$;

create policy "nadie ve lo de quien vivió antes en la casa" on public.parking_reservations
  as restrictive for select to authenticated
  using (
    greatest(created_at, moved_at) >= coalesce(((select public.current_unit_returns()) ->> unit_id::text)::timestamptz, '-infinity')
    or person_id = (select public.current_person_id())
  );
create policy "nadie ve lo de quien vivió antes en la casa" on public.visitor_passes
  as restrictive for select to authenticated
  using (
    greatest(created_at, moved_at) >= coalesce(((select public.current_unit_returns()) ->> unit_id::text)::timestamptz, '-infinity')
    or authorized_by = (select public.current_person_id())
  );
create policy "nadie ve lo de quien vivió antes en la casa" on public.frequent_visitors
  as restrictive for select to authenticated
  using (
    greatest(created_at, moved_at) >= coalesce(((select public.current_unit_returns()) ->> unit_id::text)::timestamptz, '-infinity')
    or requested_by = (select public.current_person_id())
  );
create policy "nadie ve lo de quien vivió antes en la casa" on public.parcels
  as restrictive for select to authenticated
  using (
    greatest(created_at, moved_at) >= coalesce(((select public.current_unit_returns()) ->> unit_id::text)::timestamptz, '-infinity')
    or recipient_id = (select public.current_person_id())
  );
alter policy "quien vuelve no ve lo de quien arrendó" on public.parking_work_permits
  rename to "nadie ve lo de quien vivió antes en la casa";
alter policy "quien vuelve no ve lo de quien arrendó" on public.maintenance_requests
  rename to "nadie ve lo de quien vivió antes en la casa";

-- ! Por la fecha de baja y no la de registro: al dar de baja una mascota, su fila tiene que seguir a la vista de quien
-- ! lo hace o la base rechaza el cambio (le pasaba al dueño que volvió con una mascota registrada antes).
drop policy "quien vuelve no ve lo de quien arrendó" on public.pets;
create policy "nadie ve lo de quien vivió antes en la casa" on public.pets
  as restrictive for select to authenticated
  using (
    active
    or coalesce(deactivated_at, created_at) > coalesce(((select public.current_unit_returns()) ->> unit_id::text)::timestamptz, '-infinity')
    or (select public.can_view_pets())
  );

create or replace function public.parcel_recipients(p public.parcels) returns uuid[]
language sql stable security definer
set search_path = ''
as $$
  select case
    when not p.for_holders then array_remove(array[p.recipient_id], null)
    -- * Una que quedó de quien vivió antes no es de quien llegó.
    else array(
      select h.id from unnest(public.unit_holders(p.unit_id)) h (id)
      join public.unit_members m on m.person_id = h.id and m.unit_id = p.unit_id
      where greatest(p.created_at, p.moved_at) >= coalesce(m.living_since, '-infinity')
    )
  end;
$$;

-- * Se fue la última persona que vivía ahí: lo vigente se cancela. El historial queda para la administración.
create function public.clear_empty_unit(p_unit_id uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if cardinality(public.unit_residents(array[p_unit_id])) > 0 then return; end if;
  update public.parking_reservations set cancelled_at = now(), cancelled_by = public.current_person_id()
  where unit_id = p_unit_id and starts_at > now() and cancelled_at is null and permit_id is null;
  -- * También las que agregó la administración, que no son de nadie en particular.
  update public.frequent_visitors
  set status = 'removed', removed_at = now(), removed_by = public.current_person_id()
  where unit_id = p_unit_id and status in ('pending', 'approved');
  delete from public.expected_parcels where unit_id = p_unit_id;
end;
$$;
revoke execute on function public.clear_empty_unit from public, anon, authenticated;

create or replace function public.on_unit_member_left() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' or new.unit_id <> old.unit_id or new.person_id <> old.person_id then
    perform public.remove_frequent_visitors_of(old.person_id, old.unit_id);
    perform public.cancel_visitor_passes_of(old.person_id, old.unit_id);
    perform public.close_work_permits_of(old.person_id, old.unit_id);
    -- * Solo si vivía ahí: borrar a alguien que ya estaba de baja no toca la casa.
    if exists (select 1 from public.people where id = old.person_id and active) then
      perform public.clear_empty_unit(old.unit_id);
    end if;
  end if;
  return null;
end;
$$;

create or replace function public.on_person_deactivated() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if old.active and not new.active then
    perform public.remove_frequent_visitors_of(new.id, null);
    perform public.cancel_visitor_passes_of(new.id, null);
    perform public.close_work_permits_of(new.id, null);
    perform public.clear_empty_unit(unit_id) from public.unit_members where person_id = new.id;
  end if;
  return null;
end;
$$;

-- * La retira el destinatario o quien ya vivía en la casa cuando llegó: ni el dueño que la arrienda ni un hogar nuevo.
create or replace function public.deliver_parcel(p_id uuid, p_person_id uuid default null) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  parcel public.parcels;
  v_name text;
begin
  perform public.assert_parcel_staff();
  parcel := public.pending_parcel(p_id);
  if parcel.not_mine_at is not null then
    raise exception 'Revisa el destinatario antes de entregarla.' using errcode = '42501';
  end if;
  if p_person_id is null then
    v_name := parcel.authorized_name;
    if v_name is null then
      raise exception 'Nadie de fuera de la casa está autorizado a retirarla.' using errcode = '42501';
    end if;
  else
    select pe.full_name into v_name
    from public.people pe
    where pe.id = p_person_id and pe.active
      and (
        pe.id = parcel.recipient_id
        or exists (
          select 1 from public.unit_members m
          where m.person_id = pe.id and m.unit_id = parcel.unit_id
            and public.lives_in_unit(m.relation, m.unit_id)
            and greatest(parcel.created_at, parcel.moved_at) >= coalesce(m.living_since, '-infinity')
        )
      );
    if v_name is null then
      raise exception 'Esa persona no vive en la casa.' using errcode = '42501';
    end if;
  end if;

  update public.parcels
  set status = 'delivered', delivered_at = now(), delivered_to_id = p_person_id, delivered_to_name = v_name
  where id = p_id;
  -- * Ya no espera en la caseta: sobra el recordatorio.
  perform public.drop_parcel_reminders(p_id);
  perform public.notify_people(
    parcel.community_id,
    array(
      select person from unnest(public.parcel_recipients(parcel)) person where person is distinct from p_person_id
    ),
    'parcel-picked-up',
    public.parcel_notice(parcel) || jsonb_build_object('pickedUpBy', public.short_name(v_name))
  );
end;
$$;

/**
 * * Quitar a alguien de una casa (sigue en la app): como retire_person(), salen los vehículos y las mascotas indicados.
 * * Antes quedaban y quien llegaba los veía como suyos. Con security invoker, el RLS solo deja a la administración.
 */
create function public.leave_unit(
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
  -- ! Primero la persona: si el RLS no la deja quitar, no se toca nada de la casa.
  delete from public.unit_members where person_id = p_person_id and unit_id = p_unit_id;
  if not found then
    raise exception 'No tienes permiso para quitar a esa persona.' using errcode = '42501';
  end if;
  delete from public.vehicles where id = any (p_vehicle_ids) and unit_id = p_unit_id;
  update public.pets set active = false where id = any (p_pet_ids) and unit_id = p_unit_id and active;
end;
$$;
revoke execute on function public.leave_unit from public, anon;
grant execute on function public.leave_unit to authenticated;
