/**
 * * Conserje de turno: los conserjes ingresan con la cuenta compartida de la caseta (nunca con una personal), y
 * * al empezar su turno se identifican con su nombre y un PIN. Así cada acción de la cuenta de conserjería queda
 * * marcada con quién la hizo, sin cuentas personales.
 * *
 * * - La identificación vive en un "turno" (concierge_shifts) que dura hasta el próximo cambio de turno del
 * *   condominio (community_settings.concierge_shift_times, en su zona horaria) o hasta "Cambiar de conserje".
 * * - La app envía el id del turno en la cabecera x-concierge-shift de cada petición (la guarda en una cookie del
 * *   equipo de la caseta). current_concierge_id() la valida: es un turno abierto de la misma cuenta que llama.
 * * - La auditoría guarda el conserje en cada cambio (audit_log.actor_concierge_id) y las visitas, quién registró
 * *   el ingreso y la salida. Sin turno, la acción queda "sin identificar": la caseta nunca se traba.
 * * - Un reemplazo que no está cargado se registra en la caseta y trabaja de inmediato como pendiente; la
 * *   administración (o el comité, si lo habilitan) lo aprueba.
 * * - Todo depende del interruptor conciergeShift (parte apagado): apagado, nada se marca y se conserva lo hecho.
 */

-- * Cada conserje: el RUT es la clave (no se duplica escrito distinto); el nombre con mayúscula inicial.
create table public.concierges (
  id uuid primary key default gen_random_uuid(),
  community_id text not null references public.communities (id) on delete cascade,
  rut text not null,
  first_name text not null check (length(trim(first_name)) > 0),
  last_name text not null check (length(trim(last_name)) > 0),
  status text not null default 'approved' check (status in ('approved', 'pending', 'rejected', 'inactive')),
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (community_id, rut)
);

create index concierges_community_idx on public.concierges (community_id, status);

create trigger concierges_audit_fields before insert or update on public.concierges
  for each row execute function public.set_audit_fields();
create trigger concierges_audit_log after insert or update or delete on public.concierges
  for each row execute function public.write_audit_log();

/**
 * ! El PIN va aparte y sin auditoría: su hash nunca debe quedar copiado en audit_log. Sin fila (o sin hash), el
 * ! conserje crea su PIN la próxima vez que se identifica (recién cargado o tras "Restablecer PIN").
 */
create table public.concierge_pins (
  concierge_id uuid primary key references public.concierges (id) on delete cascade,
  pin_hash text not null,
  failed_attempts integer not null default 0,
  locked_until timestamptz
);

create table public.concierge_shifts (
  id uuid primary key default gen_random_uuid(),
  community_id text not null references public.communities (id) on delete cascade,
  concierge_id uuid not null references public.concierges (id) on delete cascade,
  -- * La cuenta de conserjería que lo abrió: el turno solo vale con esa misma sesión.
  person_id uuid not null references public.people (id) on delete cascade,
  started_at timestamptz not null default now(),
  ends_at timestamptz not null,
  ended_at timestamptz
);

create index concierge_shifts_open_idx on public.concierge_shifts (person_id) where ended_at is null;

-- ! Nadie lee ni escribe estas tablas desde la API: todo pasa por las funciones de abajo (Supabase da todo por defecto).
alter table public.concierges enable row level security;
alter table public.concierge_pins enable row level security;
alter table public.concierge_shifts enable row level security;
revoke all on public.concierges, public.concierge_pins, public.concierge_shifts from anon, authenticated;

-- * Configuración por condominio, editable en Administración: largo del PIN y horarios de cambio de turno.
alter table public.community_settings
  add column concierge_pin_length integer not null default 4
    constraint community_settings_concierge_pin_length_check check (concierge_pin_length in (4, 6)),
  add column concierge_shift_times time[] not null default '{08:00,20:00}'
    constraint community_settings_concierge_shift_times_check
    check (cardinality(concierge_shift_times) between 1 and 4),
  -- * Cómo llama el condominio al personal de la caseta: conserje o guardia (el curso OS10). Solo cambia textos.
  add column booth_term text not null default 'concierge'
    constraint community_settings_booth_term_check check (booth_term in ('concierge', 'guard'));

-- * Quién hizo cada cambio cuando fue la cuenta de conserjería con un turno abierto.
alter table public.audit_log add column actor_concierge_id uuid;

