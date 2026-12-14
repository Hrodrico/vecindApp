/**
 * * Acceso previo: la vivienda autoriza antes a una visita y le envía un QR. El QR no da el paso: le evita al
 * * conserje escribir los datos antes de llamar a la casa. Nombre, documento y patente son los del conductor (los
 * * acompañantes no se registran) y sirve una sola vez, el día elegido.
 * * Autorizan los titulares (propietario, cónyuge o arrendatario), sin visto bueno de la administración.
 */
create table public.visitor_passes (
  -- * Es lo único que lleva el QR: al azar y sin datos de nadie. Solo el personal lo puede leer.
  id uuid primary key default gen_random_uuid(),
  community_id text not null,
  unit_id uuid not null,
  -- * Quién la autorizó: es a quien llama la caseta.
  authorized_by uuid references public.people (id) on delete set null,
  -- * Día en que sirve, en la zona horaria del condominio.
  visit_on date not null,
  first_name text not null check (length(trim(first_name)) > 0),
  last_name text not null check (length(trim(last_name)) > 0),
  rut text check (rut ~ '^[0-9]{1,8}-[0-9K]$'),
  foreign_id text check (foreign_id ~ '^[A-Z0-9]{4,20}$'),
  -- * null: no viene en vehículo.
  plate text check (plate ~ '^[A-Z0-9]{4,8}$'),
  -- * La vivienda pidió que no la llamen y asume el riesgo (ej: un cumpleaños).
  skip_call boolean not null default false,
  used_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  check ((rut is null) <> (foreign_id is null)),
  foreign key (community_id, unit_id) references public.units (community_id, id) on delete cascade
);

-- * La misma persona, una vez por día y vivienda. Si ya entró o se anuló, se puede autorizar de nuevo.
create unique index visitor_passes_rut_key on public.visitor_passes (unit_id, visit_on, rut)
  where rut is not null and used_at is null and cancelled_at is null;
create unique index visitor_passes_foreign_id_key on public.visitor_passes (unit_id, visit_on, foreign_id)
  where foreign_id is not null and used_at is null and cancelled_at is null;
create index visitor_passes_day_idx on public.visitor_passes (community_id, visit_on);
create index visitor_passes_authorized_by_idx on public.visitor_passes (authorized_by);

-- * Ingreso con autorización previa (en la lista se marca "Autorizada").
alter table public.visitor_entries
  add column visitor_pass_id uuid references public.visitor_passes (id) on delete set null;
create index visitor_entries_pass_idx on public.visitor_entries (visitor_pass_id) where visitor_pass_id is not null;

create trigger visitor_passes_audit_fields before insert or update on public.visitor_passes
  for each row execute function public.set_audit_fields();
create trigger visitor_passes_audit_log after insert or update or delete on public.visitor_passes
  for each row execute function public.write_audit_log();

alter table public.visitor_passes enable row level security;

-- ! Datos de personas externas: los titulares ven las de su vivienda y el personal, todas. El resto de la casa no
-- ! (puede ser una sorpresa) ni el comité.
create policy "los titulares y el personal ven las autorizaciones" on public.visitor_passes
  for select to authenticated
  using (
    (select public.is_unit_holder(unit_id))
    or (
      community_id = (select public.current_community_id())
      and (select public.has_any_role('{concierge,admin,superadmin}'))
    )
  );

-- * Se escriben solo con las funciones de abajo.
revoke all on public.visitor_passes from anon, authenticated;
grant select on public.visitor_passes to authenticated;

-- * Deben coincidir con MAX_PASS_DAYS y MAX_ACTIVE_PASSES en src/lib/visitor-passes.ts.
create function public.create_visitor_pass(
  p_unit_id uuid,
  p_visit_on date,
  p_first_name text,
  p_last_name text,
  p_rut text,
  p_foreign_id text,
  p_plate text,
  p_skip_call boolean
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
    community_id, unit_id, authorized_by, visit_on, first_name, last_name, rut, foreign_id, plate, skip_call
  ) values (
    v_community, p_unit_id, public.current_person_id(), p_visit_on, p_first_name, p_last_name,
    nullif(p_rut, ''), nullif(p_foreign_id, ''), nullif(p_plate, ''), p_skip_call
  )
  returning id into v_id;
  return v_id;
end;
$$;

