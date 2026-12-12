/**
 * * Encomiendas (módulo "parcels"): reemplaza el libro de la caseta. Conserjería y administración registran lo que
 * * llega, un registro por destinatario, y su entrega.
 * ! Solo el destinatario ve y recibe el aviso de la suya, nunca el resto de la casa: un regalo dejaría de ser
 * ! sorpresa. Si el nombre no es de nadie de la casa (`for_holders`), la ven sus titulares.
 * * Todo se escribe con funciones (nadie inserta ni edita directo); el RLS solo decide qué ve cada uno.
 */
create table public.parcels (
  id uuid primary key default gen_random_uuid(),
  community_id text not null references public.communities (id) on delete cascade,
  unit_id uuid not null,
  -- * Persona de la casa; null si el nombre no es de nadie de ahí (for_holders) o si ya se borró por plazo.
  recipient_id uuid references public.people (id) on delete set null,
  recipient_name text not null check (char_length(btrim(recipient_name)) between 1 and 80),
  for_holders boolean not null default false,
  packages integer not null default 1 check (packages between 1 and 50),
  -- * Id de config.parcels.couriers, u 'other' con su nombre escrito.
  courier text not null check (char_length(courier) between 1 and 40),
  courier_other text check (char_length(btrim(courier_other)) between 1 and 40),
  description text check (char_length(description) <= 200),
  fragile boolean not null default false,
  refrigerated boolean not null default false,
  -- * Una foto del paquete, opcional. En el bucket "parcels": <community_id>/<parcel_id>/<id>.webp y su miniatura.
  photo_path text unique,
  photo_thumb_path text,
  photo_width integer check (photo_width > 0),
  photo_height integer check (photo_height > 0),
  status text not null default 'pending' check (status in ('pending', 'delivered', 'closed')),
  received_at timestamptz not null default now(),
  received_concierge_id uuid references public.concierges (id) on delete set null,
  -- * "No es mío": la caseta debe revisar el destinatario antes de entregarla.
  not_mine_at timestamptz,
  reminded_at timestamptz,
  -- * Persona de fuera de la casa autorizada a retirar esta encomienda (sirve una vez: solo para esta).
  authorized_name text check (char_length(btrim(authorized_name)) between 1 and 121),
  authorized_rut text check (authorized_rut ~ '^[0-9]{1,8}-[0-9K]$'),
  authorized_foreign_id text check (authorized_foreign_id ~ '^[A-Z0-9]{4,20}$'),
  delivered_at timestamptz,
  -- * Quién la retiró: alguien de la casa (delivered_to_id) o la persona autorizada (solo el nombre).
  delivered_to_id uuid references public.people (id) on delete set null,
  delivered_to_name text,
  delivered_concierge_id uuid references public.concierges (id) on delete set null,
  -- * Aclaración posterior (ej: "Se entregó por error a Casa 14, se recuperó").
  delivery_note text check (char_length(delivery_note) <= 300),
  closed_at timestamptz,
  close_reason text check (close_reason in ('returned', 'moved', 'unclaimed', 'administration')),
  close_note text check (char_length(close_note) <= 300),
  foreign key (community_id, unit_id) references public.units (community_id, id) on delete cascade,
  check ((courier = 'other') = (courier_other is not null)),
  check (not for_holders or recipient_id is null),
  check ((status = 'delivered') = (delivered_at is not null)),
  check ((status = 'delivered') = (delivered_to_name is not null)),
  check ((status = 'closed') = (closed_at is not null)),
  check ((status = 'closed') = (close_reason is not null)),
  check (authorized_name is null or num_nonnulls(authorized_rut, authorized_foreign_id) = 1),
  check (authorized_name is not null or num_nonnulls(authorized_rut, authorized_foreign_id) = 0)
);

create index parcels_pending_idx on public.parcels (community_id, received_at) where status = 'pending';
create index parcels_recipient_idx on public.parcels (recipient_id, received_at desc);
create index parcels_unit_idx on public.parcels (unit_id);

/**
 * * Encomiendas que alguien espera ("Mercado Libre, hoy"): privadas de quien las anuncia. La caseta las ve al
 * * registrar una para esa casa y al registrarla el anuncio se borra.
 */