alter table public.visitor_entries
  add column entry_concierge_id uuid references public.concierges (id) on delete set null,
  add column exit_concierge_id uuid references public.concierges (id) on delete set null;

-- * ¿Está encendido el conserje de turno en esta comunidad?
create function public.concierge_shift_enabled(p_community text) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(
    (select 'conciergeShift' = any (enabled_toggles) from public.community_settings where community_id = p_community),
    false
  );
$$;

/**
 * * El turno que la app dice tener (cabecera x-concierge-shift), solo si es un turno abierto y vigente de la misma
 * * cuenta que llama y el interruptor está encendido. Un valor inventado o de otra cuenta se ignora (null).
 */
create function public.current_concierge_shift_id() returns uuid
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_raw text := nullif(current_setting('request.headers', true), '')::json ->> 'x-concierge-shift';
  v_id uuid;
begin
  if v_raw is null or v_raw !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return null;
  end if;
  select s.id into v_id
  from public.concierge_shifts s
  where s.id = v_raw::uuid
    and s.person_id = public.current_person_id()
    and s.ended_at is null
    and s.ends_at > now()
    and public.concierge_shift_enabled(s.community_id);
  return v_id;
end;
$$;

create function public.current_concierge_id() returns uuid
language sql stable security definer
set search_path = ''
as $$
  select concierge_id from public.concierge_shifts where id = public.current_concierge_shift_id();
$$;

revoke execute on function public.concierge_shift_enabled, public.current_concierge_shift_id, public.current_concierge_id
  from public, anon, authenticated;

-- * La auditoría suma el conserje de turno (null si no fue la cuenta de conserjería o nadie se identificó).
create or replace function public.write_audit_log() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_ignored constant text[] := '{updated_at,updated_by,auth_user_id}';
begin
  if current_setting('app.skip_audit', true) = 'on' then
    return null;
  end if;
  -- * Un UPDATE que no cambia nada (salvo los campos de auditoría o el vínculo de la cuenta) no se registra.
  if tg_op = 'UPDATE' and (v_old - v_ignored) = (v_new - v_ignored) then
    return null;
  end if;
  insert into public.audit_log (
    community_id, table_name, record_id, action, actor_person_id, actor_user_id, actor_concierge_id, old_data, new_data
  )
  values (
    coalesce(v_row ->> 'community_id', case when tg_table_name = 'communities' then v_row ->> 'id' end),
    tg_table_name,
    coalesce(v_row ->> 'id', (v_row ->> 'unit_id') || ':' || (v_row ->> 'person_id'), v_row ->> 'community_id'),
    tg_op,
    public.current_person_id(),
    (select auth.uid()),
    public.current_concierge_id(),
    v_old,
    v_new
  );
  return null;
end;
$$;

revoke execute on function public.write_audit_log from public, anon, authenticated;

-- * Visitas: quién registró el ingreso y quién la salida (se ve en la gestión, nunca en la vivienda).
create function public.set_visitor_concierge() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.entry_concierge_id := public.current_concierge_id();
    new.exit_concierge_id := null;
  else
    new.entry_concierge_id := old.entry_concierge_id;
    new.exit_concierge_id := case
      when old.exited_at is null and new.exited_at is not null then public.current_concierge_id()
      else old.exit_concierge_id
    end;
  end if;
  return new;
end;
$$;

revoke execute on function public.set_visitor_concierge from public, anon, authenticated;

create trigger visitor_entries_concierge before insert or update on public.visitor_entries
  for each row execute function public.set_visitor_concierge();

/**
 * * Quién gestiona a los conserjes (cargar, aprobar reemplazos, restablecer PIN): administración y super
 * * administrador; el comité solo si la administración encendió "El comité gestiona a los conserjes".
 * ! Debe coincidir con canManageConcierges() en src/lib/concierges.ts.
 */
create function public.can_manage_concierges() returns boolean
language sql stable security definer
set search_path = ''
as $$
  select public.has_any_role('{admin,superadmin}')
    or (
      public.has_any_role('{committee}')
      and exists (
        select 1 from public.community_settings s
        where s.community_id = public.current_community_id()
          and 'conciergeCommitteeManage' = any (s.enabled_toggles)
      )
    );
$$;

