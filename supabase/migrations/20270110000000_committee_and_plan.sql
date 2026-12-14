/**
 * * Permisos del comité: la administración decide qué puede hacer y quiénes son sus responsables (ej: el presidente).
 * * Lo encendido vale solo para los responsables; los demás integrantes usan la app como vecinos.
 * * Y el plan del condominio: qué módulos contrató, que solo cambia el super administrador.
 */

-- * ---------- Responsables del comité ----------

alter table public.people add column committee_responsible boolean not null default false;
comment on column public.people.committee_responsible is
  'Integrante del comité a quien valen los permisos del comité. La marca la administración.';

-- * Los que ya son del comité siguen con lo que tenían: la administración quita a quien no corresponda.
update public.people set committee_responsible = true where role = 'committee';

/** Quien deja el comité deja de ser responsable: si vuelve, la administración lo marca de nuevo. */
create function public.clear_committee_responsible()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.role <> 'committee' then
    new.committee_responsible := false;
  end if;
  return new;
end;
$$;
create trigger clear_committee_responsible
  before insert or update of role, committee_responsible on public.people
  for each row execute function public.clear_committee_responsible();

-- * ---------- Qué puede hacer el comité ----------

/**
 * * Un responsable del comité con ese interruptor encendido (y su módulo). Los que dan permisos nuevos parten
 * * apagados (enabled_toggles); los que el comité siempre tuvo parten encendidos (disabled_toggles).
 * ! Los repite `committeePermissions` de src/lib/roles.ts.
 */