create table public.expected_parcels (
  id uuid primary key default gen_random_uuid(),
  community_id text not null references public.communities (id) on delete cascade,
  unit_id uuid not null,
  person_id uuid not null references public.people (id) on delete cascade,
  courier text not null check (char_length(courier) between 1 and 40),
  courier_other text check (char_length(btrim(courier_other)) between 1 and 40),
  expected_on date not null,
  foreign key (community_id, unit_id) references public.units (community_id, id) on delete cascade,
  check ((courier = 'other') = (courier_other is not null))
);

create index expected_parcels_unit_idx on public.expected_parcels (unit_id);
create index expected_parcels_person_idx on public.expected_parcels (person_id);

-- * Auditoría igual que el resto de las tablas editables.
do $$
declare
  t text;
begin
  foreach t in array array['parcels', 'expected_parcels'] loop
    execute format(
      'alter table public.%I
         add column created_at timestamptz not null default now(),
         add column created_by uuid,
         add column updated_at timestamptz not null default now(),
         add column updated_by uuid',
      t
    );
    execute format(
      'create trigger %I before insert or update on public.%I for each row execute function public.set_audit_fields()',
      t || '_audit_fields', t
    );
    execute format(
      'create trigger %I after insert or update or delete on public.%I for each row execute function public.write_audit_log()',
      t || '_audit_log', t
    );
  end loop;
end;
$$;

alter table public.parcels enable row level security;
alter table public.expected_parcels enable row level security;

create policy "el destinatario y el personal ven las encomiendas" on public.parcels
  for select to authenticated
  using (
    community_id = (select public.current_community_id())
    and (
      (select public.has_any_role('{concierge,admin,superadmin}'))
      or recipient_id = (select public.current_person_id())
      or (for_holders and (select public.is_unit_holder(unit_id)))
    )
  );

create policy "quien la anuncia y el personal ven las esperadas" on public.expected_parcels
  for select to authenticated
  using (
    community_id = (select public.current_community_id())
    and (
      person_id = (select public.current_person_id())
      or (select public.has_any_role('{concierge,admin,superadmin}'))
    )
  );
create policy "cada persona anuncia las suyas" on public.expected_parcels
  for insert to authenticated
  with check (
    community_id = (select public.current_community_id())
    and person_id = (select public.current_person_id())
    and (select public.is_unit_member(unit_id))
  );
create policy "cada persona borra las que anunció" on public.expected_parcels
  for delete to authenticated
  using (person_id = (select public.current_person_id()));

revoke all on public.parcels, public.expected_parcels from anon, authenticated;
grant select on public.parcels to authenticated;
grant select, insert, delete on public.expected_parcels to authenticated;

-- * Conserje de turno que la recibió y que la entregó, como en las visitas.
create function public.set_parcel_concierge() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.received_concierge_id := public.current_concierge_id();
  elsif old.status = 'pending' and new.status = 'delivered' then
    new.delivered_concierge_id := public.current_concierge_id();
  end if;
  return new;
end;
$$;

create trigger parcels_concierge before insert or update on public.parcels
  for each row execute function public.set_parcel_concierge();

-- * A quién se avisa: el destinatario o, si el nombre no es de la casa, sus titulares.
create function public.parcel_recipients(p public.parcels) returns uuid[]
language sql stable security definer
set search_path = ''
as $$
  select case
    when not p.for_holders then array_remove(array[p.recipient_id], null)
    else array(
      select m.person_id
      from public.unit_members m
      join public.people pe on pe.id = m.person_id and pe.active
      where m.unit_id = p.unit_id and m.relation in ('owner', 'owner_spouse', 'tenant')
    )
  end;
$$;

-- * Lo que lleva cada aviso; el nombre, solo si no es de la casa (a su dueño le sobra el suyo).
create function public.parcel_notice(p public.parcels) returns jsonb
language sql immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'parcelId', p.id,
    'packages', p.packages,
    'courier', p.courier,
    'courierOther', p.courier_other,
    'refrigerated', p.refrigerated,
    'recipientName', case when p.for_holders then p.recipient_name end
  );
