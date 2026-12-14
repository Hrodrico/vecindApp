-- * Teléfono opcional de la visita autorizada: la caseta lo recibe ya escrito al registrar el ingreso.
alter table public.visitor_passes add column phone text check (length(phone) between 8 and 20);

-- ! Va con un valor por defecto: la versión publicada de la app aún llama a la función sin el teléfono.
drop function public.create_visitor_pass(uuid, date, text, text, text, text, text, boolean);

-- * Deben coincidir con MAX_PASS_DAYS y MAX_ACTIVE_PASSES en src/lib/visitor-passes.ts.
create function public.create_visitor_pass(
  p_unit_id uuid,
  p_visit_on date,
  p_first_name text,
  p_last_name text,
  p_rut text,
  p_foreign_id text,
  p_plate text,
  p_skip_call boolean,
  p_phone text default null
) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_community text;
  v_today date;
  v_id uuid;
begin
  if not public.is_unit_holder(p_unit_id) then
    raise exception 'Solo el propietario, su cónyuge o el arrendatario autorizan visitas.' using errcode = '42501';
  end if;
  -- * Bloquea la vivienda: dos autorizaciones a la vez no pasan el máximo.
  select c.id, (now() at time zone c.time_zone)::date into v_community, v_today
  from public.units u join public.communities c on c.id = u.community_id
  where u.id = p_unit_id
  for update of u;
  if p_visit_on < v_today or p_visit_on > v_today + 7 then
    raise exception 'Elige un día entre hoy y los próximos 7 días.' using errcode = '23514';
  end if;
  if (
    select count(*) from public.visitor_passes
    where unit_id = p_unit_id and visit_on >= v_today and used_at is null and cancelled_at is null
  ) >= 30 then
    raise exception 'La vivienda ya tiene 30 visitas autorizadas. Anula alguna para agregar otra.' using errcode = '23514';
  end if;
  insert into public.visitor_passes (
    community_id, unit_id, authorized_by, visit_on, first_name, last_name, rut, foreign_id, plate, skip_call, phone
  ) values (
    v_community, p_unit_id, public.current_person_id(), p_visit_on, p_first_name, p_last_name,
    nullif(p_rut, ''), nullif(p_foreign_id, ''), nullif(p_plate, ''), p_skip_call, nullif(p_phone, '')
  )
  returning id into v_id;
  return v_id;
end;
$$;

revoke execute on function public.create_visitor_pass from public, anon;
grant execute on function public.create_visitor_pass to authenticated;