create function public.committee_can(p_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_any_role('{committee}')
    and exists (
      select 1
      from public.people p
      join public.community_settings s on s.community_id = p.community_id
      where p.id = public.current_person_id()
        and p.committee_responsible
        and case p_key
          when 'communityCommitteeEdits' then
            p_key = any (s.enabled_toggles) and not ('community' = any (s.disabled_toggles))
          when 'committeeWall' then not (s.disabled_toggles && array[p_key, 'wall'])
          when 'committeeMaintenance' then not (s.disabled_toggles && array[p_key, 'maintenance'])
          when 'committeePets' then not (s.disabled_toggles && array[p_key, 'pets'])
          else p_key = any (s.enabled_toggles)
        end
    );
$$;

create function public.can_manage_maintenance()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_any_role('{admin,superadmin}') or public.committee_can('committeeMaintenance');
$$;

/** Reporta por cualquier vivienda: la caseta y la gestión. */
create function public.can_report_for_any_unit()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_any_role('{concierge}') or public.can_manage_maintenance();
$$;

create function public.can_moderate_wall()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_any_role('{admin,superadmin}') or public.committee_can('committeeWall');
$$;

create function public.can_publish_wall()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_any_role('{events}') or public.can_moderate_wall();
$$;

/** Ve el censo completo y reporta perdida o encontrada la mascota de cualquier vivienda. */
create function public.can_view_pets()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_any_role('{concierge,admin,superadmin}') or public.committee_can('committeePets');
$$;

create or replace function public.can_edit_directory_basics()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_any_role('{admin,superadmin}') or public.committee_can('communityCommitteeEdits');
$$;

create or replace function public.can_manage_concierges()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_any_role('{admin,superadmin}') or public.committee_can('conciergeCommitteeManage');
$$;

create or replace function public.committee_edits_vehicles()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.committee_can('committeeVehicles');
$$;

/**
 * * Las políticas nombraban al comité por su perfil: ahora preguntan por el permiso. Se cambia solo esa parte de cada
 * * una; si alguna quedara nombrando al comité, la migración falla.
 */
do $$
declare
  p record;
  v_using text;
  v_check text;
  v_allowed text;
  v_command text;
begin
  for p in
    select pol.polname, pol.polrelid::regclass as tbl, c.relname, pg_get_expr(pol.polqual, pol.polrelid) as qual,
      pg_get_expr(pol.polwithcheck, pol.polrelid) as chk
    from pg_policy pol
    join pg_class c on c.oid = pol.polrelid
    where coalesce(pg_get_expr(pol.polqual, pol.polrelid), '') || coalesce(pg_get_expr(pol.polwithcheck, pol.polrelid), '')
      ~ 'has_any_role\(''\{[a-z,]*committee'
  loop
    v_allowed := case
      when p.relname = 'parking_usage_monthly' then 'public.has_any_role(''{admin,superadmin}'')'
      when p.relname = 'pets' then 'public.can_view_pets()'
      when p.relname like 'maintenance%' or p.polname like '%mantención%' then 'public.can_manage_maintenance()'
      else 'public.can_moderate_wall()'
    end;
    v_using := p.qual;
    v_check := p.chk;
    v_using := regexp_replace(v_using, '(public\.)?has_any_role\(''\{committee,events,admin,superadmin\}''::[a-z_.]*\[\]\)', 'public.can_publish_wall()', 'g');
    v_check := regexp_replace(v_check, '(public\.)?has_any_role\(''\{committee,events,admin,superadmin\}''::[a-z_.]*\[\]\)', 'public.can_publish_wall()', 'g');
    if p.relname = 'maintenance_requests' then
      v_check := regexp_replace(v_check, '(public\.)?has_any_role\(''\{concierge,committee,admin,superadmin\}''::[a-z_.]*\[\]\)', 'public.can_report_for_any_unit()', 'g');
    end if;
    v_using := regexp_replace(v_using, '(public\.)?has_any_role\(''\{[a-z,]*committee[a-z,]*\}''::[a-z_.]*\[\]\)', v_allowed, 'g');
    v_check := regexp_replace(v_check, '(public\.)?has_any_role\(''\{[a-z,]*committee[a-z,]*\}''::[a-z_.]*\[\]\)', v_allowed, 'g');
    v_command := format('alter policy %I on %s', p.polname, p.tbl)
      || coalesce(' using (' || v_using || ')', '')
      || coalesce(' with check (' || v_check || ')', '');
    execute v_command;
  end loop;

  if exists (
    select 1 from pg_policies
    where schemaname in ('public', 'storage') and coalesce(qual, '') || coalesce(with_check, '') like '%committee,%'
  ) then
    raise exception 'Quedó una política que nombra al comité por su perfil.';
  end if;
end;
$$;

-- * ---------- Funciones que nombraban al comité ----------

create or replace function public.confirm_maintenance(p_id uuid, p_ok boolean, p_note text default NULL::text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.maintenance_requests;
  v_manager boolean := public.can_manage_maintenance();
begin
  select * into r from public.maintenance_requests
  where id = p_id and community_id = public.current_community_id() and status = 'resolved' and confirmed_at is null
  for update;
  if not found then
    raise exception 'La solicitud no está resuelta o ya se confirmó.' using errcode = '22023';
  end if;
  if r.reporter_id = public.current_person_id() then
    if p_ok then
      update public.maintenance_requests set confirmed_at = now(), confirmed_by_reporter = true where id = p_id;
    else
      update public.maintenance_requests set status = 'open' where id = p_id;
      insert into public.maintenance_updates (community_id, request_id, status, note)
      values (r.community_id, p_id, 'open', coalesce(nullif(btrim(p_note), ''), 'Quien la reportó indica que no quedó resuelto.'));
    end if;
  elsif v_manager and p_ok then
    update public.maintenance_requests set confirmed_at = now(), confirmed_by_reporter = false where id = p_id;
  else
    raise exception 'Solo quien la reportó confirma; la gestión solo la cierra.' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.maintenance_reporter(p_id uuid)
returns table(name text, email text)
language sql
stable security definer
set search_path = ''
as $$
  select p.full_name, case when p.active then p.email::text end
  from public.maintenance_requests r
  join public.people p on p.id = r.reporter_id
  where r.id = p_id
    and r.community_id = public.current_community_id()
    and public.can_manage_maintenance();
$$;

create or replace function public.notify_maintenance_comment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.maintenance_requests;
begin
  if new.author_id is null or not public.can_manage_maintenance() then
    return null;
  end if;
  select * into r from public.maintenance_requests where id = new.request_id;
  if r.reporter_id is null or r.reporter_id = new.author_id then
    return null;
  end if;
  perform public.notify_people(
    new.community_id,
    array[r.reporter_id],
    'maintenance-reply',
    jsonb_build_object('requestId', r.id, 'title', r.title, 'message', left(new.body, 300))
  );
  return null;
end;
$$;

create or replace function public.set_maintenance_author()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.people;
begin
  if tg_table_name = 'maintenance_requests' and tg_op = 'UPDATE' then
    new.reporter_id := old.reporter_id;
    if new.status is distinct from old.status then
      if new.status = 'in_progress' and new.started_at is null then new.started_at := now(); end if;
      if new.status in ('resolved', 'discarded') then new.resolved_at := now(); end if;
      if new.status in ('open', 'in_progress') then
        new.resolved_at := null;
        -- * Al reabrirse, la confirmación anterior ya no vale.
        new.confirmed_at := null;
        new.confirmed_by_reporter := null;
      end if;
    end if;
    return new;
  end if;

  -- * Sin sesión (seed, SQL Editor, importación): se respeta lo indicado.
  if (select auth.uid()) is null then
    return new;
  end if;
  select * into p from public.people where auth_user_id = (select auth.uid()) and active;
  if not found then
    raise exception 'Se necesita una sesión para reportar o actualizar una solicitud.' using errcode = '42501';
  end if;
  if tg_table_name = 'maintenance_requests' then
    new.reporter_id := p.id;
  else
    new.author_id := p.id;
    new.author_name := case when public.can_manage_maintenance() then p.full_name end;
  end if;
  return new;
end;
$$;

create or replace function public.mark_pet_found(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  pet public.pets;
begin
  select * into pet from public.pets where id = p_id and community_id = public.current_community_id();
  if not found then
    raise exception 'La mascota no existe.' using errcode = 'P0002';
  end if;
  if not (public.is_unit_holder(pet.unit_id) or public.can_view_pets()) then
    raise exception 'Solo los titulares de la vivienda o la conserjería marcan una mascota encontrada.' using errcode = '42501';
  end if;
  update public.pets
  set lost_at = null, lost_note = null, lost_contact_name = null, lost_contact_phone = null
  where id = p_id;
end;
$$;

create or replace function public.report_lost_pet(p_id uuid, p_note text default NULL::text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  pet public.pets;
  actor public.people;
begin
  select * into pet from public.pets where id = p_id and community_id = public.current_community_id();
  if not found or not pet.active then
    raise exception 'La mascota no existe o fue dada de baja.' using errcode = 'P0002';
  end if;
  if not (public.is_unit_holder(pet.unit_id) or public.can_view_pets()) then
    raise exception 'Solo los titulares de la vivienda o la conserjería reportan una mascota perdida.' using errcode = '42501';
  end if;
  select * into actor from public.people where id = public.current_person_id();

  update public.pets
  set lost_at = coalesce(lost_at, now()),
      lost_note = nullif(btrim(p_note), ''),
      lost_contact_name = case when public.is_unit_member(pet.unit_id) then public.short_name(actor.full_name) end,
      lost_contact_phone = case when public.is_unit_member(pet.unit_id) then actor.phone end
  where id = p_id;
end;
$$;

create or replace function public.register_concierge_replacement(p_rut text, p_first_name text, p_last_name text, p_pin text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_community text := public.current_community_id();
  c public.concierges;
  v_managers uuid[];
begin
  perform public.assert_concierge_booth();
  if not public.valid_concierge_pin(p_pin, v_community) then
    return jsonb_build_object('ok', false, 'message', 'El PIN no tiene el largo correcto.');
  end if;
  select * into c from public.concierges where community_id = v_community and rut = p_rut;
  if found then
    return jsonb_build_object(
      'ok', false,
      'message', case
        when c.status in ('approved', 'pending') then 'Ya estás registrado: elige tu nombre en la lista.'
        else 'Tu registro está dado de baja: pide a la administración que te reactive.'
      end
    );
  end if;

  insert into public.concierges (community_id, rut, first_name, last_name, status)
  values (v_community, p_rut, public.title_case_name(p_first_name), public.title_case_name(p_last_name), 'pending')
  returning * into c;
  insert into public.concierge_pins (concierge_id, pin_hash)
  values (c.id, extensions.crypt(p_pin, extensions.gen_salt('bf', 8)));

  select coalesce(array_agg(p.id), '{}') into v_managers
  from public.people p
  join public.community_settings s on s.community_id = p.community_id
  where p.community_id = v_community and p.active
    and (p.role = 'admin' or (p.role = 'committee' and p.committee_responsible and 'conciergeCommitteeManage' = any (s.enabled_toggles)));
  perform public.notify_people(v_community, v_managers, 'concierge-pending', jsonb_build_object('name', public.concierge_name(c)));

  return jsonb_build_object('ok', true, 'shiftId', public.open_concierge_shift(c.id), 'name', public.concierge_name(c));
end;
$$;

create or replace function public.set_committee_email(p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := nullif(btrim(p_email), '');
  v_community text := public.current_community_id();
begin
  if not (public.has_any_role('{admin,superadmin}') or public.committee_can('committeeModules')) then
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

-- * ---------- Plan del condominio ----------

/**
 * * Módulos y secciones contratados. Los cambia solo el super administrador; lo que no está aquí queda apagado y la
 * * administración no lo ve. Un módulo nuevo no aparece hasta que se contrata.
 * ! `planKeys` de src/lib/features.ts repite la lista.
 */
alter table public.community_settings
  add column plan_toggles text[] not null
  default '{parking,wall,visitors,community,maintenance,pets,parcels,visitorsIdScan,visitorsPass,conciergeShift}';

/** Todo lo que se contrata por separado. */
create function public.plan_keys()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select '{parking,wall,visitors,community,maintenance,pets,parcels,visitorsIdScan,visitorsPass,conciergeShift}'::text[];
$$;

/**
 * * Lo no contratado siempre queda apagado, aunque alguien escriba la fila directamente: así las tareas programadas y
 * * las funciones de ese módulo también se detienen. Al contratarlo sigue apagado hasta que la administración lo encienda.
 */
create function public.guard_community_plan()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_missing text[];
begin
  if tg_op = 'UPDATE' and new.plan_toggles is distinct from old.plan_toggles
    and (select auth.uid()) is not null and not public.has_any_role('{superadmin}')
  then
    raise exception 'Solo el super administrador cambia los módulos contratados.' using errcode = '42501';
  end if;
  select coalesce(array_agg(k), '{}') into v_missing from unnest(public.plan_keys()) k where k <> all (new.plan_toggles);
  if v_missing <> '{}' then
    new.enabled_toggles := array(select k from unnest(new.enabled_toggles) k where k <> all (v_missing));
    -- * conciergeShift parte apagado (enabled_toggles): no va en la lista de los apagados.
    new.disabled_toggles := array(
      select k from unnest(new.disabled_toggles) k
      union
      select k from unnest(v_missing) k where k <> 'conciergeShift'
    );
  end if;
  return new;
end;
$$;
create trigger guard_community_plan
  before insert or update on public.community_settings
  for each row execute function public.guard_community_plan();

create function public.set_plan_toggle(p_key text, p_included boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_any_role('{superadmin}') then
    raise exception 'Solo el super administrador cambia los módulos contratados.' using errcode = '42501';
  end if;
  if p_key <> all (public.plan_keys()) then
    raise exception 'Ese módulo no se contrata por separado.' using errcode = '22023';
  end if;
  update public.community_settings
  set plan_toggles = case
    when not p_included then array_remove(plan_toggles, p_key)
    when p_key = any (plan_toggles) then plan_toggles
    else array_append(plan_toggles, p_key)
  end
  where community_id = public.current_community_id();
end;
$$;
revoke execute on function public.set_plan_toggle(text, boolean) from public, anon;
grant execute on function public.set_plan_toggle(text, boolean) to authenticated;

/**
 * * Quién enciende cada interruptor: lo que da permisos al comité, a la caseta o envía datos, la administración; el
 * * ingreso y los avisos al celular, el super administrador; el resto, también el comité si la administración lo habilitó.
 */
create or replace function public.set_toggle_enabled(p_key text, p_enabled boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- * Parten apagados: se guardan en enabled_toggles (`optInFeatures` de src/lib/features.ts).
  v_opt_in constant text[] := '{communityCommitteeEdits,committeeVehicles,committeeModules,contactChangeConcierge,loginPasskey,loginTotp,conciergeShift,conciergeCommitteeManage,conciergeWall,conciergeMaintenance,pushNotices,intercom}';
  v_admin_only constant text[] := '{emailNotices,parkingWorkPermit,committeeWall,committeeMaintenance,committeePets}';
begin
  -- * El ingreso y los avisos al celular dependen del dominio y de sus claves: los decide quien mantiene la app.
  if p_key in ('loginPasskey', 'loginTotp', 'pushNotices') and not public.has_any_role('{superadmin}') then
    raise exception 'Solo el super administrador enciende o apaga esta opción.' using errcode = '42501';
  end if;
  if p_key = any (v_opt_in || v_admin_only) then
    if not public.has_any_role('{admin,superadmin}') then
      raise exception 'Solo la administración enciende o apaga esta opción.' using errcode = '42501';
    end if;
  elsif not (public.has_any_role('{admin,superadmin}') or public.committee_can('committeeModules')) then
    raise exception 'Sin permiso para encender o apagar módulos.' using errcode = '42501';
  end if;
  if p_enabled and p_key = any (public.plan_keys()) and not exists (
    select 1 from public.community_settings
    where community_id = public.current_community_id() and p_key = any (plan_toggles)
  ) then
    raise exception 'Ese módulo no está contratado.' using errcode = '42501';
  end if;

  if p_key = any (v_opt_in) then
    update public.community_settings
    set enabled_toggles = case
      when not p_enabled then array_remove(enabled_toggles, p_key)
      when p_key = any (enabled_toggles) then enabled_toggles
      else array_append(enabled_toggles, p_key)
    end
    where community_id = public.current_community_id();
  else
    update public.community_settings
    set disabled_toggles = case
      when p_enabled then array_remove(disabled_toggles, p_key)
      when p_key = any (disabled_toggles) then disabled_toggles
      else array_append(disabled_toggles, p_key)
    end
    where community_id = public.current_community_id();
  end if;
end;
$$;