$$;

-- * Quita el recordatorio de la campana: se repite cada día y solo interesa el último.
create function public.drop_parcel_reminders(p_id uuid) returns void
language sql security definer
set search_path = ''
as $$
  delete from public.notifications where kind = 'parcel-reminder' and data ->> 'parcelId' = p_id::text;
$$;

-- * La encomienda, bloqueada para cambiarla; exige que siga por entregar.
create function public.pending_parcel(p_id uuid) returns public.parcels
language plpgsql security definer
set search_path = ''
as $$
declare
  parcel public.parcels;
begin
  select * into parcel from public.parcels
  where id = p_id and community_id = public.current_community_id()
  for update;
  if not found then
    raise exception 'La encomienda no existe.' using errcode = 'P0002';
  end if;
  if parcel.status <> 'pending' then
    raise exception 'La encomienda ya no está por entregar.' using errcode = '42501';
  end if;
  return parcel;
end;
$$;

create function public.assert_parcel_staff() returns void
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not public.has_any_role('{concierge,admin,superadmin}') then
    raise exception 'Solo la conserjería o la administración gestionan las encomiendas.' using errcode = '42501';
  end if;
end;
$$;

-- * El nombre del destinatario: el de la persona (que debe vivir en la casa) o el escrito.
create function public.parcel_recipient_name(p_unit_id uuid, p_recipient_id uuid, p_recipient_name text) returns text
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  if not exists (
    select 1 from public.units where id = p_unit_id and community_id = public.current_community_id()
  ) then
    raise exception 'La vivienda no existe.' using errcode = 'P0002';
  end if;
  if p_recipient_id is null then
    return btrim(p_recipient_name);
  end if;
  select left(pe.full_name, 80) into v_name
  from public.people pe
  join public.unit_members m on m.person_id = pe.id and m.unit_id = p_unit_id
  where pe.id = p_recipient_id and pe.active;
  if v_name is null then
    raise exception 'El destinatario no vive en esa casa.' using errcode = '42501';
  end if;
  return v_name;
end;
$$;

revoke execute on function public.set_parcel_concierge, public.parcel_recipients, public.parcel_notice,
  public.pending_parcel, public.assert_parcel_staff, public.parcel_recipient_name from public, anon, authenticated;

-- * Registra la encomienda y avisa al destinatario. Con p_expected_id, borra el anuncio que cumplió.
create function public.register_parcel(
  p_unit_id uuid,
  p_recipient_id uuid,
  p_recipient_name text,
  p_packages integer,
  p_courier text,
  p_courier_other text,
  p_description text,
  p_fragile boolean,
  p_refrigerated boolean,
  p_expected_id uuid default null
) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  parcel public.parcels;
begin
  perform public.assert_parcel_staff();
  insert into public.parcels (
    community_id, unit_id, recipient_id, recipient_name, for_holders, packages, courier, courier_other, description,
    fragile, refrigerated
  )
  values (
    public.current_community_id(),
    p_unit_id,
    p_recipient_id,
    public.parcel_recipient_name(p_unit_id, p_recipient_id, p_recipient_name),
    p_recipient_id is null,
    p_packages,
    p_courier,
    nullif(btrim(p_courier_other), ''),
    nullif(btrim(p_description), ''),
    p_fragile,
    p_refrigerated
  )
  returning * into parcel;
  delete from public.expected_parcels
  where id = p_expected_id and unit_id = p_unit_id and person_id = p_recipient_id;
  perform public.notify_people(
    parcel.community_id, public.parcel_recipients(parcel), 'parcel-arrived', public.parcel_notice(parcel)
  );
  return parcel.id;
end;
$$;

-- * La foto llega después del registro (ya subida al bucket); la app valida su contenido.
create function public.set_parcel_photo(p_id uuid, p_path text, p_thumb_path text, p_width integer, p_height integer)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  parcel public.parcels;
  v_folder text;