revoke execute on function public.can_manage_concierges from public, anon;
grant execute on function public.can_manage_concierges to authenticated;

-- * "Juan Pérez": el nombre que se muestra (nombre y primer apellido ya vienen con mayúscula inicial).
create function public.concierge_name(c public.concierges) returns text
language sql immutable
set search_path = ''
as $$
  select c.first_name || ' ' || c.last_name;
$$;

-- * Mayúscula inicial en cada palabra: "JUAN carlos" → "Juan Carlos" (no se duplica escrito distinto).
create function public.title_case_name(p_name text) returns text
language sql immutable
set search_path = ''
as $$
  select initcap(lower(regexp_replace(trim(p_name), '\s+', ' ', 'g')));
$$;

revoke execute on function public.concierge_name, public.title_case_name from public, anon, authenticated;

/**
 * * Gestión: los conserjes de la comunidad, con su estado y si ya tienen PIN. Nunca el PIN.
 */
create function public.list_concierges()
returns table (
  id uuid,
  rut text,
  first_name text,
  last_name text,
  status text,
  has_pin boolean,
  locked_until timestamptz,
  created_at timestamptz
)
language sql stable security definer
set search_path = ''
as $$
  select c.id, c.rut, c.first_name, c.last_name, c.status, p.concierge_id is not null,
    case when p.locked_until > now() then p.locked_until end, c.created_at
  from public.concierges c
  left join public.concierge_pins p on p.concierge_id = c.id
  where c.community_id = public.current_community_id() and public.can_manage_concierges()
  order by c.first_name, c.last_name;
$$;

/**
 * * Nombres de los conserjes, para mostrar quién registró cada visita: solo a la gestión y a conserjería
 * * (el vecino ve "Conserjería"). Sin RUT.
 */
create function public.concierge_names()
returns table (id uuid, name text)
language sql stable security definer
set search_path = ''
as $$
  select c.id, public.concierge_name(c)
  from public.concierges c
  where c.community_id = public.current_community_id()
    and (public.has_any_role('{concierge,admin,superadmin}') or public.can_manage_concierges());
$$;

/**
 * * La lista de la caseta: quiénes pueden identificarse (aprobados y reemplazos pendientes), sin RUT.
 */
create function public.concierge_roster()
returns table (id uuid, name text, pending boolean, has_pin boolean, locked_until timestamptz)
language sql stable security definer
set search_path = ''
as $$
  select c.id, public.concierge_name(c), c.status = 'pending', p.concierge_id is not null,
    case when p.locked_until > now() then p.locked_until end
  from public.concierges c
  left join public.concierge_pins p on p.concierge_id = c.id
  where c.community_id = public.current_community_id()
    and c.status in ('approved', 'pending')
    and public.has_any_role('{concierge}')
    and public.concierge_shift_enabled(c.community_id)
  order by c.first_name, c.last_name;
$$;

-- * El turno de este equipo (el de la cabecera), para el header de la caseta.
create function public.current_concierge_shift()
returns table (id uuid, concierge_id uuid, name text, pending boolean, ends_at timestamptz)
language sql stable security definer
set search_path = ''
as $$
  select s.id, c.id, public.concierge_name(c), c.status = 'pending', s.ends_at
  from public.concierge_shifts s
  join public.concierges c on c.id = s.concierge_id
  where s.id = public.current_concierge_shift_id();
$$;

revoke execute on function public.list_concierges, public.concierge_names, public.concierge_roster,
  public.current_concierge_shift from public, anon;
grant execute on function public.list_concierges, public.concierge_names, public.concierge_roster,
  public.current_concierge_shift to authenticated;

-- * Fin del turno: el próximo horario de cambio de turno, en la zona horaria del condominio.
create function public.next_shift_change(p_community text) returns timestamptz
language sql stable security definer
set search_path = ''
as $$
  with settings as (
    select s.concierge_shift_times as times, c.time_zone as tz, (now() at time zone c.time_zone) as local_now
    from public.community_settings s
    join public.communities c on c.id = s.community_id
    where s.community_id = p_community
  )
  select min(candidate) at time zone (select tz from settings)
  from (
    select (local_now::date + t) as candidate from settings, unnest(times) t
    union all
    select (local_now::date + 1 + t) from settings, unnest(times) t
  ) candidates
  where candidate > (select local_now from settings);
