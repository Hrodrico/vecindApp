-- * Teléfono opcional de la visita autorizada: la caseta lo recibe ya escrito al registrar el ingreso.
alter table public.visitor_passes add column phone text check (length(phone) between 8 and 20);

/**
 * * Empresas que hacen trabajos en la casa: la vivienda autoriza el primer día con el encargado y hasta 3 patentes,
 * * sin QR. Después nadie sabe cuándo termina la obra, así que la caseta la reconoce en el registro de visitas.
 */
alter table public.visitor_passes
  -- * Con empresa es un servicio; sin ella, una visita.
  add column company text check (length(btrim(company)) between 1 and 60),
  -- * Los demás vehículos de la empresa; el primero va en `plate`.
  add column extra_plates text[] not null default '{}',
  -- * A una empresa la recibe alguien de la casa: la caseta siempre llama.
  add constraint visitor_passes_contractor_call_check check (company is null or not skip_call),
  add constraint visitor_passes_contractor_plates_check check (
    cardinality(extra_plates) = 0
    or (
      company is not null
      and plate is not null
      and cardinality(extra_plates) <= 2
      and array_to_string(extra_plates, ',', '?') ~ '^[A-Z0-9]{4,8}(,[A-Z0-9]{4,8})*$'
    )
  );

-- * De qué empresa viene un servicio: así la caseta encuentra "los de la ampliación" los días siguientes.
alter table public.visitor_entries
  add column company text check (length(btrim(company)) between 1 and 60),
  add constraint visitor_entries_contractor_company_check check (company is null or kind = 'contractor');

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
    'pass-arrived',
    'contractor-authorized'
  )
);

-- ! Lo nuevo va con un valor por defecto: la versión publicada de la app aún llama a la función sin eso.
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
  p_phone text default null,
  p_company text default null,
  p_extra_plates text[] default '{}'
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
    community_id, unit_id, authorized_by, visit_on, first_name, last_name, rut, foreign_id, plate, skip_call,
    phone, company, extra_plates
  ) values (
    v_community, p_unit_id, public.current_person_id(), p_visit_on, p_first_name, p_last_name,
    nullif(p_rut, ''), nullif(p_foreign_id, ''), nullif(p_plate, ''), p_skip_call,
    nullif(p_phone, ''), nullif(btrim(p_company), ''), p_extra_plates
  )
  returning id into v_id;
  -- * Solo para que lo sepa: una empresa no espera su visto bueno.
  if nullif(btrim(p_company), '') is not null then
    perform public.notify_people(
      v_community,
      public.administration_people(v_community),
      'contractor-authorized',
      jsonb_build_object(
        'unitLabel', (select label from public.units where id = p_unit_id),
        'company', btrim(p_company),
        'visitorName', btrim(p_first_name || ' ' || p_last_name),
        'visitOn', p_visit_on
      )
    );
  end if;
  return v_id;
end;
$$;

revoke execute on function public.create_visitor_pass from public, anon;
grant execute on function public.create_visitor_pass to authenticated;

/**
 * * Igual que antes para una visita. Una empresa puede llegar en varios vehículos: su autorización sirve todo ese
 * * día para el encargado o para cualquiera de sus patentes, aunque conduzca otra persona.
 */
create or replace function public.use_visitor_pass() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v public.visitor_passes;
begin
  update public.visitor_passes p
  set used_at = coalesce(p.used_at, now())
  from public.communities c
  where p.id = new.visitor_pass_id
    and c.id = p.community_id
    and p.community_id = new.community_id
    and p.unit_id = new.unit_id
    and p.visit_on = (now() at time zone c.time_zone)::date
    and p.cancelled_at is null
    and (p.used_at is null or p.company is not null)
    and (
      (p.rut is not distinct from new.rut and p.foreign_id is not distinct from new.foreign_id)
      or (p.company is not null and (new.plate = p.plate or new.plate = any (p.extra_plates)))
    )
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