begin
  perform public.assert_parcel_staff();
  parcel := public.pending_parcel(p_id);
  v_folder := parcel.community_id || '/' || parcel.id || '/';
  if not starts_with(p_path, v_folder) or not starts_with(coalesce(p_thumb_path, v_folder), v_folder) then
    raise exception 'La foto no es de esta encomienda.' using errcode = '42501';
  end if;
  update public.parcels
  set photo_path = p_path, photo_thumb_path = p_thumb_path, photo_width = p_width, photo_height = p_height
  where id = p_id;
end;
$$;

/**
 * * Corrige la casa o el destinatario (error del conserje o de la dirección de la compra) mientras no se haya
 * * entregado. A quien no era, su aviso pasa a decir que no era para él; al correcto le llega el suyo. Con los
 * * mismos datos, confirma que el destinatario está bien (ej: marcó "No es mío" por error).
 */
create function public.correct_parcel(p_id uuid, p_unit_id uuid, p_recipient_id uuid, p_recipient_name text)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  parcel public.parcels;
  v_before uuid[];
  v_after uuid[];
begin
  perform public.assert_parcel_staff();
  parcel := public.pending_parcel(p_id);
  v_before := public.parcel_recipients(parcel);
  update public.parcels
  set unit_id = p_unit_id,
      recipient_id = p_recipient_id,
      recipient_name = public.parcel_recipient_name(p_unit_id, p_recipient_id, p_recipient_name),
      for_holders = p_recipient_id is null,
      not_mine_at = null
  where id = p_id
  returning * into parcel;
  v_after := public.parcel_recipients(parcel);

  -- * Otro destinatario: la autorización y el recordatorio eran del anterior.
  if not (v_before @> v_after and v_after @> v_before) then
    update public.parcels
    set authorized_name = null, authorized_rut = null, authorized_foreign_id = null, reminded_at = null
    where id = p_id;
  end if;
  update public.notifications
  set data = data || '{"resolved": "not-yours"}'
  where kind in ('parcel-arrived', 'parcel-reminder')
    and data ->> 'parcelId' = p_id::text
    and not person_id = any (v_after);
  perform public.notify_people(
    parcel.community_id,
    array(select person from unnest(v_after) person where not person = any (v_before)),
    'parcel-arrived',
    public.parcel_notice(parcel)
  );
end;
$$;

-- * La encomienda por entregar, si es de quien llama (el destinatario, o un titular si el nombre no es de la casa).
create function public.own_pending_parcel(p_id uuid) returns public.parcels
language plpgsql security definer
set search_path = ''
as $$
declare
  parcel public.parcels;
begin
  parcel := public.pending_parcel(p_id);
  if public.current_person_id() is null
    or not public.current_person_id() = any (public.parcel_recipients(parcel)) then
    raise exception 'Esta encomienda no es tuya.' using errcode = '42501';
  end if;
  return parcel;
end;
$$;

revoke execute on function public.own_pending_parcel from public, anon, authenticated;