$$;

revoke execute on function public.next_shift_change from public, anon, authenticated;

-- * Abre el turno de un conserje en este equipo (la cuenta de conserjería que llama).
create function public.open_concierge_shift(p_concierge_id uuid) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_person uuid := public.current_person_id();
  v_community text := public.current_community_id();
  v_id uuid;
begin
  insert into public.concierge_shifts (community_id, concierge_id, person_id, ends_at)
  values (v_community, p_concierge_id, v_person, public.next_shift_change(v_community))
  returning id into v_id;
  return v_id;
end;
$$;

revoke execute on function public.open_concierge_shift from public, anon, authenticated;

-- * ¿Quien llama es la cuenta de conserjería, con el conserje de turno encendido?
create function public.assert_concierge_booth() returns void
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not public.has_any_role('{concierge}') then
    raise exception 'Solo la cuenta de conserjería identifica al conserje de turno.' using errcode = '42501';
  end if;
  if not public.concierge_shift_enabled(public.current_community_id()) then
    raise exception 'El conserje de turno está apagado.' using errcode = '42501';
  end if;
end;
$$;

revoke execute on function public.assert_concierge_booth from public, anon, authenticated;

create function public.valid_concierge_pin(p_pin text, p_community text) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select p_pin ~ '^[0-9]+$'
    and length(p_pin) = (select concierge_pin_length from public.community_settings where community_id = p_community);
$$;

revoke execute on function public.valid_concierge_pin from public, anon, authenticated;

/**
 * * Empezar el turno: el conserje elige su nombre y pone su PIN (o lo crea, si no tiene). Cinco intentos
 * * fallidos bloquean su PIN 15 minutos. Devuelve { ok, shiftId } o { ok: false, message }: no lanza error al
 * * fallar el PIN, porque el error desharía la cuenta de intentos.
 */
create function public.start_concierge_shift(p_concierge_id uuid, p_pin text) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_community text := public.current_community_id();
  c public.concierges;
  pin public.concierge_pins;
begin
  perform public.assert_concierge_booth();
  select * into c from public.concierges
  where id = p_concierge_id and community_id = v_community and status in ('approved', 'pending');
  if not found then
    return jsonb_build_object('ok', false, 'message', 'Ese conserje ya no está en la lista.');
  end if;
  if not public.valid_concierge_pin(p_pin, v_community) then
    return jsonb_build_object('ok', false, 'message', 'El PIN no tiene el largo correcto.');
  end if;

  select * into pin from public.concierge_pins where concierge_id = c.id;
  if not found then
    -- * Primera vez (o tras "Restablecer PIN"): el PIN que escribe queda como el suyo.
    insert into public.concierge_pins (concierge_id, pin_hash)
    values (c.id, extensions.crypt(p_pin, extensions.gen_salt('bf', 8)));
  elsif pin.locked_until > now() then
    return jsonb_build_object(
      'ok', false,
      'message', 'PIN bloqueado por intentos fallidos. Espera unos minutos o pide que lo restablezcan.'
    );
  elsif extensions.crypt(p_pin, pin.pin_hash) <> pin.pin_hash then
    update public.concierge_pins
    set failed_attempts = case when failed_attempts + 1 >= 5 then 0 else failed_attempts + 1 end,
        locked_until = case when failed_attempts + 1 >= 5 then now() + interval '15 minutes' end
    where concierge_id = c.id;
    return jsonb_build_object('ok', false, 'message', 'PIN incorrecto.');
  else
    update public.concierge_pins set failed_attempts = 0, locked_until = null where concierge_id = c.id;
  end if;

  return jsonb_build_object('ok', true, 'shiftId', public.open_concierge_shift(c.id), 'name', public.concierge_name(c));
end;
$$;

/**
 * * Un reemplazo que no está en la lista se registra en la caseta y trabaja de inmediato como pendiente. La
 * * gestión recibe una notificación para aprobarlo o rechazarlo.
 */
create function public.register_concierge_replacement(
  p_rut text,
  p_first_name text,
  p_last_name text,
  p_pin text
) returns jsonb
language plpgsql security definer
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
    and (p.role = 'admin' or (p.role = 'committee' and 'conciergeCommitteeManage' = any (s.enabled_toggles)));
  perform public.notify_people(v_community, v_managers, 'concierge-pending', jsonb_build_object('name', public.concierge_name(c)));

  return jsonb_build_object('ok', true, 'shiftId', public.open_concierge_shift(c.id), 'name', public.concierge_name(c));
