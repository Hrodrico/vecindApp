/**
 * * Notificaciones en la app (la campana del header): los mismos avisos que antes llegaban solo por correo, más
 * * las publicaciones del muro con "Avisar a todos" y el aviso de espacio al super administrador.
 * * Las crea la base con triggers en cada evento, nunca la app: así nadie fabrica una para otra persona.
 * * Se guarda solo el tipo y sus datos; la app arma el texto (src/lib/app-notifications.ts), un solo lugar.
 * * Cada persona lee y marca como leídas solo las suyas. No van a la auditoría (como los me gusta): son
 * * avisos del sistema, y se borran pasado notification_retention_months (3, 6 o 12; 6 por defecto).
 */
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  community_id text not null references public.communities (id) on delete cascade,
  person_id uuid not null references public.people (id) on delete cascade,
  kind text not null check (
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
      'cloud-usage'
    )
  ),
  data jsonb not null default '{}',
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index notifications_person_idx on public.notifications (person_id, created_at desc);
create index notifications_unread_idx on public.notifications (person_id) where read_at is null;

alter table public.notifications enable row level security;

create policy "cada persona ve sus notificaciones" on public.notifications
  for select to authenticated
  using (person_id = (select public.current_person_id()));
create policy "cada persona marca sus notificaciones" on public.notifications
  for update to authenticated
  using (person_id = (select public.current_person_id()))
  with check (person_id = (select public.current_person_id()));

-- ! Solo leer y marcar como leída: nadie crea ni borra notificaciones desde la API (Supabase da todo por defecto).
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

-- * Plazo propio: las notificaciones se acumulan rápido y no sirven pasado un tiempo (la app repite las opciones).
alter table public.community_settings
  add column notification_retention_months integer not null default 6
    constraint community_settings_notification_retention_check
    check (notification_retention_months in (3, 6, 12));

/**
 * * Cada persona puede silenciar los avisos del muro (en Mi Perfil); los demás son sobre lo suyo y siempre llegan.
 * * Tabla aparte y no una columna de people: la persona no edita su fila (y la del personal solo la toca el
 * * super administrador), y una preferencia no necesita ir a la auditoría. Sin fila, recibe todo.
 */