-- * "No es mío": la caseta recibe un aviso y la revisa antes de entregarla.
create function public.reject_parcel(p_id uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  parcel public.parcels;
begin
  parcel := public.own_pending_parcel(p_id);
  if parcel.not_mine_at is not null then
    return;
  end if;
  update public.parcels
  set not_mine_at = now(), authorized_name = null, authorized_rut = null, authorized_foreign_id = null
  where id = p_id;
  perform public.notify_people(
    parcel.community_id,
    array(select id from public.people where community_id = parcel.community_id and role = 'concierge' and active),
    'parcel-not-mine',
    jsonb_build_object(
      'parcelId', parcel.id,
      'recipientName', parcel.recipient_name,
      'unitLabel', (select label from public.units where id = parcel.unit_id)
    )
  );
end;
$$;

-- * Autoriza a alguien de fuera de la casa a retirar esta encomienda (reemplaza al anterior); sin nombre, lo quita.
create function public.authorize_parcel(p_id uuid, p_name text, p_rut text, p_foreign_id text) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  parcel public.parcels;
begin
  parcel := public.own_pending_parcel(p_id);
  if parcel.not_mine_at is not null then
    raise exception 'La conserjería está revisando para quién es esta encomienda.' using errcode = '42501';
  end if;
  update public.parcels
  set authorized_name = nullif(btrim(p_name), ''),
      authorized_rut = nullif(p_rut, ''),
      authorized_foreign_id = nullif(p_foreign_id, '')
  where id = p_id;
end;
$$;

/**
 * * Entrega: la retira cualquiera de la casa (o el destinatario, si se mudó) o, sin p_person_id, la persona
 * * autorizada. A quien corresponda se le avisa quién la retiró, salvo que haya sido él mismo.
 */
create function public.deliver_parcel(p_id uuid, p_person_id uuid default null) returns void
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
        or exists (select 1 from public.unit_members m where m.person_id = pe.id and m.unit_id = parcel.unit_id)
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

-- * Nota a una entrega ya hecha (ej: se entregó a la casa equivocada y se recuperó): el registro no se rehace.
create function public.note_parcel_delivery(p_id uuid, p_note text) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform public.assert_parcel_staff();
  update public.parcels
  set delivery_note = nullif(btrim(p_note), '')
  where id = p_id and community_id = public.current_community_id() and status = 'delivered';
  if not found then
    raise exception 'La encomienda no existe o no se ha entregado.' using errcode = 'P0002';
  end if;
end;
$$;

/**
 * * Cerrar sin entregar: se devolvió, la persona ya no vive ahí, nadie la reclamó o la verá la administración.
 * * Solo deja el registro: a la empresa de despacho no le avisa la app. Si dijo "No es mío", no se le avisa.
 */
create function public.close_parcel(p_id uuid, p_reason text, p_note text default null) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  parcel public.parcels;
begin
  perform public.assert_parcel_staff();
  parcel := public.pending_parcel(p_id);
  update public.parcels
  set status = 'closed', closed_at = now(), close_reason = p_reason, close_note = nullif(btrim(p_note), '')
  where id = p_id;
  -- * Ya no espera en la caseta: sobra el recordatorio.
  perform public.drop_parcel_reminders(p_id);
  if parcel.not_mine_at is null then
    perform public.notify_people(
      parcel.community_id,
      public.parcel_recipients(parcel),
      'parcel-closed',
      public.parcel_notice(parcel) || jsonb_build_object('reason', p_reason, 'note', nullif(btrim(p_note), ''))
    );
  end if;
end;
$$;

revoke execute on function public.register_parcel, public.set_parcel_photo, public.correct_parcel,
  public.reject_parcel, public.authorize_parcel, public.deliver_parcel, public.note_parcel_delivery,
  public.close_parcel from public, anon;
grant execute on function public.register_parcel, public.set_parcel_photo, public.correct_parcel,
  public.reject_parcel, public.authorize_parcel, public.deliver_parcel, public.note_parcel_delivery,
  public.close_parcel to authenticated;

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
    'parcel-not-mine'
  )
);

-- * Cada cuántos días se recuerda una sin retirar (lo elige la administración) y plazo de las ya cerradas.
alter table public.community_settings
  add column parcel_reminder_days integer not null default 1
    constraint community_settings_parcel_reminder_check check (parcel_reminder_days between 1 and 7),
  add column parcel_retention_months integer not null default 6
    constraint community_settings_parcel_retention_check check (parcel_retention_months in (3, 6, 12));

/**
 * * Recordatorio desde el día siguiente a la llegada y hasta que se retire, cada parcel_reminder_days (una
 * * refrigerada, todos los días). Reemplaza al anterior, para no llenar la campana. No recuerda con el módulo apagado
 * * ni las que esperan revisar el destinatario. Cuenta días del calendario del condominio, no horas: pg_cron no corre
 * * siempre en el mismo segundo y se saltaría un día.
 */
create function public.remind_parcels() returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  parcel public.parcels;
  reminded integer := 0;