end;
$$;

-- * "Cambiar de conserje" o terminar el turno: cierra el turno de este equipo.
create function public.end_concierge_shift() returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.concierge_shifts set ended_at = now()
  where id = public.current_concierge_shift_id();
end;
$$;

revoke execute on function public.start_concierge_shift, public.register_concierge_replacement, public.end_concierge_shift
  from public, anon;
grant execute on function public.start_concierge_shift, public.register_concierge_replacement, public.end_concierge_shift
  to authenticated;

-- * Gestión de conserjes: cada función revisa can_manage_concierges().
create function public.assert_can_manage_concierges() returns void
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not public.can_manage_concierges() then
    raise exception 'Sin permiso para gestionar a los conserjes.' using errcode = '42501';
  end if;
end;
$$;

revoke execute on function public.assert_can_manage_concierges from public, anon, authenticated;

create function public.create_concierge(p_rut text, p_first_name text, p_last_name text) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform public.assert_can_manage_concierges();
  insert into public.concierges (community_id, rut, first_name, last_name)
  values (public.current_community_id(), p_rut, public.title_case_name(p_first_name), public.title_case_name(p_last_name))
  returning id into v_id;
  return v_id;
end;
$$;

create function public.update_concierge(p_id uuid, p_rut text, p_first_name text, p_last_name text) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform public.assert_can_manage_concierges();
  update public.concierges
  set rut = p_rut, first_name = public.title_case_name(p_first_name), last_name = public.title_case_name(p_last_name)
  where id = p_id and community_id = public.current_community_id();
  if not found then
    raise exception 'Ese conserje ya no existe.' using errcode = 'P0002';
  end if;
end;
$$;

-- * Aprobar o rechazar un reemplazo pendiente. Rechazado, sus turnos abiertos se cierran.
create function public.review_concierge(p_id uuid, p_approved boolean) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform public.assert_can_manage_concierges();
  update public.concierges set status = case when p_approved then 'approved' else 'rejected' end
  where id = p_id and community_id = public.current_community_id() and status = 'pending';
  if not found then
    raise exception 'Ese reemplazo ya fue revisado.' using errcode = 'P0002';
  end if;
  if not p_approved then
    update public.concierge_shifts set ended_at = now() where concierge_id = p_id and ended_at is null;
  end if;
end;
$$;

-- * Dar de baja o reactivar. De baja, sus turnos abiertos se cierran.
create function public.set_concierge_active(p_id uuid, p_active boolean) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform public.assert_can_manage_concierges();
  update public.concierges set status = case when p_active then 'approved' else 'inactive' end
  where id = p_id and community_id = public.current_community_id()
    and (
      (p_active and status in ('inactive', 'rejected'))
      or (not p_active and status in ('approved', 'pending'))
    );
  if not found then
    raise exception 'Ese conserje ya no existe.' using errcode = 'P0002';
  end if;
  if not p_active then
    update public.concierge_shifts set ended_at = now() where concierge_id = p_id and ended_at is null;
  end if;
end;
$$;

