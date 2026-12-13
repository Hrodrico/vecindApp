/**
 * * Mejoras de Encomiendas:
 * * - Cartas certificadas: se registran como importantes y siempre se avisan (tienen plazos).
 * * - Indicaciones del vecino al anunciar lo que espera: recibirla, es importante o no recibirla. Las ve toda la
 * *   caseta, en cualquier turno: antes quedaban en la memoria de quien atendió.
 * * - Aviso a la administración de las que llevan días sin retirar.
 * * - Motivos de cierre: las devoluciones las hace quien compró, no la caseta ni la administración.
 */
alter table public.parcels
  add column letter boolean not null default false,
  -- * Se recuerda todos los días: una carta certificada o lo que el vecino anunció como importante.
  add column important boolean not null default false,
  add column admin_alerted_at timestamptz,
  add constraint parcels_letter_check check (not letter or (important and not fragile and not refrigerated)),
  drop constraint parcels_close_reason_check,
  -- * 'returned' y 'administration' ya no se ofrecen, pero pueden estar en registros anteriores.
  -- * 'refused': no se recibió, a pedido del vecino (refuse_expected_parcel()).
  add constraint parcels_close_reason_check
    check (close_reason in ('moved', 'unclaimed', 'other', 'refused', 'returned', 'administration'));

alter table public.expected_parcels
  add column letter boolean not null default false,
  add column instruction text not null default 'receive' check (instruction in ('receive', 'important', 'reject')),
  -- * Para reconocerla: número de pedido, tienda…
  add column note text check (char_length(btrim(note)) between 1 and 100),
  -- ! Una carta certificada siempre se recibe: rechazarla no detiene sus plazos.
  add constraint expected_parcels_letter_check check (not letter or instruction = 'important');

alter table public.community_settings
  add column parcel_admin_alert_days integer not null default 5
    constraint community_settings_parcel_admin_alert_check check (parcel_admin_alert_days between 1 and 30);

create or replace function public.parcel_notice(p public.parcels) returns jsonb
language sql immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'parcelId', p.id,
    'packages', p.packages,
    'courier', p.courier,
    'courierOther', p.courier_other,
    'refrigerated', p.refrigerated,
    'letter', p.letter,
    'recipientName', case when p.for_holders then p.recipient_name end
  );
$$;

-- ! Con un parámetro más sería otra función con el mismo nombre: se reemplaza la anterior.
drop function public.register_parcel(uuid, uuid, text, integer, text, text, text, boolean, boolean, uuid);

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
  p_expected_id uuid default null,
  p_letter boolean default false
) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  parcel public.parcels;
  v_instruction text;
begin
  perform public.assert_parcel_staff();
  -- * El anuncio que cumple; el de una que no se debía recibir sigue vigente.
  delete from public.expected_parcels
  where id = p_expected_id and unit_id = p_unit_id and person_id = p_recipient_id and instruction <> 'reject'
  returning instruction into v_instruction;
  insert into public.parcels (
    community_id, unit_id, recipient_id, recipient_name, for_holders, packages, courier, courier_other, description,
    fragile, refrigerated, letter, important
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
    p_refrigerated,
    p_letter,
    p_letter or coalesce(v_instruction = 'important', false)
  )
  returning * into parcel;
  perform public.notify_people(
    parcel.community_id, public.parcel_recipients(parcel), 'parcel-arrived', public.parcel_notice(parcel)
  );
  return parcel.id;
end;
$$;

/**
 * * La caseta no recibió una que el vecino pidió rechazar. Solo con su anuncio: sin él se recibe como siempre. Queda en
 * * el historial como cerrada, con la hora y el conserje de turno, y se le avisa a quien lo pidió.
 */