begin
  -- * Marcar el recordatorio no es una acción de una persona: no va a la auditoría.
  perform set_config('app.skip_audit', 'on', true);
  for parcel in
    select p.*
    from public.parcels p
    join public.community_settings s on s.community_id = p.community_id
    join public.communities c on c.id = p.community_id
    where p.status = 'pending'
      and p.not_mine_at is null
      and not 'parcels' = any (s.disabled_toggles)
      and (now() at time zone c.time_zone)::date
        - (coalesce(p.reminded_at, p.received_at) at time zone c.time_zone)::date
        >= case when p.refrigerated then 1 else s.parcel_reminder_days end
  loop
    update public.parcels set reminded_at = now() where id = parcel.id;
    perform public.drop_parcel_reminders(parcel.id);
    perform public.notify_people(
      parcel.community_id,
      public.parcel_recipients(parcel),
      'parcel-reminder',
      public.parcel_notice(parcel) || jsonb_build_object('receivedAt', parcel.received_at)
    );
    reminded := reminded + 1;
  end loop;
  perform set_config('app.skip_audit', 'off', true);
  return reminded;
end;
$$;

/**
 * * Borra las entregadas o cerradas pasado su plazo (las que siguen por entregar, no) y los anuncios vencidos. Sus
 * * fotos quedan sin registro y las borra el cron mensual de la app (orphan_photo_files()).
 */
create function public.purge_old_parcels() returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  deleted integer;
begin
  perform set_config('app.skip_audit', 'on', true);
  delete from public.parcels p
  using public.community_settings s
  where s.community_id = p.community_id
    and coalesce(p.delivered_at, p.closed_at) < now() - make_interval(months => s.parcel_retention_months);
  get diagnostics deleted = row_count;
  -- ! Los días repiten EXPECTED_PARCEL_DAYS de src/lib/parcels.ts (la app deja de mostrarlos; aquí se borran).
  delete from public.expected_parcels where expected_on < current_date - 7;
  perform set_config('app.skip_audit', 'off', true);
  return deleted;
end;
$$;

revoke execute on function public.remind_parcels, public.purge_old_parcels, public.drop_parcel_reminders from public, anon, authenticated;

-- * 13:00 UTC: en la mañana en Chile. El borrado, los domingos, como los demás.
select cron.schedule('remind-parcels', '0 13 * * *', $$select public.remind_parcels()$$);
select cron.schedule('purge-old-parcels', '5 5 * * 0', $$select public.purge_old_parcels()$$);

/**
 * * Fotos en un bucket privado propio. A diferencia de los otros, el archivo lo lee solo quien puede ver la
 * * encomienda (el RLS de parcels aplica dentro del exists).
 */
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('parcels', 'parcels', false, 2097152, '{image/webp,image/jpeg}')
on conflict (id) do nothing;

create policy "quien ve la encomienda ve su foto" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'parcels'
    and exists (select 1 from public.parcels p where p.id::text = (storage.foldername(name))[2])
  );
create policy "el personal sube fotos de encomiendas" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'parcels'
    and (storage.foldername(name))[1] = (select public.current_community_id())
    and (select public.has_any_role('{concierge,admin,superadmin}'))
  );
create policy "el personal borra fotos de encomiendas" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'parcels'
    and (storage.foldername(name))[1] = (select public.current_community_id())
    and (select public.has_any_role('{concierge,admin,superadmin}'))
  );

-- * Los archivos sin registro también se buscan en el bucket de encomiendas.
create or replace function public.orphan_photo_files(p_limit integer default 500)
returns table (bucket_id text, name text)
language sql stable security definer
set search_path = ''
as $$
  select o.bucket_id, o.name
  from storage.objects o
  where o.bucket_id in ('wall', 'maintenance', 'pets', 'parcels')
    and o.created_at < now() - interval '1 day'
    and not exists (
      select 1 from public.wall_photos w where w.storage_path = o.name or w.thumb_path = o.name
    )
    and not exists (
      select 1 from public.maintenance_photos m where m.storage_path = o.name or m.thumb_path = o.name
    )
    and not exists (
      select 1 from public.pet_photos p where p.storage_path = o.name or p.thumb_path = o.name
    )
    and not exists (
      select 1 from public.parcels e where e.photo_path = o.name or e.photo_thumb_path = o.name
    )
  order by o.created_at
  limit p_limit;
$$;