create table public.notification_settings (
  person_id uuid primary key references public.people (id) on delete cascade,
  community_id text not null references public.communities (id) on delete cascade,
  wall boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.notification_settings enable row level security;

create policy "cada persona ve sus preferencias de avisos" on public.notification_settings
  for select to authenticated
  using (person_id = (select public.current_person_id()));

-- * Se escriben solo con set_own_wall_notifications().
revoke all on public.notification_settings from anon, authenticated;
grant select on public.notification_settings to authenticated;

-- * Quien publica decide si la publicación avisa a todos ("Avisar a todos", marcada por defecto).
alter table public.wall_posts add column notify boolean not null default true;

-- * Si ya se avisó que el espacio pasó el 80 % (para avisar una vez, y de nuevo solo si baja y vuelve a subir).
alter table public.community_settings add column cloud_warning_sent boolean not null default false;

-- * El interruptor "Correos de mantención" se reemplaza por "Avisos por correo", general y encendido por defecto.
update public.community_settings set disabled_toggles = array_remove(disabled_toggles, 'maintenanceEmails');

create function public.notify_people(p_community text, p_people uuid[], p_kind text, p_data jsonb) returns void
language sql security definer
set search_path = ''
as $$
  insert into public.notifications (community_id, person_id, kind, data)
  select p_community, person, p_kind, p_data
  from (select distinct unnest(p_people) as person) recipients
  where person is not null and person is distinct from public.current_person_id();
$$;

-- * Las cuentas de administración (las mismas que reciben sus correos: maintenance_alert_emails).
create function public.administration_people(p_community text) returns uuid[]
language sql stable security definer
set search_path = ''
as $$
  select coalesce(array_agg(id), '{}') from public.people
  where community_id = p_community and role = 'admin' and active;
$$;

-- * ¿Quien hace el cambio es de la administración? Lo que hace ella misma no se le avisa.
create function public.actor_is_administration() returns boolean
language sql stable security definer
set search_path = ''
as $$
  select public.has_any_role('{admin,superadmin}');
$$;

revoke execute on function public.notify_people, public.administration_people, public.actor_is_administration
  from public, anon, authenticated;

-- * Mantención: a quien reportó, cuando la gestión cambia el estado (no lo que hace él mismo: reabrir, retirar).
create function public.notify_maintenance_update() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  r public.maintenance_requests;
begin
  select * into r from public.maintenance_requests where id = new.request_id;
  if new.author_id is null or r.reporter_id is null or new.author_id = r.reporter_id then
    return null;
  end if;
  perform public.notify_people(
    new.community_id,
    array[r.reporter_id],
    'maintenance-status',
    jsonb_build_object('requestId', r.id, 'title', r.title, 'status', new.status, 'note', new.note)
  );
  return null;
end;
$$;

create trigger notify_maintenance_update after insert on public.maintenance_updates
  for each row execute function public.notify_maintenance_update();

-- * Mantención: a quien reportó, cuando la gestión le responde.
create function public.notify_maintenance_comment() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  r public.maintenance_requests;
begin
  if new.author_id is null or not public.has_any_role('{committee,admin,superadmin}') then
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

create trigger notify_maintenance_comment after insert on public.maintenance_comments
  for each row execute function public.notify_maintenance_comment();

-- * Mantención: a la administración, cuando se reporta una urgente.
create function public.notify_maintenance_urgent() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.priority <> 'urgent' or new.reporter_id is null then
    return null;
  end if;
  perform public.notify_people(
    new.community_id,
    public.administration_people(new.community_id),
    'maintenance-urgent',
    jsonb_build_object(
      'requestId', new.id,
      'title', new.title,
      'unitLabel', (select label from public.units where id = new.unit_id)
    )
  );
  return null;
end;
$$;

create trigger notify_maintenance_urgent after insert on public.maintenance_requests
  for each row execute function public.notify_maintenance_urgent();

/**
 * * Visitas frecuentes: a la administración, lo que pide o da de baja la vivienda (no lo que hace ella misma);
 * * a quien la pidió, cuando la administración la aprueba o la rechaza.
 */
create function public.notify_frequent_visitor() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_data jsonb;
begin
  if public.current_person_id() is null then
    return null;
  end if;
  v_data := jsonb_build_object(
    'unitLabel', (select label from public.units where id = new.unit_id),
    'visitorName', btrim(new.first_name || ' ' || new.last_name)
  );
  if tg_op = 'INSERT' then
    if new.status = 'pending' and not public.actor_is_administration() then
      perform public.notify_people(
        new.community_id, public.administration_people(new.community_id), 'frequent-requested', v_data
      );
    end if;
  elsif new.status is distinct from old.status then
    if old.status = 'pending' and new.status in ('approved', 'rejected') then
      perform public.notify_people(
        new.community_id,
        array[new.requested_by],
        'frequent-reviewed',
        v_data || jsonb_build_object('approved', new.status = 'approved', 'note', new.review_note)
      );
    elsif new.status = 'removed' and not public.actor_is_administration() then
      perform public.notify_people(
        new.community_id, public.administration_people(new.community_id), 'frequent-removed', v_data
      );
    end if;
  end if;
  return null;
end;
$$;

create trigger notify_frequent_visitor after insert or update of status on public.frequent_visitors
  for each row execute function public.notify_frequent_visitor();

-- * Patentes de una visita frecuente ya aprobada (las de una pedida van con su pedido).
create function public.notify_frequent_visitor_plate() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  plate public.frequent_visitor_plates;
  v public.frequent_visitors;
begin
  plate := coalesce(new, old);
  if public.current_person_id() is null or public.actor_is_administration() then
    return null;
  end if;
  select * into v from public.frequent_visitors where id = plate.frequent_visitor_id;
  if not found or (tg_op = 'INSERT' and (v.status <> 'approved' or plate.approved))
    or (tg_op = 'DELETE' and v.status not in ('pending', 'approved')) then
    return null;
  end if;
  perform public.notify_people(
    v.community_id,
    public.administration_people(v.community_id),
    case when tg_op = 'INSERT' then 'frequent-plate-requested' else 'frequent-plate-removed' end,
    jsonb_build_object(
      'unitLabel', (select label from public.units where id = v.unit_id),
      'visitorName', btrim(v.first_name || ' ' || v.last_name),
      'plate', plate.plate
    )
  );
  return null;
end;
$$;

create trigger notify_frequent_visitor_plate after insert or delete on public.frequent_visitor_plates
  for each row execute function public.notify_frequent_visitor_plate();

-- * Reservas: a quien reservó, cuando el personal le cancela una futura (liberar una en curso no avisa).
create function public.notify_reservation_cancelled() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if old.cancelled_at is null and new.cancelled_at is not null and new.starts_at > new.cancelled_at
    and new.cancelled_by is distinct from new.person_id then
    perform public.notify_people(
      new.community_id,
      array[new.person_id],
      'reservation-cancelled',
      jsonb_build_object('spotId', new.spot_id, 'startsAt', new.starts_at, 'endsAt', new.ends_at)
    );
  end if;
  return null;
end;
$$;

create trigger notify_reservation_cancelled after update of cancelled_at on public.parking_reservations
  for each row execute function public.notify_reservation_cancelled();

/**
 * * Cambios de contacto que hace la propia persona (Mi Perfil: su celular, o las patentes de su vivienda): a la
 * * administración (salvo que sea ella misma) y a conserjería si el condominio lo encendió (salvo la propia
 * * cuenta de conserjería). Lo que cambia la administración en Vecinos no se avisa.
 */
create function public.notify_contact_change(
  p_community text,
  p_person uuid,
  p_unit uuid,
  p_change text,
  p_value text
) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  actor public.people;
  recipients uuid[] := '{}';
begin
  select * into actor from public.people where id = p_person;
  if actor.role not in ('admin', 'superadmin') then
    recipients := public.administration_people(p_community);
  end if;
  if actor.role <> 'concierge' and exists (
    select 1 from public.community_settings
    where community_id = p_community and 'contactChangeConcierge' = any (enabled_toggles)
  ) then
    recipients := recipients || array(
      select id from public.people where community_id = p_community and role = 'concierge' and active
    );
  end if;
  perform public.notify_people(
    p_community,
    recipients,
    'contact-change',
    jsonb_build_object(
      'personName', actor.full_name,
      'unitLabel', coalesce(
        (select label from public.units where id = p_unit),
        (select string_agg(u.label, ', ' order by u.label)
         from public.unit_members m join public.units u on u.id = m.unit_id
         where m.person_id = p_person)
      ),
      'change', p_change,
      'value', p_value
    )
  );
end;
$$;

revoke execute on function public.notify_contact_change from public, anon, authenticated;

create function public.notify_own_phone() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.phone is distinct from old.phone and new.phone is not null and new.id = public.current_person_id() then
    perform public.notify_contact_change(new.community_id, new.id, null, 'phone', new.phone);
  end if;
  return null;
end;
$$;

create trigger notify_own_phone after update of phone on public.people
  for each row execute function public.notify_own_phone();

create function public.notify_own_vehicle() returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  vehicle public.vehicles;
  actor uuid := public.current_person_id();
begin
  vehicle := coalesce(new, old);
  -- * Solo si quien la cambia vive ahí (Mi Perfil); no la administración ni el comité desde Patentes.
  if actor is null or not exists (
    select 1 from public.unit_members where person_id = actor and unit_id = vehicle.unit_id
  ) then
    return null;
  end if;
  perform public.notify_contact_change(
    vehicle.community_id,
    actor,
    vehicle.unit_id,
    case when tg_op = 'INSERT' then 'plate-added' else 'plate-removed' end,
    vehicle.plate
  );
  return null;
end;
$$;

create trigger notify_own_vehicle after insert or delete on public.vehicles
  for each row execute function public.notify_own_vehicle();

-- * Muro: a todos (salvo quien publica y quien silenció el muro) al publicar con "Avisar a todos".
create function public.notify_wall_post() returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if new.published_at is null or not new.notify or (tg_op = 'UPDATE' and old.published_at is not null) then
    return null;
  end if;
  perform public.notify_people(
    new.community_id,
    array(
      select id from public.people
      where community_id = new.community_id and active and id is distinct from new.author_id
        and not exists (
          select 1 from public.notification_settings ns where ns.person_id = people.id and not ns.wall
        )
    ),
    'wall-post',
    jsonb_build_object('postId', new.id, 'title', new.title, 'authorName', new.author_name)
  );
  return null;
end;
$$;

create trigger notify_wall_post after insert or update of published_at on public.wall_posts
  for each row execute function public.notify_wall_post();

-- * Avisos del muro en Mi Perfil: cada persona cambia solo el suyo.
create function public.set_own_wall_notifications(p_enabled boolean) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  actor public.people;
begin
  select * into actor from public.people where id = public.current_person_id() and active;
  if not found then
    raise exception 'Inicia sesión para cambiar tus avisos.' using errcode = '42501';
  end if;
  insert into public.notification_settings (person_id, community_id, wall)
  values (actor.id, actor.community_id, p_enabled)
  on conflict (person_id) do update set wall = excluded.wall, updated_at = now();
end;
$$;

revoke execute on function public.set_own_wall_notifications from public, anon;
grant execute on function public.set_own_wall_notifications to authenticated;

-- * Igual que antes, más el aviso en la app a la persona (además del correo, que siempre sale: es de seguridad).
create or replace function public.reset_secure_login(p_person_id uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  target public.people;
  v_totp integer;
  v_passkeys integer;
begin
  select * into target from public.people where id = p_person_id;
  if not found or not public.can_reset_secure_login(target) then
    raise exception 'Sin permiso para restablecer el ingreso de esta persona.' using errcode = '42501';
  end if;

  with deleted as (delete from auth.mfa_factors where user_id = target.auth_user_id and factor_type = 'totp' returning 1)
  select count(*) into v_totp from deleted;
  with deleted as (delete from auth.webauthn_credentials where user_id = target.auth_user_id returning 1)
  select count(*) into v_passkeys from deleted;
  if v_totp + v_passkeys = 0 then
    raise exception 'Esta persona no tiene app de códigos ni passkeys.' using errcode = 'P0002';
  end if;

  insert into public.audit_log (community_id, table_name, record_id, action, actor_person_id, actor_user_id, old_data, new_data)
  values (
    target.community_id,
    'secure_login',
    target.id::text,
    'DELETE',
    public.current_person_id(),
    (select auth.uid()),
    jsonb_build_object('full_name', target.full_name, 'totp', v_totp > 0, 'passkeys', v_passkeys),
    null
  );
  perform public.notify_people(
    target.community_id,
    array[target.id],
    'secure-login-reset',
    jsonb_build_object('totp', v_totp > 0, 'passkeys', v_passkeys)
  );
end;
$$;

/**
 * * Espacio en la nube: una vez al día, si la base o las fotos de un condominio pasan el 80 % del plan gratis,
 * * se avisa a sus super administradores (una vez; de nuevo solo si baja y vuelve a subir).
 * ! Los límites repiten CLOUD_LIMITS y CLOUD_WARNING_RATIO de src/lib/cloud-usage.ts: mantenerlos iguales.
 */
create function public.check_cloud_usage() returns integer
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
    where o.bucket_id in ('wall', 'maintenance') and (storage.foldername(o.name))[1] = s.community_id;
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

revoke execute on function public.check_cloud_usage from public, anon, authenticated;

create function public.purge_old_notifications() returns integer
language plpgsql security definer
set search_path = ''
as $$
declare
  deleted integer;
begin
  delete from public.notifications n
  using public.community_settings s
  where s.community_id = n.community_id
    and n.created_at < now() - make_interval(months => s.notification_retention_months);
  get diagnostics deleted = row_count;
  return deleted;
end;
$$;

revoke execute on function public.purge_old_notifications from public, anon, authenticated;

select cron.schedule('purge-old-notifications', '55 4 * * *', $$select public.purge_old_notifications()$$);
select cron.schedule('check-cloud-usage', '0 11 * * *', $$select public.check_cloud_usage()$$);

-- ! La lista de claves que parten apagadas vive también en optInFeatures (src/lib/features.ts).
create or replace function public.set_toggle_enabled(p_key text, p_enabled boolean) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if p_key = any ('{communityCommitteeEdits,committeeVehicles,contactChangeConcierge,loginPasskey,loginTotp}'::text[]) then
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