create function public.refuse_expected_parcel(p_expected_id uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  expected public.expected_parcels;
  parcel public.parcels;
begin
  perform public.assert_parcel_staff();
  delete from public.expected_parcels
  where id = p_expected_id and community_id = public.current_community_id() and instruction = 'reject'
  returning * into expected;
  if not found then
    raise exception 'La indicación ya no existe.' using errcode = 'P0002';
  end if;
  insert into public.parcels (
    community_id, unit_id, recipient_id, recipient_name, courier, courier_other, description, status, closed_at,
    close_reason
  )
  select
    expected.community_id, expected.unit_id, pe.id, left(pe.full_name, 80), expected.courier, expected.courier_other,
    expected.note, 'closed', now(), 'refused'
  from public.people pe
  where pe.id = expected.person_id
  returning * into parcel;
  perform public.notify_people(
    parcel.community_id, array[parcel.recipient_id], 'parcel-refused',
    public.parcel_notice(parcel) || jsonb_build_object('note', expected.note)
  );
end;
$$;

/**
 * * Cerrar sin entregar, un caso de borde: la persona ya no vive ahí, nadie la reclamó u otro motivo, que se explica en
 * * la observación. Solo deja el registro: a la empresa de despacho no le avisa la app. Si dijo "No es mío", no se le
 * * avisa.
 */
create or replace function public.close_parcel(p_id uuid, p_reason text, p_note text default null) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  parcel public.parcels;
  v_note text := nullif(btrim(p_note), '');
begin
  perform public.assert_parcel_staff();
  if p_reason is null or p_reason not in ('moved', 'unclaimed', 'other') then
    raise exception 'Elige el motivo.' using errcode = '42501';
  end if;
  if p_reason = 'other' and v_note is null then
    raise exception 'Escribe el motivo en la observación.' using errcode = '42501';
  end if;
  parcel := public.pending_parcel(p_id);
  update public.parcels
  set status = 'closed', closed_at = now(), close_reason = p_reason, close_note = v_note
  where id = p_id;
  -- * Ya no espera en la caseta: sobra el recordatorio.
  perform public.drop_parcel_reminders(p_id);
  if parcel.not_mine_at is null then
    perform public.notify_people(
      parcel.community_id,
      public.parcel_recipients(parcel),
      'parcel-closed',
      public.parcel_notice(parcel) || jsonb_build_object('reason', p_reason, 'note', v_note)
    );
  end if;
end;
$$;

revoke execute on function public.register_parcel, public.refuse_expected_parcel from public, anon;
grant execute on function public.register_parcel, public.refuse_expected_parcel to authenticated;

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
    'parcel-unclaimed'
  )
);

-- * Como antes, pero las importantes se recuerdan todos los días, igual que las refrigeradas.
create or replace function public.remind_parcels() returns integer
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
        >= case when p.refrigerated or p.important then 1 else s.parcel_reminder_days end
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
 * * Avisa a la administración, una sola vez por encomienda, de las que llevan parcel_admin_alert_days días sin retirar
 * * (la persona puede estar de viaje). No la cierra: el paquete sigue en la caseta. Incluye las que esperan revisar el
 * * destinatario, que también se olvidan.
 */
create function public.alert_unclaimed_parcels() returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  item record;
  alerted integer := 0;
begin
  perform set_config('app.skip_audit', 'on', true);
  for item in
    select p.id, p.community_id, p.recipient_name, p.letter, u.label,
      (now() at time zone c.time_zone)::date - (p.received_at at time zone c.time_zone)::date as days
    from public.parcels p
    join public.community_settings s on s.community_id = p.community_id
    join public.communities c on c.id = p.community_id
    join public.units u on u.id = p.unit_id
    where p.status = 'pending'
      and p.admin_alerted_at is null
      and not 'parcels' = any (s.disabled_toggles)
      and (now() at time zone c.time_zone)::date - (p.received_at at time zone c.time_zone)::date
        >= s.parcel_admin_alert_days
  loop
    update public.parcels set admin_alerted_at = now() where id = item.id;
    perform public.notify_people(
      item.community_id,
      array(select id from public.people where community_id = item.community_id and role = 'admin' and active),
      'parcel-unclaimed',
      jsonb_build_object(
        'parcelId', item.id,
        'recipientName', item.recipient_name,
        'unitLabel', item.label,
        'days', item.days,
        'letter', item.letter
      )
    );
    alerted := alerted + 1;
  end loop;
  perform set_config('app.skip_audit', 'off', true);
  return alerted;
end;
$$;

-- * Entregada o cerrada, el aviso a la administración ya no tiene qué resolver.
create function public.drop_unclaimed_notice() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  delete from public.notifications where kind = 'parcel-unclaimed' and data ->> 'parcelId' = new.id::text;
  return null;
end;
$$;

create trigger parcels_drop_unclaimed_notice after update of status on public.parcels
  for each row when (old.status = 'pending' and new.status <> 'pending')
  execute function public.drop_unclaimed_notice();

-- * Las que llevan una indicación se esperan más: una carta certificada puede tardar semanas.
create or replace function public.purge_old_parcels() returns integer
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
  -- ! Los días repiten EXPECTED_PARCEL_DAYS e INSTRUCTION_DAYS de src/lib/parcels.ts (la app deja de mostrarlos; aquí
  -- ! se borran).
  delete from public.expected_parcels
  where expected_on < current_date - case when instruction = 'receive' then 7 else 30 end;
  perform set_config('app.skip_audit', 'off', true);
  return deleted;
end;
$$;

revoke execute on function public.alert_unclaimed_parcels, public.drop_unclaimed_notice from public, anon, authenticated;

-- * Después del recordatorio a los vecinos (13:00 UTC), en la mañana en Chile.
select cron.schedule('alert-unclaimed-parcels', '10 13 * * *', $$select public.alert_unclaimed_parcels()$$);