-- * El espacio usado suma las fotos de encomiendas (cambia lo que devuelve: se recrea).
drop function public.cloud_usage();
create function public.cloud_usage()
returns table (
  database_bytes bigint, wall_bytes bigint, maintenance_bytes bigint, pets_bytes bigint, parcels_bytes bigint
)
language sql stable security definer
set search_path = ''
as $$
  select
    pg_database_size(current_database()),
    coalesce(sum((o.metadata ->> 'size')::bigint) filter (where o.bucket_id = 'wall'), 0)::bigint,
    coalesce(sum((o.metadata ->> 'size')::bigint) filter (where o.bucket_id = 'maintenance'), 0)::bigint,
    coalesce(sum((o.metadata ->> 'size')::bigint) filter (where o.bucket_id = 'pets'), 0)::bigint,
    coalesce(sum((o.metadata ->> 'size')::bigint) filter (where o.bucket_id = 'parcels'), 0)::bigint
  from storage.objects o
  where (select public.has_any_role('{superadmin}'))
    and o.bucket_id in ('wall', 'maintenance', 'pets', 'parcels')
    and (storage.foldername(o.name))[1] = (select public.current_community_id())
  having (select public.has_any_role('{superadmin}'));
$$;

revoke execute on function public.cloud_usage from public, anon;
grant execute on function public.cloud_usage to authenticated;

-- * El aviso del 80 % también cuenta las fotos de encomiendas.
create or replace function public.check_cloud_usage() returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  s record;
  v_database numeric := pg_database_size(current_database());
  v_photos numeric;
  v_database_percent numeric;
  v_photos_percent numeric;
  warned integer := 0;
begin
  for s in select community_id, cloud_warning_sent from public.community_settings loop
    select coalesce(sum((o.metadata ->> 'size')::bigint), 0) into v_photos
    from storage.objects o
    where o.bucket_id in ('wall', 'maintenance', 'pets', 'parcels')
      and (storage.foldername(o.name))[1] = s.community_id;
    v_database_percent := round(v_database / 500000000 * 100, 1);
    v_photos_percent := round(v_photos / 1000000000 * 100, 1);

    if v_database_percent >= 80 or v_photos_percent >= 80 then
      if not s.cloud_warning_sent then
        perform public.notify_people(
          s.community_id,
          array(select id from public.people where community_id = s.community_id and role = 'superadmin' and active),
          'cloud-usage',
          jsonb_build_object('databasePercent', v_database_percent, 'photosPercent', v_photos_percent)
        );
        update public.community_settings set cloud_warning_sent = true where community_id = s.community_id;
        warned := warned + 1;
      end if;
    elsif s.cloud_warning_sent then
      update public.community_settings set cloud_warning_sent = false where community_id = s.community_id;
    end if;
  end loop;
  return warned;
end;
$$;

-- * Igual que antes, más los nombres que copian las encomiendas.
create or replace function public.purge_inactive_people() returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  ids uuid[];
begin
  select coalesce(array_agg(p.id), '{}') into ids
  from public.people p
  join public.community_settings s on s.community_id = p.community_id
  where not p.active
    and p.deactivated_at < now() - make_interval(months => s.inactive_person_retention_months);
  if cardinality(ids) = 0 then
    return 0;
  end if;

  -- * El borrado por plazo no es una acción de una persona y no debe copiar sus datos a la auditoría.
  perform set_config('app.skip_audit', 'on', true);
  update public.wall_posts set author_name = 'Ex residente', author_unit_id = null, author_unit_label = null
    where author_id = any (ids);
  update public.wall_comments set author_name = 'Ex residente', author_unit_id = null, author_unit_label = null
    where author_id = any (ids);
  update public.maintenance_comments set author_name = 'Ex residente'
    where author_id = any (ids) and author_name is not null;
  update public.maintenance_updates set author_name = 'Ex residente'
    where author_id = any (ids) and author_name is not null;
  update public.parcels set recipient_name = 'Ex residente' where recipient_id = any (ids);
  update public.parcels set delivered_to_name = 'Ex residente' where delivered_to_id = any (ids);
  delete from auth.users u using public.people p where p.id = any (ids) and u.id = p.auth_user_id;
  delete from public.people where id = any (ids);
  perform set_config('app.skip_audit', 'off', true);
  return cardinality(ids);
end;
$$;