create function public.cancel_visitor_pass(p_id uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v public.visitor_passes;
begin
  select * into v from public.visitor_passes where id = p_id for update;
  if not found or not public.is_unit_holder(v.unit_id) then
    raise exception 'Solo el propietario, su cónyuge o el arrendatario anulan esta autorización.' using errcode = '42501';
  end if;
  if v.used_at is not null or v.cancelled_at is not null then
    raise exception 'Esa autorización ya se usó o se anuló.' using errcode = '23514';
  end if;
  update public.visitor_passes set cancelled_at = now() where id = p_id;
end;
$$;

revoke execute on function public.create_visitor_pass, public.cancel_visitor_pass from public, anon;
grant execute on function public.create_visitor_pass, public.cancel_visitor_pass to authenticated;

/**
 * * Registrar el ingreso usa la autorización, en el mismo paso: una sola vez, de esa vivienda, de esa persona y en
 * * su día. Si la vivienda pidió que no la llamen, a quien la autorizó le llega el aviso de que entró; si la
 * * llamaron, ya lo sabe. Una visita frecuente tiene su propio aviso.
 */
create function public.use_visitor_pass() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v public.visitor_passes;
begin
  update public.visitor_passes p
  set used_at = now()
  from public.communities c
  where p.id = new.visitor_pass_id
    and c.id = p.community_id
    and p.community_id = new.community_id
    and p.unit_id = new.unit_id
    and p.rut is not distinct from new.rut
    and p.foreign_id is not distinct from new.foreign_id
    and p.visit_on = (now() at time zone c.time_zone)::date
    and p.used_at is null
    and p.cancelled_at is null
  returning p.* into v;
  if not found then
    raise exception 'Esa autorización no sirve para este ingreso.' using errcode = '23514';
  end if;
  if v.skip_call and new.frequent_visitor_id is null then
    perform public.notify_people(
      new.community_id,
      array[v.authorized_by],
      'pass-arrived',
      jsonb_build_object(
        'visitorName', btrim(new.first_name || ' ' || coalesce(new.last_name, '')),
        'unitLabel', (select label from public.units where id = new.unit_id)
      )
    );
  end if;
  return null;
end;
$$;

create trigger use_visitor_pass after insert on public.visitor_entries
  for each row when (new.visitor_pass_id is not null)
  execute function public.use_visitor_pass();

-- * Quien deja la vivienda deja de dar acceso: sus autorizaciones por usar se anulan, como sus visitas frecuentes.
create function public.cancel_visitor_passes_of(p_person_id uuid, p_unit_id uuid) returns void
language sql security definer
set search_path = ''
as $$
  update public.visitor_passes
  set cancelled_at = now()
  where authorized_by = p_person_id
    and (p_unit_id is null or unit_id = p_unit_id)
    and used_at is null
    and cancelled_at is null;
$$;

create or replace function public.on_unit_member_left() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' or new.unit_id <> old.unit_id or new.person_id <> old.person_id then
    perform public.remove_frequent_visitors_of(old.person_id, old.unit_id);
    perform public.cancel_visitor_passes_of(old.person_id, old.unit_id);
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
  end if;
  return null;
end;
$$;

-- * La que se usó vive lo mismo que el registro de visitas; la que no, 30 días: ya no sirve para nada.
create function public.purge_old_visitor_passes() returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  deleted integer;
begin
  -- * El borrado por plazo no es una acción de una persona: no se registra en la auditoría.
  perform set_config('app.skip_audit', 'on', true);
  delete from public.visitor_passes p
  using public.community_settings s
  where s.community_id = p.community_id
    and p.visit_on < case
      when p.used_at is null then current_date - 30
      else (now() - make_interval(months => s.visitor_retention_months))::date
    end;
  get diagnostics deleted = row_count;
  perform set_config('app.skip_audit', 'off', true);
  return deleted;
end;
$$;

-- ! Solo las corre el sistema, nunca un usuario.
revoke execute on function public.use_visitor_pass, public.cancel_visitor_passes_of, public.purge_old_visitor_passes
  from public, anon, authenticated;

select cron.schedule('purge-old-visitor-passes', '42 4 * * 0', $$select public.purge_old_visitor_passes()$$);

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
    'concierge-pending',
    'pet-lost',
    'pet-found',
    'parcel-arrived',
    'parcel-reminder',
    'parcel-picked-up',
    'parcel-closed',
    'parcel-not-mine',
    'parcel-refused',
    'parcel-unclaimed',
    'frequent-arrived',
    'pass-arrived'
  )
);

create or replace function public.is_push_kind(p_kind text) returns boolean
language sql immutable
set search_path = ''
as $$
  select p_kind like 'parcel-%' or p_kind in ('pet-lost', 'pet-found', 'frequent-arrived', 'pass-arrived');
$$;