-- * Olvidó su PIN: se borra y lo crea de nuevo la próxima vez que se identifica.
create function public.reset_concierge_pin(p_id uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform public.assert_can_manage_concierges();
  if not exists (select 1 from public.concierges where id = p_id and community_id = public.current_community_id()) then
    raise exception 'Ese conserje ya no existe.' using errcode = 'P0002';
  end if;
  delete from public.concierge_pins where concierge_id = p_id;
end;
$$;

/**
 * * Largo del PIN y horarios de cambio de turno: la administración y el super administrador. Si cambia el largo,
 * * los PIN que había ya no calzan: se borran y cada conserje crea el suyo en su próximo turno.
 */
create function public.set_concierge_settings(p_pin_length integer, p_shift_times time[]) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_community text := public.current_community_id();
begin
  if not public.has_any_role('{admin,superadmin}') then
    raise exception 'Solo la administración cambia la configuración del turno.' using errcode = '42501';
  end if;
  if p_pin_length <> (select concierge_pin_length from public.community_settings where community_id = v_community) then
    delete from public.concierge_pins
    where concierge_id in (select id from public.concierges where community_id = v_community);
  end if;
  update public.community_settings
  set concierge_pin_length = p_pin_length,
      concierge_shift_times = (select array_agg(distinct t order by t) from unnest(p_shift_times) t)
  where community_id = public.current_community_id();
end;
$$;

/**
 * * Acciones de la cuenta de conserjería sin conserje identificado en los últimos días, para que la gestión
 * * vea si la caseta se identifica. Cuenta desde que existe el conserje de turno (antes no había a quién marcar).
 */
create function public.unidentified_concierge_actions(p_days integer) returns integer
language sql stable security definer
set search_path = ''
as $$
  select case when public.can_manage_concierges() then (
    select count(*)::integer
    from public.audit_log a
    join public.people p on p.id = a.actor_person_id
    where a.community_id = public.current_community_id()
      and p.role = 'concierge'
      and a.actor_concierge_id is null
      and a.created_at > now() - make_interval(days => p_days)
      and a.table_name <> 'concierges'
      and a.created_at >= (
        select min(s.started_at) from public.concierge_shifts s where s.community_id = a.community_id
      )
  ) end;
$$;

revoke execute on function public.create_concierge, public.update_concierge, public.review_concierge,
  public.set_concierge_active, public.reset_concierge_pin, public.set_concierge_settings,
  public.unidentified_concierge_actions from public, anon;
grant execute on function public.create_concierge, public.update_concierge, public.review_concierge,
  public.set_concierge_active, public.reset_concierge_pin, public.set_concierge_settings,
  public.unidentified_concierge_actions to authenticated;

-- * Nueva notificación: un reemplazo se registró en la caseta.
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (
  kind in (
    'maintenance-status',
    'maintenance-reply',
    'maintenance-urgent',
    'frequent-requested',
    'frequent-plate-requested',
    'frequent-removed',
    'frequent-plate-removed',
    'frequent-reviewed',
    'reservation-cancelled',
    'secure-login-reset',
    'contact-change',
    'wall-post',
    'cloud-usage',
    'concierge-pending'
  )
);

/**
 * * Plazo: los turnos se borran con la auditoría y los conserjes rechazados o dados de baja, con el plazo de las
 * * personas dadas de baja (sus datos personales: RUT y nombre).
 */
create function public.purge_old_concierge_data() returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  delete from public.concierge_shifts s
  using public.community_settings cs
  where cs.community_id = s.community_id
    and s.started_at < now() - make_interval(months => cs.audit_retention_months);
  perform set_config('app.skip_audit', 'on', true);
  delete from public.concierges c
  using public.community_settings cs
  where cs.community_id = c.community_id
    and c.status in ('rejected', 'inactive')
    and c.updated_at < now() - make_interval(months => cs.inactive_person_retention_months);
  get diagnostics v_count = row_count;
  perform set_config('app.skip_audit', 'off', true);
  return v_count;
end;
$$;

revoke execute on function public.purge_old_concierge_data from public, anon, authenticated;

-- * Semanal, los domingos, como las demás tareas de borrado (ver 20261228000000_weekly_purges.sql).
select cron.schedule('purge-old-concierge-data', '58 4 * * 0', $$select public.purge_old_concierge_data()$$);

-- ! La lista de claves que parten apagadas vive también en optInFeatures (src/lib/features.ts).
create or replace function public.set_toggle_enabled(p_key text, p_enabled boolean) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if p_key = any (
    '{communityCommitteeEdits,committeeVehicles,contactChangeConcierge,loginPasskey,loginTotp,conciergeShift,conciergeCommitteeManage}'::text[]
  ) then
    -- * El ingreso depende del dominio y del panel de Supabase: lo decide quien mantiene la app.
    if p_key in ('loginPasskey', 'loginTotp') and not public.has_any_role('{superadmin}') then
      raise exception 'Solo el super administrador enciende o apaga el ingreso seguro.' using errcode = '42501';
    end if;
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

  -- * Los correos de avisos afectan a todos: los decide la administración, no el comité.
  if p_key = 'emailNotices' and not public.has_any_role('{admin,superadmin}') then
    raise exception 'Solo la administración enciende o apaga los avisos por correo.' using errcode = '42501';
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
